-- تحليل أسئلة المرشد الذكي — للإدارة فقط (لا يراه المشاركون)
create table if not exists public.ai_advisor_analysis (
  message_id uuid primary key references public.ai_advisor_messages(id) on delete cascade,
  team_id uuid references public.teams(id) on delete cascade,
  topic text not null,
  needs_specialist boolean not null default false,
  need_note text,
  model text,
  created_at timestamptz not null default now()
);
create index if not exists ai_advisor_analysis_team_idx on public.ai_advisor_analysis(team_id);
create index if not exists ai_advisor_analysis_topic_idx on public.ai_advisor_analysis(topic);

alter table public.ai_advisor_analysis enable row level security;
drop policy if exists ai_advisor_analysis_admin_read on public.ai_advisor_analysis;
create policy ai_advisor_analysis_admin_read on public.ai_advisor_analysis
  for select to authenticated using (public.has_role('admin') or public.has_role('coordinator'));
revoke insert, update, delete on public.ai_advisor_analysis from anon, authenticated;

insert into public.platform_settings(key, value) values ('ai_advisor_analysis', 'true')
on conflict (key) do nothing;
