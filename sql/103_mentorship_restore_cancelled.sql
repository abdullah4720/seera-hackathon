-- 103: استعادة الجلسات الملغاة خطأً + منع الإلغاء بعد بدء الجلسة (للفريق والمرشد)
-- لا حذف لأي بيانات.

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
    if v_src in ('team', 'mentor') and v_start is not null and v_start <= now() then
      raise exception 'لا يمكن إلغاء الجلسة بعد بدء موعدها. لإنهاء الجلسة استخدم «تمت الاستشارة»، وإن لم تُعقد فاختر «لم تُعقد».';
    end if;
    new.cancel_source := v_src;
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  end if;
  return new;
end $$;

create or replace function public.close_mentor_session(p_booking_id uuid, p_held boolean, p_reason text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_mentor uuid; v_start timestamptz; v_status text; v_slot uuid; v_is_admin boolean; v_by text;
begin
  select s.mentor_user_id, s.start_time, b.status, b.slot_id into v_mentor, v_start, v_status, v_slot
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
    if v_status = 'cancelled' and exists (select 1 from public.mentor_bookings x
         where x.slot_id = v_slot and x.id <> p_booking_id and x.status <> 'cancelled') then
      return jsonb_build_object('success', false, 'error', 'هذا الموعد حجزه فريق آخر بعد الإلغاء، فلا يمكن استعادته لهذا الفريق');
    end if;
    update public.mentor_bookings
    set held_at = coalesce(held_at, now()), held_by = coalesce(held_by, auth.uid()),
        status = case when status = 'cancelled' then 'confirmed' else status end,
        cancel_source = case when status = 'cancelled' then null else cancel_source end,
        not_held_reason = null, not_held_note = null, not_held_by = null,
        review_needed = false, closed_by = auth.uid(), closed_at = now()
    where id = p_booking_id;
    update public.mentor_slots set is_booked = true where id = v_slot;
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
    and (b.review_needed or not (b.status = 'cancelled' and coalesce(b.cancel_source, '') <> 'not_held'
         and b.cancelled_at is not null and b.cancelled_at < s.start_time))
  order by s.start_time desc;
end $$;
