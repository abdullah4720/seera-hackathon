-- 92: المرشدون والمحكّمون والمنظّمون لا يُعدّون «مشاركين»
-- (1) التسجيل من صفحات المرشد/المحكّم/المنظّم (signup_role في بيانات التسجيل) لا يمنح دور «مشارك».
-- (2) عند منح دور مرشد/محكّم/منظّم يُسحب دور «مشارك» إن لم يكن صاحبه ضمن أي فريق
--     (يغطي دوال الاعتماد ونافذة الأدوار في لوحة الإدارة).
-- (3) تنظيف الحسابات الحالية بالقاعدة نفسها، مع استثناء حسابات الإدارة.
-- لا تغيير في سياسات RLS.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone, organization)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'organization'
  )
  on conflict (id) do nothing;
  if coalesce(new.raw_user_meta_data->>'signup_role', '') not in ('mentor','judge','facilitator') then
    insert into public.user_roles (user_id, role_id)
    select new.id, id from public.roles where key = 'participant'
    on conflict (user_id, role_id, track_id) do nothing;
  end if;
  return new;
end $$;

create or replace function public.drop_participant_for_staff()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.roles where id = new.role_id and key in ('mentor','judge','facilitator'))
     and not exists (select 1 from public.team_members where user_id = new.user_id)
     and not exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                     where ur.user_id = new.user_id and r.key = 'admin') then
    delete from public.user_roles
    where user_id = new.user_id
      and role_id = (select id from public.roles where key = 'participant');
  end if;
  return new;
end $$;

drop trigger if exists trg_drop_participant_for_staff on public.user_roles;
create trigger trg_drop_participant_for_staff
  after insert on public.user_roles
  for each row execute function public.drop_participant_for_staff();

-- (3) تنظيف الحاليين
delete from public.user_roles ur
using public.roles rp
where rp.id = ur.role_id and rp.key = 'participant'
  and exists (select 1 from public.user_roles s join public.roles r on r.id = s.role_id
              where s.user_id = ur.user_id and r.key in ('mentor','judge','facilitator'))
  and not exists (select 1 from public.team_members tm where tm.user_id = ur.user_id)
  and not exists (select 1 from public.user_roles a join public.roles r on r.id = a.role_id
                  where a.user_id = ur.user_id and r.key = 'admin');
