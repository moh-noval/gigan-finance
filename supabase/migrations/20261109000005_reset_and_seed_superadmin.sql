-- =====================================================================
-- Gigan Finance — Migration 0005 (All-in-One Reset & Seed Superadmin):
-- 1. Pastikan seluruh kolom lokasi, nomor WA, & device lock tersedia
-- 2. TRUNCATE / Kosongkan seluruh data user lama hingga bersih (mulai dari 0)
-- 3. Buat 1 Akun Utama Developer / Superadmin:
--    Email    : giganfinance@gmail.com
--    Password : #MNoval557798
--    Status   : Langsung Terverifikasi (Tanpa Perlu Verifikasi Email & Tanpa Data Biodata/Workspace)
-- 4. Pasang seluruh fungsi RPC Mobile & Web Dashboard Developer/Admin
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- BAGIAN 1: Pastikan Struktur Kolom Tabel Profiles Lengkap
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists whatsapp_number text,
  add column if not exists province text,
  add column if not exists city text,
  add column if not exists district text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists active_device_id text,
  add column if not exists suspended_reason text,
  add column if not exists suspended_at timestamptz;

create unique index if not exists profiles_whatsapp_unique_idx
  on public.profiles (whatsapp_number)
  where whatsapp_number is not null and whatsapp_number <> '' and status <> 'deleted';

create unique index if not exists profiles_active_device_unique_idx
  on public.profiles (active_device_id)
  where active_device_id is not null and active_device_id <> '' and status <> 'deleted';

-- ---------------------------------------------------------------------
-- BAGIAN 2: TRUNCATE Semua Data User (Mulai Bersih dari Awal / 0)
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.activity_logs') is not null then
    execute 'truncate table public.activity_logs cascade';
  end if;
  if to_regclass('public.user_devices') is not null then
    execute 'truncate table public.user_devices cascade';
  end if;
  if to_regclass('public.family_invitations') is not null then
    execute 'truncate table public.family_invitations cascade';
  end if;
  if to_regclass('public.workspace_members') is not null then
    execute 'truncate table public.workspace_members cascade';
  end if;
  if to_regclass('public.workspaces') is not null then
    execute 'truncate table public.workspaces cascade';
  end if;
  if to_regclass('public.profiles') is not null then
    execute 'truncate table public.profiles cascade';
  end if;
  if to_regclass('public.admin_users') is not null then
    execute 'truncate table public.admin_users cascade';
  end if;
end $$;

delete from auth.identities;
delete from auth.users;

-- ---------------------------------------------------------------------
-- BAGIAN 3: Buat 1 Akun Superadmin (giganfinance@gmail.com) Tanpa Verifikasi & Tanpa Biodata
-- ---------------------------------------------------------------------
do $$
declare
  v_admin_id uuid := '00000000-0000-0000-0000-000000000001';
  v_email text := 'giganfinance@gmail.com';
  v_password text := '#MNoval557798';
begin
  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_admin_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(v_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"],"role":"superadmin"}'::jsonb,
    '{"full_name":"Super Admin Gigan Finance","role":"superadmin"}'::jsonb,
    true,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  insert into auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    v_admin_id,
    v_admin_id::text,
    jsonb_build_object(
      'sub', v_admin_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    now(),
    now(),
    now()
  );

  if to_regclass('public.admin_users') is not null then
    begin
      execute 'insert into public.admin_users (user_id, role) values ($1, ''superadmin'') on conflict do nothing'
      using v_admin_id;
    exception when others then
      null;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- BAGIAN 4: Fungsi Otorisasi Superadmin (public.is_admin)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_has_admin_row boolean := false;
begin
  if v_uid is null then
    return false;
  end if;

  if v_email = 'giganfinance@gmail.com' then
    return true;
  end if;

  if exists (
    select 1 from auth.users
    where id = v_uid
      and (
        lower(email) = 'giganfinance@gmail.com'
        or coalesce(raw_app_meta_data ->> 'role', '') = 'superadmin'
        or coalesce(raw_user_meta_data ->> 'role', '') = 'superadmin'
      )
  ) then
    return true;
  end if;

  if to_regclass('public.admin_users') is not null then
    execute 'select exists(select 1 from public.admin_users where user_id = $1)'
    into v_has_admin_row
    using v_uid;
    if v_has_admin_row then
      return true;
    end if;
  end if;

  return false;
end $$;

grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- BAGIAN 5: Fungsi RPC Registrasi, 1-Device Lock & Dashboard Admin Web
-- ---------------------------------------------------------------------
create or replace function public.check_registration_uniqueness(
  p_email text,
  p_whatsapp_number text,
  p_device_id text default null
) returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_norm_email text := lower(trim(coalesce(p_email, '')));
  v_norm_wa text := regexp_replace(trim(coalesce(p_whatsapp_number, '')), '[^0-9]', '', 'g');
begin
  if v_norm_wa like '08%' then
    v_norm_wa := '62' || substr(v_norm_wa, 2);
  end if;

  if v_norm_email <> '' and (
    v_norm_email = 'giganfinance@gmail.com'
    or exists (select 1 from profiles where lower(email) = v_norm_email and status <> 'deleted')
  ) then
    return json_build_object(
      'ok', false,
      'code', 'EMAIL_TAKEN',
      'message', 'Alamat email ini sudah terdaftar pada akun lain (1 email hanya untuk 1 akun).'
    );
  end if;

  if v_norm_wa <> '' and exists (
    select 1 from profiles where whatsapp_number = v_norm_wa and status <> 'deleted'
  ) then
    return json_build_object(
      'ok', false,
      'code', 'WHATSAPP_TAKEN',
      'message', 'Nomor WhatsApp ini sudah terdaftar pada akun lain (1 nomor WA hanya untuk 1 akun).'
    );
  end if;

  if p_device_id is not null and p_device_id <> '' and p_device_id <> 'web-browser' and exists (
    select 1 from profiles where active_device_id = p_device_id and status <> 'deleted'
  ) then
    return json_build_object(
      'ok', false,
      'code', 'DEVICE_TAKEN',
      'message', 'Perangkat ini sudah terdaftar pada akun lain (1 perangkat hanya diizinkan untuk 1 akun).'
    );
  end if;

  return json_build_object('ok', true, 'code', null, 'message', null);
end $$;

grant execute on function public.check_registration_uniqueness(text, text, text) to anon, authenticated;

create or replace function public.complete_registration(
  p_full_name text,
  p_address text,
  p_whatsapp_number text default null,
  p_province text default null,
  p_city text default null,
  p_district text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_device_id text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_norm_wa text := nullif(regexp_replace(trim(coalesce(p_whatsapp_number, '')), '[^0-9]', '', 'g'), '');
  v_dev text := nullif(trim(coalesce(p_device_id, '')), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  if v_norm_wa is not null and v_norm_wa like '08%' then
    v_norm_wa := '62' || substr(v_norm_wa, 2);
  end if;

  if v_norm_wa is not null and exists (
    select 1 from profiles where whatsapp_number = v_norm_wa and id <> v_uid and status <> 'deleted'
  ) then
    raise exception 'WHATSAPP_ALREADY_REGISTERED';
  end if;

  if v_dev is not null and v_dev <> 'web-browser' and exists (
    select 1 from profiles where active_device_id = v_dev and id <> v_uid and status <> 'deleted'
  ) then
    raise exception 'DEVICE_ALREADY_REGISTERED';
  end if;

  insert into profiles (
    id, full_name, address, email, whatsapp_number,
    province, city, district, latitude, longitude, active_device_id, terms_accepted_at
  )
  values (
    v_uid,
    trim(p_full_name),
    trim(p_address),
    (select email from auth.users where id = v_uid),
    v_norm_wa,
    nullif(trim(coalesce(p_province, '')), ''),
    nullif(trim(coalesce(p_city, '')), ''),
    nullif(trim(coalesce(p_district, '')), ''),
    p_latitude,
    p_longitude,
    case when v_dev = 'web-browser' then null else v_dev end,
    now()
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        address = excluded.address,
        whatsapp_number = coalesce(excluded.whatsapp_number, profiles.whatsapp_number),
        province = coalesce(excluded.province, profiles.province),
        city = coalesce(excluded.city, profiles.city),
        district = coalesce(excluded.district, profiles.district),
        latitude = coalesce(excluded.latitude, profiles.latitude),
        longitude = coalesce(excluded.longitude, profiles.longitude),
        active_device_id = coalesce(profiles.active_device_id, excluded.active_device_id),
        last_active_at = now();

  select id into v_ws from workspaces where owner_id = v_uid and type = 'personal';
  if v_ws is null then
    insert into workspaces (name, type, owner_id) values ('Personal', 'personal', v_uid) returning id into v_ws;
    insert into workspace_members (workspace_id, user_id, role) values (v_ws, v_uid, 'owner');
    insert into activity_logs (user_id, workspace_id, activity_type, description)
    values (v_uid, v_ws, 'registration', 'User registered, personal workspace created');
  end if;
  return v_ws;
end $$;

grant execute on function public.complete_registration(text, text, text, text, text, text, double precision, double precision, text) to authenticated;

create or replace function public.register_device(
  p_identifier text, p_name text, p_platform text, p_app_version text
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prof profiles%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- Superadmin bypasses device lock
  if public.is_admin() then
    return;
  end if;

  select * into v_prof from profiles where id = v_uid;
  if found then
    if v_prof.status = 'suspended' then
      raise exception 'ACCOUNT_SUSPENDED';
    end if;

    if p_platform in ('android', 'ios') and p_identifier <> 'web-browser' then
      if v_prof.active_device_id is not null
         and v_prof.active_device_id <> ''
         and v_prof.active_device_id <> p_identifier then
        raise exception 'ACCOUNT_LOCKED_TO_OTHER_DEVICE';
      end if;

      if exists (
        select 1 from profiles
        where active_device_id = p_identifier and id <> v_uid and status <> 'deleted'
      ) then
        raise exception 'DEVICE_ALREADY_REGISTERED';
      end if;

      update profiles
        set active_device_id = p_identifier,
            last_active_at = now()
      where id = v_uid;
    end if;
  end if;

  delete from user_devices where user_id = v_uid and device_identifier <> p_identifier;

  insert into user_devices (user_id, device_identifier, device_name, platform, app_version, last_active_at)
  values (v_uid, p_identifier, p_name, p_platform, p_app_version, now())
  on conflict (user_id, device_identifier) do update
    set device_name = excluded.device_name,
        app_version = excluded.app_version,
        last_active_at = now();
end $$;

create or replace function public.admin_list_users()
returns table (
  id uuid,
  full_name text,
  email text,
  google_email text,
  whatsapp_number text,
  address text,
  province text,
  city text,
  district text,
  latitude double precision,
  longitude double precision,
  status text,
  suspended_reason text,
  active_device_id text,
  device_name text,
  device_platform text,
  app_version text,
  workspace_count bigint,
  last_active_at timestamptz,
  created_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;

  return query
  select
    p.id,
    p.full_name,
    p.email,
    p.google_email,
    p.whatsapp_number,
    p.address,
    p.province,
    p.city,
    p.district,
    p.latitude,
    p.longitude,
    p.status,
    p.suspended_reason,
    p.active_device_id,
    d.device_name,
    d.platform as device_platform,
    d.app_version,
    (select count(*) from workspace_members wm where wm.user_id = p.id and wm.status = 'active') as workspace_count,
    p.last_active_at,
    p.created_at
  from profiles p
  left join lateral (
    select ud.device_name, ud.platform, ud.app_version
    from user_devices ud
    where ud.user_id = p.id
    order by ud.last_active_at desc
    limit 1
  ) d on true
  where p.status <> 'deleted'
    and lower(coalesce(p.email, '')) <> 'giganfinance@gmail.com'
  order by p.created_at desc;
end $$;

create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_status text,
  p_reason text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('active', 'suspended', 'inactive') then
    raise exception 'INVALID_STATUS';
  end if;

  update profiles
  set status = p_status,
      suspended_reason = case when p_status = 'suspended' then p_reason else null end,
      suspended_at = case when p_status = 'suspended' then now() else null end,
      updated_at = now()
  where id = p_user_id;

  insert into activity_logs (user_id, activity_type, description)
  values (
    p_user_id,
    'admin_status_' || p_status,
    coalesce(p_reason, 'Changed by Superadmin')
  );
end $$;

create or replace function public.admin_reset_user_device(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;

  update profiles set active_device_id = null, updated_at = now() where id = p_user_id;
  delete from user_devices where user_id = p_user_id;

  insert into activity_logs (user_id, activity_type, description)
  values (p_user_id, 'admin_reset_device', 'Device lock reset by Superadmin');
end $$;

grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_user_status(uuid, text, text) to authenticated;
grant execute on function public.admin_reset_user_device(uuid) to authenticated;
