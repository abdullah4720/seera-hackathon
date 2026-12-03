-- 96: إصلاح تفعيل الحسابات المستوردة
-- (1) normalize_phone: يقبل الأرقام العربية/الفارسية (٠٥٥…) وصيغة 00966 — كانت تُحذف فيفشل التطابق.
-- (2) activate_imported_account: رسالة واضحة لمن فعّل حسابه سابقًا (يُكشف ذلك فقط عند تطابق البريد والجوال).
-- لا تغيير في سياسات RLS.

create or replace function public.normalize_phone(p_phone text)
returns text language plpgsql immutable set search_path = public as $$
declare v text;
begin
  v := translate(coalesce(p_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  v := regexp_replace(v, '[^0-9]', '', 'g');
  if v = '' then return null; end if;
  if v like '00966%' then v := substring(v from 3); end if;
  if v like '966%' and length(v) = 12 then v := '0' || substring(v from 4); end if;
  if length(v) = 9 and v like '5%' then v := '0' || v; end if;
  return v;
end $$;

create or replace function public.activate_imported_account(p_email text, p_phone text, p_new_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid; v_status text; v_stored text; v_activated timestamptz; v_reset_at timestamptz; v_ok boolean; v_phone_ok boolean;
begin
  if length(coalesce(p_new_password, '')) < 6 then
    return jsonb_build_object('success', false, 'error', 'كلمة المرور يجب ألا تقل عن ستة أحرف');
  end if;

  select p.id, p.activation_status, p.phone, p.activated_at, p.reset_requested_at
    into v_uid, v_status, v_stored, v_activated, v_reset_at
  from public.profiles p where lower(p.email) = lower(btrim(p_email));

  v_phone_ok := v_uid is not null
    and public.normalize_phone(v_stored) is not null
    and public.normalize_phone(v_stored) = public.normalize_phone(p_phone);

  v_ok := v_phone_ok
    and ((v_status = 'pending' and v_activated is null)
         or (v_status = 'reset_requested' and v_reset_at > now() - interval '48 hours'));

  if not coalesce(v_ok, false) then
    if coalesce(v_phone_ok, false) and v_status = 'active' then
      return jsonb_build_object('success', false, 'error',
        'حسابك مفعّل مسبقًا. ادخل من تبويب «لدي حساب» بكلمة المرور التي اخترتها، وإن نسيتها فاطلب من المنظمين فتح نافذة إعادة تعيين');
    end if;
    return jsonb_build_object('success', false,
      'error', 'تعذّر التفعيل: تأكد من البريد ورقم الجوال المسجَّلين، أو اطلب من المنظمين فتح نافذة إعادة تعيين');
  end if;

  update auth.users
  set encrypted_password = crypt(p_new_password, gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = v_uid;

  update public.profiles
  set activation_status = 'active', activated_at = coalesce(activated_at, now()),
      reset_requested_at = null, reset_requested_by = null, reset_reason = null
  where id = v_uid;
  return jsonb_build_object('success', true);
end $$;
