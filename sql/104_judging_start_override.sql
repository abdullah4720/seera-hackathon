-- ============================================================
-- 104: تعديل يدوي لنقطة بداية كل محكّم في الترتيب المتناوب
-- ============================================================
-- عمود اختياري (إضافي فقط): committee_members.judging_start
--   null  = تلقائي (الإزاحة المتساوية كما في 100)
--   1..n  = المحكّم يبدأ من المشروع ذي الترتيب الأساسي هذا
-- الكتابة عبر RPC للإدارة فقط. لا تغيير على RLS.

alter table public.committee_members add column if not exists judging_start int;

create or replace function public.judging_slot(p_team_id uuid, p_round_id uuid, p_judge_id uuid)
returns int
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_base int; v_com uuid; v_n int; v_m int; v_k int; v_off int; v_start int;
begin
  select a.judging_order, a.committee_id into v_base, v_com
  from public.judge_assignments a
  where a.team_id = p_team_id and a.round_id = p_round_id and a.judge_user_id = p_judge_id
  limit 1;
  if v_base is null then
    select min(a.judging_order) into v_base from public.judge_assignments a
    where a.team_id = p_team_id and a.round_id = p_round_id;
    return v_base;
  end if;
  if v_com is null or coalesce((select value from public.platform_settings where key = 'judging_order_mode'), 'same') <> 'rotating' then
    return v_base;
  end if;

  select count(distinct a.team_id) into v_n from public.judge_assignments a
  where a.committee_id = v_com and a.round_id = p_round_id;
  if v_n is null or v_n < 1 then return v_base; end if;

  select cm.judging_start into v_start from public.committee_members cm
  where cm.committee_id = v_com and cm.judge_user_id = p_judge_id limit 1;

  if v_start is not null and v_start between 1 and v_n then
    v_off := v_start - 1;
  else
    with mem as (
      select distinct a.judge_user_id,
             coalesce(cm.is_head, false) as is_head, coalesce(p.full_name, '') as nm
      from public.judge_assignments a
      left join public.committee_members cm on cm.committee_id = v_com and cm.judge_user_id = a.judge_user_id
      left join public.profiles p on p.id = a.judge_user_id
      where a.committee_id = v_com and a.round_id = p_round_id
    ), ranked as (
      select judge_user_id, row_number() over (order by is_head desc, nm, judge_user_id) - 1 as k, count(*) over () as m
      from mem
    )
    select k, m into v_k, v_m from ranked where judge_user_id = p_judge_id;
    if v_m is null or v_m < 1 then return v_base; end if;
    v_off := floor(v_k::numeric * v_n / v_m)::int;
  end if;
  return (((v_base - 1 - v_off) % v_n) + v_n) % v_n + 1;
end $$;

create or replace function public.set_judge_start(p_committee_id uuid, p_judge_id uuid, p_start int)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_cnt int;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if p_start is not null and p_start < 1 then
    return jsonb_build_object('success', false, 'error', 'رقم غير صالح');
  end if;
  update public.committee_members set judging_start = p_start
  where committee_id = p_committee_id and judge_user_id = p_judge_id;
  get diagnostics v_cnt = row_count;
  if v_cnt = 0 then return jsonb_build_object('success', false, 'error', 'المحكّم ليس عضوًا في اللجنة'); end if;
  return jsonb_build_object('success', true);
end $$;

revoke all on function public.set_judge_start(uuid, uuid, int) from public, anon;
grant execute on function public.set_judge_start(uuid, uuid, int) to authenticated;

-- جدول التناوب + نقطة البداية اليدوية لكل محكّم
drop function if exists public.judging_rotation_schedule(uuid);
create function public.judging_rotation_schedule(p_round_id uuid)
returns table(committee_id uuid, committee_name text, judge_id uuid, judge_name text, is_head boolean,
              slot int, team_id uuid, team_code text, team_name text, base_order int, judge_start int)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    raise exception 'غير مخوّل';
  end if;
  return query
  select a.committee_id, c.name_ar, a.judge_user_id, p.full_name, coalesce(cm.is_head, false),
         public.judging_slot(a.team_id, a.round_id, a.judge_user_id), a.team_id, t.team_code, t.team_name, a.judging_order,
         cm.judging_start
  from public.judge_assignments a
  join public.judging_committees c on c.id = a.committee_id
  join public.teams t on t.id = a.team_id
  left join public.profiles p on p.id = a.judge_user_id
  left join public.committee_members cm on cm.committee_id = a.committee_id and cm.judge_user_id = a.judge_user_id
  where a.round_id = p_round_id and a.committee_id is not null
  order by c.name_ar, 6, coalesce(cm.is_head, false) desc, p.full_name;
end $$;

revoke all on function public.judging_rotation_schedule(uuid) from public, anon;
grant execute on function public.judging_rotation_schedule(uuid) to authenticated;
