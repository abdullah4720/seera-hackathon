-- ============================================================
-- 93) رمز الفريق = رقم المشروع في ملف الاستيراد + ترتيب قوائم التحضير بالرمز
-- ------------------------------------------------------------
-- • import_team (في 90) صار يمرّر reg_no إلى team_code، فلا يولّد
--   المشغّل generate_team_code رقمًا تسلسليًا للفرق المستوردة.
-- • الفرق المستوردة سابقًا: team_code = registration_no.
-- • facilitator_roster: الترتيب برمز الفريق (S1-01، S1-02…) بدل اسمه.
-- نُفّذ على قاعدة الإنتاج في 2026-12-03 (مع حذف 3 فرق تجريبية).
-- ============================================================

update public.teams set team_code = registration_no
where coalesce(btrim(registration_no), '') <> '' and team_code is distinct from registration_no;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.import_team(jsonb)'::regprocedure);
  if position('registration_no, team_code)' in d) = 0 then
    d := replace(d,
      'insert into public.teams (team_name, track_id, status, registration_no)
    values (v_name, v_track_id, ''confirmed'', nullif(btrim(p_team->>''reg_no''), ''''))',
      'insert into public.teams (team_name, track_id, status, registration_no, team_code)
    values (v_name, v_track_id, ''confirmed'', nullif(btrim(p_team->>''reg_no''), ''''), nullif(btrim(p_team->>''reg_no''), ''''))');
    execute d;
  end if;

  d := pg_get_functiondef('public.facilitator_roster(uuid)'::regprocedure);
  if position('order by t.team_code' in d) = 0 then
    d := replace(d, 'order by tr.name_ar, t.team_name, tm.is_leader desc, p.full_name',
                    'order by t.team_code nulls last, t.team_name, tm.is_leader desc, p.full_name');
    execute d;
  end if;
end $$;
