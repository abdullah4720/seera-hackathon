-- 99: المرشد الذكي (الإصدار 2): المحادثات المتعددة، التوثيق، التقييمات، ولوحة الإدارة
-- جداول/أعمدة جديدة فقط بسياسات خاصة بها؛ لا تغيير في سياسات الجداول القائمة.

-- (1) أعمدة جديدة على الرسائل
alter table public.ai_advisor_messages
  add column if not exists conversation_id uuid,
  add column if not exists sources_count  int not null default 0,
  add column if not exists verification   text check (verification in ('verified','unverified')),
  add column if not exists cache_read     int,
  add column if not exists cache_write    int;

-- الرسائل السابقة: محادثة واحدة لكل فريق
with t as (select distinct team_id, gen_random_uuid() as cid from public.ai_advisor_messages where conversation_id is null)
update public.ai_advisor_messages m set conversation_id = t.cid from t where m.team_id = t.team_id and m.conversation_id is null;

create index if not exists ai_advisor_messages_conv_idx on public.ai_advisor_messages(conversation_id, created_at);

-- (2) التقييمات 👍/👎
create table if not exists public.ai_advisor_feedback (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.ai_advisor_messages(id) on delete cascade,
  team_id     uuid not null references public.teams(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  rating      smallint not null check (rating in (1, -1)),
  reason      text,
  note        text,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  admin_note  text,
  unique (message_id, user_id)
);
create index if not exists ai_advisor_feedback_team_idx on public.ai_advisor_feedback(team_id, created_at);
alter table public.ai_advisor_feedback enable row level security;
drop policy if exists ai_advisor_feedback_select on public.ai_advisor_feedback;
create policy ai_advisor_feedback_select on public.ai_advisor_feedback
  for select using (user_id = auth.uid() or public.has_role('admin'));
revoke all on public.ai_advisor_feedback from anon;
grant select on public.ai_advisor_feedback to authenticated;
-- الكتابة عبر الدوال فقط

-- تقييم رد (عضو الفريق صاحب المحادثة فقط، تقييم واحد لكل عضو لكل رد، قابل للتعديل)
create or replace function public.ai_advisor_rate(p_message_id uuid, p_rating int, p_reason text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_role text;
begin
  if auth.uid() is null then return jsonb_build_object('success', false, 'error', 'يلزم تسجيل الدخول'); end if;
  if p_rating not in (1, -1) then return jsonb_build_object('success', false, 'error', 'تقييم غير صالح'); end if;
  select team_id, role into v_team, v_role from public.ai_advisor_messages where id = p_message_id;
  if v_team is null or v_role <> 'assistant' then return jsonb_build_object('success', false, 'error', 'الرد غير موجود'); end if;
  if not public.is_team_member(v_team) then return jsonb_build_object('success', false, 'error', 'غير مخوّل'); end if;
  insert into public.ai_advisor_feedback(message_id, team_id, user_id, rating, reason, note)
  values (p_message_id, v_team, auth.uid(), p_rating, nullif(left(btrim(coalesce(p_reason,'')),100),''), nullif(left(btrim(coalesce(p_note,'')),1000),''))
  on conflict (message_id, user_id) do update set rating = excluded.rating, reason = excluded.reason, note = excluded.note,
    created_at = now(), reviewed_at = null, reviewed_by = null;
  return jsonb_build_object('success', true);
end $$;

-- مراجعة الإدارة لتقييم
create or replace function public.ai_advisor_review(p_feedback_id uuid, p_note text default null, p_reviewed boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then return jsonb_build_object('success', false, 'error', 'غير مخوّل'); end if;
  update public.ai_advisor_feedback
     set reviewed_at = case when p_reviewed then now() else null end,
         reviewed_by = case when p_reviewed then auth.uid() else null end,
         admin_note  = coalesce(nullif(btrim(coalesce(p_note,'')),''), admin_note)
   where id = p_feedback_id;
  return jsonb_build_object('success', found);
end $$;

-- (3) إحصائيات الإدارة (تحلّ محل ai_advisor_stats)
create or replace function public.ai_advisor_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_today timestamptz := (date_trunc('day', now() at time zone 'Asia/Riyadh')) at time zone 'Asia/Riyadh';
begin
  if not public.has_role('admin') then raise exception 'غير مخوّل'; end if;
  return jsonb_build_object(
    'teams_used',    (select count(distinct team_id) from public.ai_advisor_messages where role = 'user'),
    'questions',     (select count(*) from public.ai_advisor_messages where role = 'user'),
    'today',         (select count(*) from public.ai_advisor_messages where role = 'user' and created_at >= v_today),
    'conversations', (select count(distinct conversation_id) from public.ai_advisor_messages),
    'evaluations',   (select count(*) from public.ai_advisor_messages where role = 'user' and mode = 'evaluate'),
    'verified',      (select count(*) from public.ai_advisor_messages where role = 'assistant' and verification = 'verified'),
    'unverified',    (select count(*) from public.ai_advisor_messages where role = 'assistant' and verification = 'unverified'),
    'likes',         (select count(*) from public.ai_advisor_feedback where rating = 1),
    'dislikes',      (select count(*) from public.ai_advisor_feedback where rating = -1),
    'pending_review',(select count(*) from public.ai_advisor_feedback where rating = -1 and reviewed_at is null),
    'tokens_in',     (select coalesce(sum(tokens_in),0) from public.ai_advisor_messages),
    'tokens_out',    (select coalesce(sum(tokens_out),0) from public.ai_advisor_messages),
    'cache_read',    (select coalesce(sum(cache_read),0) from public.ai_advisor_messages),
    'cache_write',   (select coalesce(sum(cache_write),0) from public.ai_advisor_messages)
  );
end $$;

-- قائمة الفرق التي استخدمت المرشد
create or replace function public.ai_advisor_teams()
returns table(team_id uuid, team_code text, team_name text, track text, questions bigint, conversations bigint,
              dislikes bigint, last_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then raise exception 'غير مخوّل'; end if;
  return query
  select t.id, t.team_code, t.team_name, tr.name_ar,
         count(*) filter (where m.role = 'user'),
         count(distinct m.conversation_id),
         (select count(*) from public.ai_advisor_feedback f where f.team_id = t.id and f.rating = -1),
         max(m.created_at)
  from public.ai_advisor_messages m
  join public.teams t on t.id = m.team_id
  left join public.tracks tr on tr.id = t.track_id
  group by t.id, t.team_code, t.team_name, tr.name_ar
  order by max(m.created_at) desc;
end $$;

revoke all on function public.ai_advisor_rate(uuid, int, text, text) from public, anon;
revoke all on function public.ai_advisor_review(uuid, text, boolean) from public, anon;
revoke all on function public.ai_advisor_overview() from public, anon;
revoke all on function public.ai_advisor_teams() from public, anon;
grant execute on function public.ai_advisor_rate(uuid, int, text, text) to authenticated;
grant execute on function public.ai_advisor_review(uuid, text, boolean) to authenticated;
grant execute on function public.ai_advisor_overview() to authenticated;
grant execute on function public.ai_advisor_teams() to authenticated;

insert into public.platform_settings(key, value) values ('ai_advisor_web_search', 'true')
on conflict (key) do nothing;
