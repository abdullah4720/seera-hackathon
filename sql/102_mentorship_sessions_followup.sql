-- ============================================================
-- 102: ضبط جلسات الإرشاد — من ألغى ومتى، «لم تُعقد» بسبب، مراجعة التعارض، أرقام موحّدة
-- لا حذف لأي موعد أو حجز؛ أعمدة إضافية فقط. لا تغيير على RLS.
-- ============================================================

alter table public.mentor_bookings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles(id) on delete set null,
  add column if not exists cancel_source text,          -- team | mentor | admin | not_held | system
  add column if not exists not_held_reason text,        -- team_absent | mentor_absent | other
  add column if not exists not_held_note text,
  add column if not exists not_held_by text,            -- team | mentor | admin
  add column if not exists review_needed boolean not null default false,
  add column if not exists closed_by uuid references public.profiles(id) on delete set null,
  add column if not exists closed_at timestamptz;

-- تسجيل من ألغى ومتى + منع الفريق من الإلغاء بعد بدء الجلسة
create or replace function public.track_booking_cancellation()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_mentor uuid; v_start timestamptz; v_src text;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    select s.mentor_user_id, s.start_time into v_mentor, v_start from public.mentor_slots s where s.id = new.slot_id;
    if new.cancel_source is not null and new.cancel_source is distinct from old.cancel_source then
      v_src := new.cancel_source;
    elsif auth.uid() is null then v_src := 'system';
    elsif public.has_role('admin') or public.has_role('coordinator') then v_src := 'admin';
    elsif auth.uid() = v_mentor then v_src := 'mentor';
    else v_src := 'team';
    end if;
    if v_src = 'team' and v_start is not null and v_start <= now() then
      raise exception 'لا يمكن إلغاء الجلسة بعد بدء موعدها. إن لم تُعقد فاختاروا «لم تُعقد الجلسة» بعد انتهاء وقتها.';
    end if;
    new.cancel_source := v_src;
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  end if;
  return new;
end $$;

drop trigger if exists trg_track_booking_cancellation on public.mentor_bookings;
create trigger trg_track_booking_cancellation before update on public.mentor_bookings
  for each row execute function public.track_booking_cancellation();

-- بلاغ الفريق «لم تُعقد»: إن كان المرشد قد أكّد الانعقاد فلا إلغاء، بل «بحاجة لمراجعة»
create or replace function public.handle_session_not_held()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_held timestamptz;
begin
  if new.session_held = false then
    select held_at into v_held from public.mentor_bookings where id = new.booking_id;
    if v_held is not null then
      update public.mentor_bookings set review_needed = true, not_held_by = 'team'
      where id = new.booking_id;
    else
      update public.mentor_bookings
      set status = 'cancelled', cancel_source = 'not_held', not_held_by = 'team',
          not_held_reason = coalesce(not_held_reason, 'other')
      where id = new.booking_id and status <> 'cancelled';
    end if;
  end if;
  return new;
exception when others then return new;
end $$;

-- إغلاق جلسة: انعقدت / لم تُعقد (للمرشد صاحب الموعد أو الإدارة)
create or replace function public.close_mentor_session(p_booking_id uuid, p_held boolean, p_reason text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_mentor uuid; v_start timestamptz; v_status text; v_is_admin boolean; v_by text;
begin
  select s.mentor_user_id, s.start_time, b.status into v_mentor, v_start, v_status
  from public.mentor_bookings b join public.mentor_slots s on s.id = b.slot_id where b.id = p_booking_id;
  if v_mentor is null then return jsonb_build_object('success', false, 'error', 'الحجز غير موجود'); end if;
  v_is_admin := public.has_role('admin') or public.has_role('coordinator');
  if not (v_is_admin or v_mentor = auth.uid()) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if v_start > now() then
    return jsonb_build_object('success', false, 'error', 'يمكن إغلاق الجلسة بعد بدء موعدها');
  end if;
  v_by := case when v_is_admin and v_mentor is distinct from auth.uid() then 'admin' else 'mentor' end;

  if p_held then
    -- يعيد الجلسة الملغاة بسبب «لم تُعقد» إن ثبت انعقادها
    update public.mentor_bookings
    set held_at = coalesce(held_at, now()), held_by = coalesce(held_by, auth.uid()),
        status = case when status = 'cancelled' and cancel_source = 'not_held' then 'confirmed' else status end,
        cancel_source = case when status = 'cancelled' and cancel_source = 'not_held' then null else cancel_source end,
        cancelled_at = case when status = 'cancelled' and cancel_source = 'not_held' then null else cancelled_at end,
        not_held_reason = null, not_held_note = null, not_held_by = null,
        review_needed = false, closed_by = auth.uid(), closed_at = now()
    where id = p_booking_id;
  else
    if coalesce(p_reason, '') not in ('team_absent', 'mentor_absent', 'other') then
      return jsonb_build_object('success', false, 'error', 'اختر سبب عدم الانعقاد');
    end if;
    update public.mentor_bookings
    set held_at = null, held_by = null,
        not_held_reason = p_reason, not_held_note = nullif(btrim(coalesce(p_note, '')), ''), not_held_by = v_by,
        review_needed = false, closed_by = auth.uid(), closed_at = now(),
        cancel_source = 'not_held', status = 'cancelled'
    where id = p_booking_id;
  end if;
  return jsonb_build_object('success', true, 'held', p_held);
end $$;
revoke all on function public.close_mentor_session(uuid, boolean, text, text) from public, anon;
grant execute on function public.close_mentor_session(uuid, boolean, text, text) to authenticated;

-- «تمت الاستشارة» القديم يمر بالدالة نفسها (يحافظ على السلوك ويسجّل من أغلق)
create or replace function public.confirm_session_held(p_booking_id uuid, p_held boolean default true)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_mentor uuid; v_start timestamptz;
begin
  select s.mentor_user_id, s.start_time into v_mentor, v_start
  from public.mentor_bookings b join public.mentor_slots s on s.id = b.slot_id where b.id = p_booking_id;
  if v_mentor is null then return jsonb_build_object('success', false, 'error', 'الحجز غير موجود'); end if;
  if not (v_mentor = auth.uid() or public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if p_held then return public.close_mentor_session(p_booking_id, true); end if;
  update public.mentor_bookings set held_at = null, held_by = null, closed_by = null, closed_at = null where id = p_booking_id;
  return jsonb_build_object('success', true, 'held', false);
end $$;

-- متابعة الجلسات للإدارة: كل جلسة بدأ وقتها (غير الإلغاءات المسبقة)
create or replace function public.mentorship_sessions_followup()
returns table(booking_id uuid, start_time timestamptz, end_time timestamptz, mentor_id uuid, mentor_name text,
              team_id uuid, team_code text, team_name text, status text, held_at timestamptz,
              team_report text, cancel_source text, not_held_reason text, not_held_note text, not_held_by text,
              review_needed boolean, has_notes boolean, closed_at timestamptz, closed_by_name text, state text)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then raise exception 'غير مخوّل'; end if;
  return query
  select b.id, s.start_time, s.end_time, s.mentor_user_id, pm.full_name, b.team_id, t.team_code, t.team_name,
         b.status, b.held_at,
         (select case when bool_or(not r.session_held) then 'not_held' when bool_or(r.session_held) then 'held' end
            from public.mentor_ratings r where r.booking_id = b.id),
         b.cancel_source, b.not_held_reason, b.not_held_note, b.not_held_by, b.review_needed,
         exists (select 1 from public.mentor_feedback f where f.booking_id = b.id),
         b.closed_at, pc.full_name,
         case
           when b.review_needed then 'review'
           when b.status = 'cancelled' and b.cancel_source = 'not_held' then 'not_held'
           when b.status = 'cancelled' then 'cancelled'
           when b.held_at is not null then 'held'
           when s.end_time > now() then 'live'
           else 'pending'
         end
  from public.mentor_bookings b
  join public.mentor_slots s on s.id = b.slot_id
  left join public.teams t on t.id = b.team_id
  left join public.profiles pm on pm.id = s.mentor_user_id
  left join public.profiles pc on pc.id = b.closed_by
  where s.start_time <= now()
    and not (b.status = 'cancelled' and coalesce(b.cancel_source, '') <> 'not_held' and b.cancelled_at is not null and b.cancelled_at < s.start_time)
  order by s.start_time desc;
end $$;
revoke all on function public.mentorship_sessions_followup() from public, anon;
grant execute on function public.mentorship_sessions_followup() to authenticated;

-- أرقام موحّدة للوحة الإرشاد
create or replace function public.mentorship_stats()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then raise exception 'غير مخوّل'; end if;
  return (
    with act as (
      select b.*, s.start_time, s.end_time from public.mentor_bookings b join public.mentor_slots s on s.id = b.slot_id
    )
    select jsonb_build_object(
      'slots_total',     (select count(*) from public.mentor_slots),
      'slots_available', (select count(*) from public.mentor_slots s where not coalesce(s.is_booked, false) and s.start_time > now()),
      'slots_closed_by_mentor', (select count(*) from public.mentor_slots s where s.is_booked
                                  and not exists (select 1 from public.mentor_bookings b where b.slot_id = s.id and b.status <> 'cancelled')),
      'upcoming',  (select count(*) from act where status <> 'cancelled' and start_time > now()),
      'live',      (select count(*) from act where status <> 'cancelled' and start_time <= now() and end_time > now()),
      'held',      (select count(*) from act where status <> 'cancelled' and held_at is not null),
      'pending',   (select count(*) from act where status <> 'cancelled' and held_at is null and end_time <= now()),
      'not_held',  (select count(*) from act where status = 'cancelled' and cancel_source = 'not_held'),
      'review',    (select count(*) from act where review_needed),
      'cancelled', (select count(*) from act where status = 'cancelled' and coalesce(cancel_source, '') <> 'not_held'),
      'cancel_by', (select coalesce(jsonb_object_agg(src, n), '{}'::jsonb) from (
                      select coalesce(cancel_source, 'unknown') src, count(*) n from act
                      where status = 'cancelled' and coalesce(cancel_source, '') <> 'not_held' group by 1) x),
      'teams_total', (select count(*) from public.teams where status = 'confirmed'),
      'teams_booked', (select count(distinct team_id) from act where status <> 'cancelled'),
      'teams_held',   (select count(distinct team_id) from act where status <> 'cancelled' and held_at is not null)
    ));
end $$;
revoke all on function public.mentorship_stats() from public, anon;
grant execute on function public.mentorship_stats() to authenticated;

-- الخط الزمني: لا تكرار للموعد بسبب الحجوزات الملغاة
create or replace view public.mentorship_timeline as
 with hours as (
   select generate_series(date_trunc('hour', least((select min(start_time) from public.mentor_slots
            where (start_time at time zone 'Asia/Riyadh')::date = (now() at time zone 'Asia/Riyadh')::date), now())),
          date_trunc('hour', greatest((select max(start_time) from public.mentor_slots
            where (start_time at time zone 'Asia/Riyadh')::date = (now() at time zone 'Asia/Riyadh')::date), now())),
          '01:00:00'::interval) as h
 )
 select to_char(h.h at time zone 'Asia/Riyadh', 'HH24:MI') as "الساعة",
        extract(hour from h.h at time zone 'Asia/Riyadh')::integer as "ساعة_رقمية",
        count(s.id) as "مواعيد",
        count(s.id) filter (where exists (select 1 from public.mentor_bookings b where b.slot_id = s.id and b.status <> 'cancelled')) as "محجوزة",
        count(s.id) filter (where not coalesce(s.is_booked, false)) as "متاحة",
        (h.h <= now() and now() < h.h + '01:00:00'::interval) as "الساعة_الحالية"
 from hours h
 left join public.mentor_slots s on s.start_time >= h.h and s.start_time < h.h + '01:00:00'::interval
 group by h.h order by h.h;
