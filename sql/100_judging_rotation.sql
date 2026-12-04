-- ============================================================
-- 100: ترتيب التحكيم — خياران: «ترتيب موحّد» (الحالي) أو «ترتيب متناوب»
-- ============================================================
-- يبقى judge_assignments.judging_order هو الترتيب الأساسي للجنة (واحد لكل أعضائها).
-- في النمط المتناوب يُحسب لكل محكّم موضع بداية مختلف داخل لجنته:
--   المحكّم رقم k (من 0) من m أعضاء، وعدد مشاريع اللجنة n:
--   الإزاحة = floor(k*n/m)، وخانته = ((الترتيب_الأساسي - 1 - الإزاحة) mod n) + 1
-- فلا يجتمع محكّمان عند مشروع واحد في الخانة نفسها، ويقيّم كلٌّ منهم كل مشاريع اللجنة.
-- لا تغيير على RLS.

insert into public.platform_settings(key, value) values
  ('judging_order_mode', 'same'),          -- same | rotating
  ('judging_present_min', '5'),
  ('judging_qa_min', '5'),
  ('judging_start_at', '')                 -- اختياري: وقت بدء الخانة الأولى (YYYY-MM-DDTHH:MM بتوقيت الرياض)
on conflict (key) do nothing;

-- موضع المحكّم داخل لجنته (0..m-1) وعدد الأعضاء
create or replace function public.judging_slot(p_team_id uuid, p_round_id uuid, p_judge_id uuid)
returns int
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_base int; v_com uuid; v_n int; v_m int; v_k int; v_off int;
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

  if v_n is null or v_n < 1 or v_m is null or v_m < 1 then return v_base; end if;
  v_off := floor(v_k::numeric * v_n / v_m)::int;
  return (((v_base - 1 - v_off) % v_n) + v_n) % v_n + 1;
end $$;

revoke all on function public.judging_slot(uuid, uuid, uuid) from public, anon;
grant execute on function public.judging_slot(uuid, uuid, uuid) to authenticated;

-- صفحة المحكّم: ترتيب المحكّم نفسه (موحّد أو متناوب)
create or replace function public.judge_projects(p_round_id uuid)
 returns table(team_id uuid, team_name text, team_code text, track_id uuid, track_name text, project_title text, project_description text, project_file_url text, is_assigned boolean, has_conflict boolean, committee_name text, judging_order integer, withdrawn boolean, approved boolean, members jsonb, deliverables jsonb)
 language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not (public.has_role('judge') or public.has_role('admin') or public.has_role('coordinator')) then
    raise exception 'غير مخوّل';
  end if;
  return query
  select t.id, t.team_name, t.team_code, t.track_id, tr.name_ar,
         sub.title, sub.description, sub.file_url,
         (my.team_id is not null), coalesce(my.has_conflict, false),
         (select c.name_ar from public.judge_assignments a join public.judging_committees c on c.id = a.committee_id
           where a.team_id = t.id and a.round_id = p_round_id and a.committee_id is not null limit 1),
         public.judging_slot(t.id, p_round_id, auth.uid()),
         exists (select 1 from public.judging_withdrawals w where w.team_id = t.id and w.round_id = p_round_id),
         exists (select 1 from public.judging_approvals ap where ap.team_id = t.id and ap.round_id = p_round_id and ap.status = 'approved'),
         coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'is_leader', tm.is_leader) order by tm.is_leader desc, p.full_name)
                   from public.team_members tm join public.profiles p on p.id = tm.user_id where tm.team_id = t.id), '[]'::jsonb),
         coalesce((select jsonb_agg(jsonb_build_object('title', d.title, 'file_name', ds.file_name, 'file_url', ds.file_url,
                                                       'submitted_at', ds.submitted_at) order by d.sort_order, d.title)
                   from public.deliverable_submissions ds join public.deliverables d on d.id = ds.deliverable_id
                   where ds.team_id = t.id), '[]'::jsonb)
  from public.teams t
  left join public.tracks tr on tr.id = t.track_id
  left join lateral (select s.title, s.description, s.file_url from public.submissions s
                     where s.team_id = t.id order by s.is_final desc, s.version desc nulls last limit 1) sub on true
  left join lateral (select a.team_id, a.has_conflict from public.judge_assignments a
                     where a.team_id = t.id and a.round_id = p_round_id and a.judge_user_id = auth.uid() limit 1) my on true
  where t.status = 'confirmed'
    and exists (select 1 from public.judge_assignments a where a.team_id = t.id and a.round_id = p_round_id)
  order by (my.team_id is null), tr.name_ar, t.team_name;
end $function$;

-- جدول التناوب للإدارة: لكل لجنة × محكّم × خانة → المشروع
create or replace function public.judging_rotation_schedule(p_round_id uuid)
returns table(committee_id uuid, committee_name text, judge_id uuid, judge_name text, is_head boolean,
              slot int, team_id uuid, team_code text, team_name text, base_order int)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    raise exception 'غير مخوّل';
  end if;
  return query
  select a.committee_id, c.name_ar, a.judge_user_id, p.full_name, coalesce(cm.is_head, false),
         public.judging_slot(a.team_id, a.round_id, a.judge_user_id), a.team_id, t.team_code, t.team_name, a.judging_order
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
