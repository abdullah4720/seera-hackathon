-- 97: تعديل الفرق من لوحة الإدارة
--   admin_update_team      : الاسم، المسار، رقم المشروع (team_code + registration_no معًا)
--   admin_set_team_leader  : تعيين قائد واحد للفريق (ذرّيًا)
--   admin_move_member      : نقل عضو لفريق آخر (مع التحقق من السعة)
--   admin_remove_member    : إخراج عضو من فريقه (يبقى حسابه)
-- للإدارة والمنسّق فقط (نفس صلاحياتهم الحالية). لا تغيير في سياسات RLS.

create or replace function public.admin_update_team(p_team_id uuid, p_name text, p_track_id uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text := nullif(upper(btrim(coalesce(p_code,''))), ''); v_max int; v_count int;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if coalesce(btrim(p_name),'') = '' then return jsonb_build_object('success', false, 'error', 'اسم الفريق مطلوب'); end if;
  if not exists (select 1 from public.teams where id = p_team_id) then
    return jsonb_build_object('success', false, 'error', 'الفريق غير موجود');
  end if;
  if not exists (select 1 from public.tracks where id = p_track_id) then
    return jsonb_build_object('success', false, 'error', 'المسار غير موجود');
  end if;
  if v_code is not null and exists (select 1 from public.teams where id <> p_team_id
       and (upper(team_code) = v_code or upper(registration_no) = v_code)) then
    return jsonb_build_object('success', false, 'error', 'رقم المشروع مستخدم لفريق آخر');
  end if;
  select coalesce(max_team_size, 6) into v_max from public.tracks where id = p_track_id;
  select count(*) into v_count from public.team_members where team_id = p_team_id;
  if v_count > v_max then
    return jsonb_build_object('success', false, 'error', 'عدد أعضاء الفريق أكبر من الحد المسموح في هذا المسار');
  end if;
  update public.teams set team_name = btrim(p_name), track_id = p_track_id,
         team_code = coalesce(v_code, team_code),
         registration_no = case when v_code is not null then v_code else registration_no end,
         updated_at = now()
  where id = p_team_id;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_set_team_leader(p_team_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team_id and user_id = p_user_id) then
    return jsonb_build_object('success', false, 'error', 'العضو ليس في هذا الفريق');
  end if;
  update public.team_members set is_leader = (user_id = p_user_id) where team_id = p_team_id;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_move_member(p_user_id uuid, p_from_team uuid, p_to_team uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_leader boolean; v_others int; v_max int; v_count int;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if p_from_team = p_to_team then return jsonb_build_object('success', false, 'error', 'اختر فريقًا مختلفًا'); end if;
  select is_leader into v_leader from public.team_members where team_id = p_from_team and user_id = p_user_id;
  if not found then return jsonb_build_object('success', false, 'error', 'العضو ليس في هذا الفريق'); end if;
  select count(*) into v_others from public.team_members where team_id = p_from_team and user_id <> p_user_id;
  if v_leader and v_others > 0 then
    return jsonb_build_object('success', false, 'error', 'هذا قائد الفريق — عيّن قائدًا آخر أولًا');
  end if;
  select coalesce(tr.max_team_size, 6) into v_max from public.teams t left join public.tracks tr on tr.id = t.track_id where t.id = p_to_team;
  if not found then return jsonb_build_object('success', false, 'error', 'الفريق الهدف غير موجود'); end if;
  select count(*) into v_count from public.team_members where team_id = p_to_team;
  if v_count >= v_max then return jsonb_build_object('success', false, 'error', 'الفريق الهدف مكتمل العدد'); end if;
  delete from public.team_members where team_id = p_from_team and user_id = p_user_id;
  insert into public.team_members (team_id, user_id, is_leader)
  values (p_to_team, p_user_id, v_count = 0)
  on conflict (team_id, user_id) do nothing;
  return jsonb_build_object('success', true, 'became_leader', v_count = 0);
end $$;

create or replace function public.admin_remove_member(p_team_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_leader boolean; v_others int;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  select is_leader into v_leader from public.team_members where team_id = p_team_id and user_id = p_user_id;
  if not found then return jsonb_build_object('success', false, 'error', 'العضو ليس في هذا الفريق'); end if;
  select count(*) into v_others from public.team_members where team_id = p_team_id and user_id <> p_user_id;
  if v_leader and v_others > 0 then
    return jsonb_build_object('success', false, 'error', 'هذا قائد الفريق — عيّن قائدًا آخر أولًا');
  end if;
  delete from public.team_members where team_id = p_team_id and user_id = p_user_id;
  return jsonb_build_object('success', true);
end $$;

revoke all on function public.admin_update_team(uuid, text, uuid, text) from public, anon;
revoke all on function public.admin_set_team_leader(uuid, uuid) from public, anon;
revoke all on function public.admin_move_member(uuid, uuid, uuid) from public, anon;
revoke all on function public.admin_remove_member(uuid, uuid) from public, anon;
grant execute on function public.admin_update_team(uuid, text, uuid, text) to authenticated;
grant execute on function public.admin_set_team_leader(uuid, uuid) to authenticated;
grant execute on function public.admin_move_member(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_remove_member(uuid, uuid) to authenticated;
