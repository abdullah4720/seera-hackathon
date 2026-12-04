-- 98: المرشد الذكي — سجل المحادثات وإعداداته
-- الكتابة تتم من دالة الحافة ai-advisor بمفتاح الخدمة فقط؛ العميل يقرأ محادثات فريقه.
-- جدول جديد بسياسات خاصة به؛ لا تغيير في سياسات الجداول القائمة.

create table if not exists public.ai_advisor_messages (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  role        text not null check (role in ('user','assistant')),
  mode        text not null default 'chat' check (mode in ('chat','evaluate')),
  content     text not null,
  tokens_in   int,
  tokens_out  int,
  created_at  timestamptz not null default now()
);
create index if not exists ai_advisor_messages_team_idx on public.ai_advisor_messages(team_id, created_at);

alter table public.ai_advisor_messages enable row level security;

drop policy if exists ai_advisor_select_team_or_admin on public.ai_advisor_messages;
create policy ai_advisor_select_team_or_admin on public.ai_advisor_messages
  for select using (public.is_team_member(team_id) or public.has_role('admin') or public.has_role('coordinator'));
-- لا سياسات insert/update/delete: الكتابة عبر مفتاح الخدمة فقط

revoke all on public.ai_advisor_messages from anon;
grant select on public.ai_advisor_messages to authenticated;

insert into public.platform_settings(key, value) values
  ('ai_advisor_enabled', 'true'),
  ('ai_advisor_daily_limit', '30')
on conflict (key) do nothing;

-- إحصائيات للإدارة
create or replace function public.ai_advisor_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_role('admin') or public.has_role('coordinator')) then
    raise exception 'غير مخوّل';
  end if;
  return jsonb_build_object(
    'teams_used',   (select count(distinct team_id) from public.ai_advisor_messages where role = 'user'),
    'questions',    (select count(*) from public.ai_advisor_messages where role = 'user'),
    'today',        (select count(*) from public.ai_advisor_messages where role = 'user'
                       and created_at >= date_trunc('day', now() at time zone 'Asia/Riyadh') at time zone 'Asia/Riyadh'),
    'evaluations',  (select count(*) from public.ai_advisor_messages where role = 'user' and mode = 'evaluate'),
    'tokens_in',    (select coalesce(sum(tokens_in),0) from public.ai_advisor_messages),
    'tokens_out',   (select coalesce(sum(tokens_out),0) from public.ai_advisor_messages),
    'recent', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select m.created_at, t.team_code, t.team_name, m.mode, left(m.content, 160) as content
        from public.ai_advisor_messages m join public.teams t on t.id = m.team_id
        where m.role = 'user' order by m.created_at desc limit 30) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.ai_advisor_stats() from public, anon;
grant execute on function public.ai_advisor_stats() to authenticated;
