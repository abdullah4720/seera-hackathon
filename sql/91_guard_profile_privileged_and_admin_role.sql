-- 91: سدّ ثغرتين في الصلاحيات (بدون تغيير سياسات RLS القائمة — بمشغّلات حماية)
-- (1) المستخدم لا يستطيع تعديل الحقول الحسّاسة في ملفه (البريد/التفعيل/الإيقاف/طلب إعادة التعيين)
--     إلا الإدارة أو الدوال الموثوقة (security definer) أو مفتاح الخدمة.
-- (2) المنسّق لا يستطيع منح أو سحب أو تعديل دور الإدارة (admin) — الإدارة فقط.

create or replace function public.guard_profile_privileged()
returns trigger language plpgsql set search_path = public as $$
begin
  -- الدوال الموثوقة ومفتاح الخدمة تعمل بغير دور authenticated/anon
  if current_user not in ('authenticated','anon') or public.has_role('admin') then
    return new;
  end if;
  if new.email              is distinct from old.email
  or new.is_active          is distinct from old.is_active
  or new.activation_status  is distinct from old.activation_status
  or new.activated_at       is distinct from old.activated_at
  or new.deactivated_at     is distinct from old.deactivated_at
  or new.deactivated_by     is distinct from old.deactivated_by
  or new.deactivation_reason is distinct from old.deactivation_reason
  or new.reset_requested_at is distinct from old.reset_requested_at
  or new.reset_requested_by is distinct from old.reset_requested_by
  or new.reset_reason       is distinct from old.reset_reason then
    raise exception 'لا يمكن تعديل هذه البيانات إلا من الإدارة' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_privileged on public.profiles;
create trigger trg_guard_profile_privileged
  before update on public.profiles
  for each row execute function public.guard_profile_privileged();

create or replace function public.guard_admin_role_grant()
returns trigger language plpgsql set search_path = public as $$
declare v_admin int;
begin
  if current_user not in ('authenticated','anon') or public.has_role('admin') then
    return coalesce(new, old);
  end if;
  select id into v_admin from public.roles where key = 'admin';
  if (tg_op in ('INSERT','UPDATE') and new.role_id = v_admin)
  or (tg_op in ('UPDATE','DELETE') and old.role_id = v_admin) then
    raise exception 'منح أو سحب صلاحية الإدارة متاح للإدارة فقط' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_guard_admin_role_grant on public.user_roles;
create trigger trg_guard_admin_role_grant
  before insert or update or delete on public.user_roles
  for each row execute function public.guard_admin_role_grant();
