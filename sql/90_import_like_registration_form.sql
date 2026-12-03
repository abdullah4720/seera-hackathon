-- ============================================================
-- 90) الاستيراد على صيغة استمارة التسجيل
-- ------------------------------------------------------------
-- • حجم الفريق الأعلى 6 (قائد + 5 أعضاء) كما في الاستمارة.
-- • حقول تفاصيل المشروع من الاستمارة تُضاف لتعريفات حقول المشروع
--   (غير إلزامية) فتظهر للفريق والإدارة والمحكّم:
--     القيمة النبوية المستهدفة، نوع المشروع، الخبرة السابقة، الأدوات
--   و«الفئة المستفيدة» تذهب إلى target_audience و«النموذج الأولي» إلى has_prototype.
-- • import_team يحفظ: custom_fields (دمج مع الموجود)، رابط ملف الفكرة
--   في submissions.file_url، وتخصص العضو في profiles.specialization.
-- ============================================================

update public.tracks set max_team_size = 6 where coalesce(max_team_size, 0) < 6;

insert into public.submission_field_definitions (field_key, label_ar, field_type, is_required, display_order, is_active)
select v.k, v.l, v.t, false, v.o, true
from (values
  ('prophetic_value',  'القيمة النبوية المستهدفة',                      'textarea', 8),
  ('project_type',     'نوع المشروع',                                    'text',     9),
  ('prior_experience', 'هل لدى الفريق خبرة سابقة في مشاريع مشابهة؟',     'text',     10),
  ('tools',            'الأدوات أو التقنيات التي سيتم استخدامها',        'textarea', 11)
) v(k, l, t, o)
where not exists (select 1 from public.submission_field_definitions d where d.field_key = v.k);

create or replace function public.import_team(p_team jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_track_id uuid; v_team_id uuid; v_member jsonb; v_uid uuid;
  v_email text; v_phone text; v_is_new boolean;
  v_created int := 0; v_linked int := 0;
  v_warnings text[] := '{}'; v_name text;
  v_custom jsonb := coalesce(p_team->'custom', '{}'::jsonb);
  v_file text := nullif(btrim(coalesce(p_team->>'file_url', '')), '');
  v_has_project boolean;
begin
  if not exists (
    select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.key in ('admin','coordinator')
  ) then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;

  v_name := btrim(coalesce(p_team->>'team_name', ''));
  if v_name = '' then
    return jsonb_build_object('success', false, 'error', 'اسم الفريق مطلوب');
  end if;

  v_track_id := public.match_track(p_team->>'track');
  if v_track_id is null then
    return jsonb_build_object('success', false,
      'error', 'المسار غير معروف: ' || coalesce(p_team->>'track', '(فارغ)'), 'team', v_name);
  end if;

  select id into v_team_id from public.teams
  where registration_no = nullif(btrim(p_team->>'reg_no'), '') limit 1;

  if v_team_id is null then
    insert into public.teams (team_name, track_id, status, registration_no, team_code)
    values (v_name, v_track_id, 'confirmed', nullif(btrim(p_team->>'reg_no'), ''), nullif(btrim(p_team->>'reg_no'), ''))
    returning id into v_team_id;
  else
    update public.teams set team_name = v_name, track_id = v_track_id, status = 'confirmed'
    where id = v_team_id;
  end if;

  -- المشروع: العنوان والوصف وملف الفكرة وتفاصيل الاستمارة
  v_has_project := coalesce(btrim(p_team->>'project_title'), '') <> '' or v_file is not null or v_custom <> '{}'::jsonb;
  if v_has_project then
    if exists (select 1 from public.submissions where team_id = v_team_id) then
      update public.submissions
      set title        = coalesce(nullif(btrim(p_team->>'project_title'), ''), title),
          description  = coalesce(nullif(btrim(p_team->>'project_desc'), ''), description),
          file_url     = coalesce(v_file, file_url),
          custom_fields = coalesce(custom_fields, '{}'::jsonb) || v_custom
      where team_id = v_team_id
        and version = (select max(version) from public.submissions where team_id = v_team_id);
    else
      insert into public.submissions (team_id, title, description, file_url, custom_fields, version)
      values (v_team_id, coalesce(nullif(btrim(p_team->>'project_title'), ''), v_name),
              nullif(btrim(p_team->>'project_desc'), ''), v_file, v_custom, 1);
    end if;
  end if;

  for v_member in select * from jsonb_array_elements(coalesce(p_team->'members', '[]'::jsonb)) loop
    v_email := lower(btrim(coalesce(v_member->>'email', '')));
    v_phone := public.normalize_phone(v_member->>'phone');
    if v_email = '' then
      v_warnings := v_warnings || ('عضو بلا بريد في فريق ' || v_name);
      continue;
    end if;

    select id into v_uid from auth.users where lower(email) = v_email limit 1;
    v_is_new := v_uid is null;
    if v_is_new then
      v_uid := public.create_auth_user_for_import(v_email, v_member->>'name');
      v_created := v_created + 1;
    end if;

    insert into public.profiles (id, full_name, email, phone, organization,
                                 category, city, gender, project_role, specialization, activation_status)
    values (v_uid, coalesce(nullif(btrim(v_member->>'name'), ''), split_part(v_email, '@', 1)),
            v_email, v_phone,
            nullif(btrim(v_member->>'org'), ''), nullif(btrim(v_member->>'category'), ''),
            nullif(btrim(v_member->>'city'), ''),
            case lower(btrim(coalesce(v_member->>'gender','')))
              when 'ذكر' then 'ذكر' when 'أنثى' then 'أنثى' when 'انثى' then 'أنثى'
              when 'male' then 'ذكر' when 'female' then 'أنثى' else null end,
            nullif(btrim(v_member->>'role'), ''),
            nullif(btrim(v_member->>'specialization'), ''),
            case when v_is_new then 'pending' else 'active' end)
    on conflict (id) do update set
      full_name    = coalesce(nullif(btrim(v_member->>'name'), ''), public.profiles.full_name),
      phone        = coalesce(excluded.phone, public.profiles.phone),
      organization = coalesce(excluded.organization, public.profiles.organization),
      category     = coalesce(excluded.category, public.profiles.category),
      city         = coalesce(excluded.city, public.profiles.city),
      gender       = coalesce(excluded.gender, public.profiles.gender),
      project_role = coalesce(excluded.project_role, public.profiles.project_role),
      specialization = coalesce(excluded.specialization, public.profiles.specialization),
      activation_status = case when v_is_new then 'pending' else public.profiles.activation_status end;

    delete from public.team_members where user_id = v_uid and team_id <> v_team_id;
    insert into public.team_members (team_id, user_id, is_leader)
    values (v_team_id, v_uid, coalesce((v_member->>'is_leader')::boolean, false))
    on conflict (team_id, user_id) do update set is_leader = excluded.is_leader;
    v_linked := v_linked + 1;
  end loop;

  return jsonb_build_object('success', true, 'team_id', v_team_id, 'team', v_name,
    'accounts_created', v_created, 'members_linked', v_linked, 'warnings', to_jsonb(v_warnings));
exception when others then
  return jsonb_build_object('success', false, 'team', v_name, 'error', sqlerrm);
end $$;
