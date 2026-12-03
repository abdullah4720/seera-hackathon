-- 95: تعديل بيانات مشارك من لوحة الإدارة (الاسم، البريد، الجوال، الجهة)
-- البريد يُعدَّل في حساب الدخول (auth.users + identities) وفي الملف معًا.
-- للإدارة فقط. يرفض البريد المستخدم لحساب آخر. لا تغيير في سياسات RLS.

create or replace function public.admin_update_participant(
  p_user_id uuid, p_full_name text, p_email text, p_phone text, p_org text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(btrim(coalesce(p_email,''))); v_old text; v_changed boolean;
begin
  if not public.has_role('admin') then
    return jsonb_build_object('success', false, 'error', 'غير مخوّل');
  end if;
  select lower(email) into v_old from auth.users where id = p_user_id;
  if not found then return jsonb_build_object('success', false, 'error', 'الحساب غير موجود'); end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    return jsonb_build_object('success', false, 'error', 'البريد غير صحيح');
  end if;
  if coalesce(btrim(p_full_name), '') = '' then
    return jsonb_build_object('success', false, 'error', 'الاسم مطلوب');
  end if;

  v_changed := v_email <> coalesce(v_old, '');
  if v_changed then
    if exists (select 1 from auth.users where lower(email) = v_email and id <> p_user_id) then
      return jsonb_build_object('success', false, 'error', 'هذا البريد مستخدم لحساب آخر');
    end if;
    update auth.users set email = v_email, updated_at = now() where id = p_user_id;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
      where user_id = p_user_id and provider = 'email';
  end if;

  update public.profiles set
    full_name    = btrim(p_full_name),
    email        = v_email,
    phone        = public.normalize_phone(p_phone),
    organization = nullif(btrim(coalesce(p_org, '')), ''),
    updated_at   = now()
  where id = p_user_id;

  return jsonb_build_object('success', true, 'email_changed', v_changed, 'old_email', v_old);
end $$;

revoke all on function public.admin_update_participant(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_update_participant(uuid, text, text, text, text) to authenticated;
