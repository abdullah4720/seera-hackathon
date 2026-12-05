-- ============================================================
-- 110: بيانات التقرير الختامي (final-report.html)
-- ============================================================
-- دالة واحدة للإدارة والمنسقين فقط تعيد كل مؤشرات التقرير من البيانات الفعلية.
-- لا تغيير على RLS. الفريق التجريبي (اسم يبدأ بـ TEST) مستبعد من كل الأعداد.

create or replace function public.get_final_report()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_round uuid; v_res jsonb;
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    raise exception 'غير مخوّل';
  end if;
  select id into v_round from public.judging_rounds where is_active order by round_order desc limit 1;

  with ft as (   -- الفرق المعتمدة الفعلية
    select t.* from public.teams t where t.status = 'confirmed' and t.team_name not ilike 'test%'
  ), fm as (     -- أعضاء الفرق المعتمدة
    select distinct on (tm.user_id) tm.user_id, tm.team_id, tm.is_leader, p.full_name, p.gender, p.category, p.age_range,
           p.city, p.organization
    from public.team_members tm join ft on ft.id = tm.team_id join public.profiles p on p.id = tm.user_id
    order by tm.user_id, tm.is_leader desc
  ), sub as (    -- آخر تسليم لكل فريق
    select distinct on (s.team_id) s.* from public.submissions s join ft on ft.id = s.team_id
    order by s.team_id, s.is_final desc, s.version desc nulls last, s.submitted_at desc
  ), deck as (   -- ملف العرض التقديمي
    select distinct on (ds.team_id) ds.team_id, ds.file_url, ds.file_name
    from public.deliverable_submissions ds join ft on ft.id = ds.team_id
    order by ds.team_id, ds.submitted_at desc
  ), ev as (
    select e.* from public.judge_evaluations e where e.round_id = v_round and e.is_submitted
  ), crit_avg as ( -- متوسط كل معيار لكل مشروع (من 5)
    select sc.team_id, sc.criteria_id, round(avg(sc.score)::numeric, 2) a
    from public.scores sc join ev on ev.judge_user_id = sc.judge_user_id and ev.team_id = sc.team_id and ev.round_id = sc.round_id
    where sc.round_id = v_round group by 1, 2
  )
  select jsonb_build_object(
    'generated_at', now(),

    -- ===== التسجيل والمشاركة =====
    'registered_accounts', (select count(distinct ur.user_id) from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'participant'),
    'teams', (select count(*) from ft),
    'participants', (select count(*) from fm),
    'leaders', (select count(*) from fm where is_leader),
    'teams_with_submission', (select count(*) from sub),
    'teams_with_deck', (select count(*) from deck),
    'gender', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(gender, ''), 'غير محدد') k, count(*) n from fm group by 1) x),
    'category', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(category, ''), 'غير محدد') k, count(*) n from fm group by 1) x),
    'age', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(age_range, ''), 'غير محدد') k, count(*) n from fm group by 1) x),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select coalesce(nullif(btrim(city), ''), 'غير محدد') k, count(*) n from fm group by 1) x),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select coalesce(nullif(btrim(organization), ''), 'غير محدد') k, count(*) n from fm group by 1) x),
    'team_sizes', (select coalesce(jsonb_object_agg(k, n), '{}') from (select c::text k, count(*) n from (select team_id, count(*) c from fm group by 1) z group by 1) x)
  ) || jsonb_build_object(
    'tracks', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', k.name_ar, 'code', k.track_code, 'desc', k.description, 'long', k.long_description,
        'teams', (select count(*) from ft where ft.track_id = k.id),
        'participants', (select count(*) from fm join ft on ft.id = fm.team_id where ft.track_id = k.id),
        'submissions', (select count(*) from sub join ft on ft.id = sub.team_id where ft.track_id = k.id)
      ) order by k.display_order), '[]') from public.tracks k where k.is_active),

    -- ===== المشاريع =====
    'formats', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(custom_fields->>'digital_format', ''), 'غير محدد') k, count(*) n from sub group by 1) x),
    'project_types', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(btrim(custom_fields->>'project_type'), ''), 'غير محدد') k, count(*) n from sub group by 1) x),
    'audiences', (select coalesce(jsonb_object_agg(k, n), '{}') from (select coalesce(nullif(btrim(custom_fields->>'target_audience'), ''), 'غير محدد') k, count(*) n from sub group by 1) x),
    'prototypes', (select count(*) from sub where (custom_fields->>'has_prototype') in ('true', 'نعم')),
    'prototype_links', (select count(*) from sub where coalesce(custom_fields->>'prototype_link', '') ~* '^https?://'),

    -- ===== البرنامج والحضور =====
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('title', s.title, 'type', s.session_type, 'date', s.session_date,
        'minutes', s.duration_minutes, 'online', s.is_online, 'attended', (select count(distinct a.user_id) from public.prep_attendance a where a.session_id = s.id))
        order by s.session_date), '[]') from public.prep_sessions s),
    'program_days', (select coalesce(jsonb_agg(jsonb_build_object('phase', phase, 'day', day_number, 'starts', starts_at, 'ends', ends_at) order by starts_at), '[]') from public.program_days)
  ) || jsonb_build_object(
    'mentors', (select count(distinct mentor_user_id) from public.mentor_slots),
    'mentor_slots', (select count(*) from public.mentor_slots),
    'bookings_total', (select count(*) from public.mentor_bookings),
    'sessions_held', (select count(*) from public.mentor_bookings where held_at is not null),
    'mentoring_hours', (select coalesce(round(sum(extract(epoch from (s.end_time - s.start_time)) / 3600)::numeric, 1), 0)
        from public.mentor_bookings b join public.mentor_slots s on s.id = b.slot_id where b.held_at is not null),
    'teams_mentored', (select count(distinct b.team_id) from public.mentor_bookings b join ft on ft.id = b.team_id where b.held_at is not null),
    'mentor_rating', (select jsonb_build_object('n', count(*), 'avg', round(avg(rating)::numeric, 2), 'fit', round(avg(specialty_fit_rating)::numeric, 2)) from public.mentor_ratings),
    'mentor_fields', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select coalesce(nullif(btrim(split_part(p.specialization, '—', 1)), ''), 'غير محدد') k, count(distinct p.id) n
        from public.profiles p where p.id in (select mentor_user_id from public.mentor_slots) group by 1) x),
    'mentoring_by_day', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]') from (
        select to_char(s.start_time at time zone 'Asia/Riyadh', 'YYYY-MM-DD') d, count(*) n
        from public.mentor_bookings b join public.mentor_slots s on s.id = b.slot_id where b.held_at is not null group by 1) x)
  ) || jsonb_build_object(
    'judges', (select count(distinct judge_user_id) from public.judge_assignments where round_id = v_round),
    'committees', (select count(*) from public.judging_committees where is_active),
    'judge_fields', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select coalesce(nullif(btrim(split_part(p.specialization, '—', 1)), ''), 'غير محدد') k, count(distinct p.id) n
        from public.profiles p where p.id in (select judge_user_id from public.judge_assignments where round_id = v_round) group by 1) x),
    'criteria', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name_ar, 'desc', c.description, 'weight', c.weight, 'max', c.max_score,
        'avg', (select round(avg(sc.score)::numeric, 2) from public.scores sc join ev on ev.judge_user_id = sc.judge_user_id and ev.team_id = sc.team_id where sc.criteria_id = c.id))
        order by c.display_order), '[]') from public.judging_criteria c where c.round_id = v_round),
    'evaluations', (select count(*) from ev),
    'projects_judged', (select count(distinct team_id) from ev),
    'absent', (select count(*) from ft where ft.judging_absent),
    'approved', (select count(*) from public.judging_approvals a join ft on ft.id = a.team_id where a.round_id = v_round and a.status = 'approved'),
    'score_bands', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select case when s >= 90 then '90–100' when s >= 80 then '80–89' when s >= 70 then '70–79' when s >= 60 then '60–69' else 'أقل من 60' end k, count(*) n
        from (select fr.final_score * 20 s from public.final_rankings fr join ft on ft.id = fr.team_id where fr.round_id = v_round and fr.final_score is not null) z group by 1) x)
  ) || jsonb_build_object(
    'ai', (select jsonb_build_object(
        'questions', count(*) filter (where m.role = 'user'),
        'answers', count(*) filter (where m.role = 'assistant'),
        'users', count(distinct m.user_id) filter (where m.role = 'user'),
        'teams', count(distinct m.team_id) filter (where m.role = 'user'),
        'conversations', count(distinct m.conversation_id),
        'evaluations', count(*) filter (where m.role = 'user' and m.mode = 'evaluate'),
        'chats', count(*) filter (where m.role = 'user' and coalesce(m.mode, 'chat') = 'chat'),
        'with_sources', count(*) filter (where m.role = 'assistant' and coalesce(m.sources_count, 0) > 0),
        'first', min(m.created_at), 'last', max(m.created_at))
      from public.ai_advisor_messages m),
    'ai_days', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]') from (
        select to_char(created_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD') d, count(*) n from public.ai_advisor_messages where role = 'user' group by 1) x),
    'ai_hours', (select coalesce(jsonb_agg(jsonb_build_object('h', h, 'n', n) order by h), '[]') from (
        select extract(hour from created_at at time zone 'Asia/Riyadh')::int h, count(*) n from public.ai_advisor_messages where role = 'user' group by 1) x),
    'ai_topics', (select coalesce(jsonb_agg(jsonb_build_object('k', topic, 'n', n) order by n desc), '[]') from (
        select topic, count(*) n from public.ai_advisor_analysis group by 1) x),
    'ai_tracks', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (
        select coalesce(tr.name_ar, 'غير محدد') k, count(*) n from public.ai_advisor_messages m
        left join public.teams t on t.id = m.team_id left join public.tracks tr on tr.id = t.track_id where m.role = 'user' group by 1) x),
    'ai_top_questions', (select coalesce(jsonb_agg(jsonb_build_object('q', q, 'n', n) order by n desc), '[]') from (
        select btrim(content) q, count(*) n from public.ai_advisor_messages where role = 'user' and length(content) between 10 and 140
        group by 1 having count(*) >= 3 order by 2 desc limit 8) x),
    'ai_feedback', (select jsonb_build_object('up', count(*) filter (where rating > 0), 'down', count(*) filter (where rating < 0)) from public.ai_advisor_feedback)
  ) || jsonb_build_object(
    'survey', (select jsonb_build_object('title', s.title, 'responses', (select count(*) from public.survey_responses r where r.survey_id = s.id),
        'nps', (select round(avg(nps_score)::numeric, 1) from public.survey_responses r where r.survey_id = s.id),
        'questions', (select coalesce(jsonb_agg(jsonb_build_object('label', q->>'label', 'type', q->>'type',
            'avg', case when q->>'type' = 'nps' then (select round(avg(nullif(r.answers_json->>(q->>'id'), '')::numeric), 2) from public.survey_responses r where r.survey_id = s.id and (r.answers_json->>(q->>'id')) ~ '^\d+(\.\d+)?$') end,
            'dist', case when q->>'type' = 'choice' then (select jsonb_object_agg(a, c) from (select r.answers_json->>(q->>'id') a, count(*) c from public.survey_responses r where r.survey_id = s.id and coalesce(r.answers_json->>(q->>'id'), '') <> '' group by 1) y) end)), '[]')
          from jsonb_array_elements(s.questions_json) q where q->>'type' <> 'text'))
      from public.surveys s order by (select count(*) from public.survey_responses r where r.survey_id = s.id) desc limit 1),
    'certificates', (select coalesce(jsonb_object_agg(k, n), '{}') from (select ct.name_ar k, count(*) n from public.certificates c join public.certificate_types ct on ct.id = c.cert_type_id group by 1) x),

    -- ===== التنظيم =====
    'organizers', (select count(distinct ur.user_id) from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key in ('admin', 'facilitator', 'coordinator')),
    'facilitators', (select count(distinct ur.user_id) from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'facilitator')
  ) || jsonb_build_object(
    'projects', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', ft.id, 'code', ft.team_code, 'team', ft.team_name, 'track', tr.name_ar, 'track_code', tr.track_code,
        'title', coalesce(sub.title, ft.team_name), 'desc', sub.description, 'fields', coalesce(sub.custom_fields, '{}'),
        'file', nullif(sub.file_url, ''), 'deck', deck.file_url,
        'members', (select coalesce(jsonb_agg(fm.full_name order by fm.is_leader desc, fm.full_name), '[]') from fm where fm.team_id = ft.id),
        'orgs', (select coalesce(jsonb_agg(distinct nullif(btrim(fm.organization), '')) filter (where nullif(btrim(fm.organization), '') is not null), '[]') from fm where fm.team_id = ft.id),
        'mentoring', (select count(*) from public.mentor_bookings b where b.team_id = ft.id and b.held_at is not null),
        'ai_questions', (select count(*) from public.ai_advisor_messages m where m.team_id = ft.id and m.role = 'user'),
        'absent', ft.judging_absent,
        'judges', (select count(*) from ev where ev.team_id = ft.id),
        'approved', fr.approval_status = 'approved',
        'score', case when fr.approval_status = 'approved' and fr.final_score is not null then round(fr.final_score * 20, 2) end,
        'rank', fr.rank_in_track,
        'criteria', case when fr.approval_status = 'approved' then (select jsonb_object_agg(ca.criteria_id, ca.a) from crit_avg ca where ca.team_id = ft.id) end
      ) order by tr.display_order, ft.team_code), '[]')
      from ft left join public.tracks tr on tr.id = ft.track_id
      left join sub on sub.team_id = ft.id left join deck on deck.team_id = ft.id
      left join public.final_rankings fr on fr.team_id = ft.id and fr.round_id = v_round)
  ) into v_res;
  return v_res;
end $$;

revoke all on function public.get_final_report() from public, anon;
grant execute on function public.get_final_report() to authenticated;

-- صور المشاريع من حاوية project-files (مجلد لكل فريق) — للإدارة فقط
create or replace function public.get_report_project_images()
returns jsonb language plpgsql stable security definer set search_path to 'public', 'storage' as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then raise exception 'غير مخوّل'; end if;
  return coalesce((select jsonb_object_agg(team, imgs) from (
    select split_part(o.name, '/', 1) team, jsonb_agg(o.name order by o.created_at) imgs
    from (select distinct on (split_part(name, '/', 1), metadata->>'size') name, created_at, metadata
          from storage.objects where bucket_id = 'project-files' and coalesce(metadata->>'mimetype', '') like 'image/%'
          order by split_part(name, '/', 1), metadata->>'size', created_at) o
    group by 1) x), '{}'::jsonb);
end $$;
revoke all on function public.get_report_project_images() from public, anon;
grant execute on function public.get_report_project_images() to authenticated;

-- معرض صور التقرير: قائمة {path, cat, caption, date} لملفات report-images/final/...
insert into public.platform_settings(key, value) values ('report_gallery', '[]') on conflict (key) do nothing;

-- 111: get_report_extras() — لجان التحكيم، ميل المحكّمين (مجهول)، المعايير حسب المسار، أسماء المرشدين والمحكّمين والمنظمين، نصوص الاستبيان. (مطبّق عبر migration 111_report_extras)
