-- 94: إضافة عضو لفريق من «المستوردين — لم يسجّلوا بعد» (participant_roster)
-- ينشئ له حسابًا بانتظار التفعيل (بنفس طريقة استيراد الفرق) ثم يضيفه للفريق.
-- للإدارة والمنسّق فقط. لا تغيير في سياسات RLS.

create or replace function public.admin_add_member_by_email(
  p_team_id uuid, p_email text, p_name text default null, p_phone text default null, p_org text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email,''))); v_uid uuid; v_is_new boolean;
        v_max int; v_count int; v_other text;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  if v_email = '' or position('@' in v_email) = 0 then
    return jsonb_build_object('success', false, 'error', 'البريد غير صحيح');
  end if;
  select coalesce(tr.max_team_size, 6) into v_max from public.teams t left join public.tracks tr on tr.id = t.track_id where t.id = p_team_id;
  if not found then return jsonb_build_object('success', false, 'error', 'الفريق غير موجود'); end if;
  select count(*) into v_count from public.team_members where team_id = p_team_id;
  if v_count >= v_max then return jsonb_build_object('success', false, 'error', 'الفريق مكتمل العدد'); end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is not null then
    select t.team_name into v_other from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.user_id = v_uid and tm.team_id <> p_team_id limit 1;
    if v_other is not null then
      return jsonb_build_object('success', false, 'error', 'العضو مسجّل في فريق آخر: ' || v_other);
    end if;
  end if;

  v_is_new := v_uid is null;
  if v_is_new then
    v_uid := public.create_auth_user_for_import(v_email, p_name);
  end if;

  insert into public.profiles (id, full_name, email, phone, organization, activation_status)
  values (v_uid, coalesce(nullif(btrim(p_name), ''), split_part(v_email, '@', 1)), v_email,
          public.normalize_phone(p_phone), nullif(btrim(p_org), ''),
          case when v_is_new then 'pending' else 'active' end)
  on conflict (id) do update set
    full_name    = coalesce(nullif(btrim(p_name), ''), public.profiles.full_name),
    phone        = coalesce(public.profiles.phone, excluded.phone),
    organization = coalesce(public.profiles.organization, excluded.organization),
    activation_status = case when v_is_new then 'pending' else public.profiles.activation_status end;

  insert into public.user_roles (user_id, role_id)
  select v_uid, r.id from public.roles r where r.key = 'participant'
    and not exists (select 1 from public.user_roles x where x.user_id = v_uid and x.role_id = r.id);

  insert into public.team_members (team_id, user_id, is_leader)
  values (p_team_id, v_uid, false)
  on conflict (team_id, user_id) do nothing;

  return jsonb_build_object('success', true, 'user_id', v_uid, 'account_created', v_is_new);
end $$;

revoke all on function public.admin_add_member_by_email(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_add_member_by_email(uuid, text, text, text, text) to authenticated;
