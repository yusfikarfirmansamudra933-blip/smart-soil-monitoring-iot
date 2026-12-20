-- Run as a single transaction. Do not cascade through unexpected dependencies.
begin;
lock table public.soil_devices in access exclusive mode;
create schema if not exists soil_archive;
revoke all on schema soil_archive from public, anon, authenticated;
create table if not exists soil_archive.legacy_device_access(
  device_id text primary key, previous_plan text, previous_expiry timestamptz,
  archived_at timestamptz not null default now()
);
revoke all on soil_archive.legacy_device_access from public,anon,authenticated;
alter table soil_archive.legacy_device_access enable row level security;
do $$ begin
 if exists(select from information_schema.columns where table_schema='public' and table_name='soil_devices' and column_name='subscription_plan') then
   insert into soil_archive.legacy_device_access(device_id,previous_plan,previous_expiry)
   select device_id,subscription_plan,pro_expires_at from public.soil_devices on conflict do nothing;
   if exists(select device_id,subscription_plan,pro_expires_at from public.soil_devices
             except select device_id,previous_plan,previous_expiry from soil_archive.legacy_device_access)
   then raise exception 'Legacy metadata verification failed'; end if;
 end if;
end $$;
alter policy soil_telemetry_select on public.soil_telemetry to authenticated using (
 public.is_soil_owner_admin() or exists(select 1 from public.soil_devices d
 where d.device_id=soil_telemetry.device_id and d.owner_user_id=(select auth.uid())));
drop function if exists public.admin_extend_soil_subscription(text,integer);
drop function if exists public.admin_list_soil_devices();
drop trigger if exists trg_protect_soil_device_commercial_fields on public.soil_devices;
drop function if exists public.protect_soil_device_commercial_fields();
alter table public.soil_devices drop column if exists subscription_plan,drop column if exists pro_expires_at;

CREATE OR REPLACE FUNCTION public.protect_soil_device_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('soil.trusted_rpc', true) = 'on'
     OR current_user IN ('postgres', 'supabase_admin')
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_soil_owner_admin() THEN
    NEW.api_key := OLD.api_key;
    NEW.claim_pin := OLD.claim_pin;
    NEW.owner_user_id := OLD.owner_user_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_protect_soil_device_ownership
  BEFORE UPDATE ON public.soil_devices
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_soil_device_ownership();

CREATE OR REPLACE FUNCTION public.claim_soil_device(
  p_device_id TEXT,
  p_claim_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid        UUID := (SELECT auth.uid());
  v_device_id  TEXT := TRIM(COALESCE(p_device_id, ''));
  v_pin        TEXT := TRIM(COALESCE(p_claim_pin, ''));
  v_claimed    JSONB;
  v_existing   RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'unauthorized',
      'message', 'Silakan masuk terlebih dahulu untuk mengklaim perangkat.'
    );
  END IF;

  IF v_device_id = '' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_device_id',
      'message', 'ID Perangkat wajib diisi.'
    );
  END IF;

  IF UPPER(v_device_id) = 'SOIL-001' AND NOT public.is_soil_owner_admin() THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'forbidden',
      'message', 'Perangkat master SOIL-001 hanya dikelola oleh Owner Admin.'
    );
  END IF;

  IF v_pin !~ '^[0-9]{6}$' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_pin',
      'message', 'PIN klaim harus berupa 6 digit angka.'
    );
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  UPDATE public.soil_devices
     SET owner_user_id     = v_uid
   WHERE device_id = v_device_id
     AND claim_pin = v_pin
     AND owner_user_id IS NULL
  RETURNING jsonb_build_object(
    'device_id', device_id,
    'name', name,
    'location', location,
    'firmware_version', firmware_version,
    'esp32_status', esp32_status,
    'modem_status', modem_status,
    'last_seen', last_seen
  ) INTO v_claimed;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  IF v_claimed IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'device', v_claimed
    );
  END IF;

  SELECT device_id, claim_pin, owner_user_id
    INTO v_existing
    FROM public.soil_devices
   WHERE device_id = v_device_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'not_found',
      'message', 'ID Perangkat tidak ditemukan di sistem.'
    );
  END IF;

  IF v_existing.owner_user_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'already_claimed',
      'message', 'Perangkat ini sudah diklaim oleh akun lain.'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', FALSE,
    'code', 'invalid_pin',
    'message', 'PIN klaim perangkat tidak cocok.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_soil_device(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_soil_device(TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_soil_devices()
RETURNS TABLE (
  device_id         TEXT,
  name              TEXT,
  location          TEXT,
  firmware_version  TEXT,
  api_key           TEXT,
  claim_pin         TEXT,
  esp32_status      TEXT,
  modem_status      TEXT,
  signal_rssi       INTEGER,
  last_seen         TIMESTAMPTZ,
  owner_user_id     UUID,
  owner_email       TEXT,
  owner_full_name   TEXT,
  owner_phone_wa    TEXT,
  created_at        TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_soil_owner_admin() THEN
    RAISE EXCEPTION 'Forbidden: owner_admin role required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    d.device_id,
    d.name,
    d.location,
    d.firmware_version,
    d.api_key,
    d.claim_pin,
    d.esp32_status,
    d.modem_status,
    d.signal_rssi,
    d.last_seen,
    d.owner_user_id,
    u.email::TEXT AS owner_email,
    p.full_name   AS owner_full_name,
    p.phone_wa    AS owner_phone_wa,
    d.created_at
  FROM public.soil_devices d
  LEFT JOIN public.soil_user_profiles p ON p.user_id = d.owner_user_id
  LEFT JOIN auth.users u ON u.id = d.owner_user_id
  ORDER BY d.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_soil_devices() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_soil_devices() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_soil_device(
  p_device_id TEXT,
  p_name      TEXT,
  p_location  TEXT,
  p_api_key   TEXT,
  p_claim_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id TEXT := TRIM(COALESCE(p_device_id, ''));
  v_name      TEXT := COALESCE(NULLIF(TRIM(p_name), ''), 'Smart Soil Station');
  v_location  TEXT := COALESCE(NULLIF(TRIM(p_location), ''), 'Lahan Pertanian');
  v_api_key   TEXT := TRIM(COALESCE(p_api_key, ''));
  v_claim_pin TEXT := TRIM(COALESCE(p_claim_pin, ''));
  v_row       JSONB;
BEGIN
  IF NOT public.is_soil_owner_admin() THEN
    RAISE EXCEPTION 'Forbidden: owner_admin role required' USING ERRCODE = '42501';
  END IF;

  IF v_device_id !~ '^[A-Za-z0-9_-]{3,32}$' THEN
    RAISE EXCEPTION 'Invalid device_id format (3-32 chars: A-Z, 0-9, -, _)' USING ERRCODE = '22023';
  END IF;

  IF v_claim_pin !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'claim_pin must be exactly 6 numeric digits' USING ERRCODE = '22023';
  END IF;

  IF LENGTH(v_api_key) < 8 THEN
    RAISE EXCEPTION 'api_key must be at least 8 characters' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.soil_devices WHERE device_id = v_device_id) THEN
    RAISE EXCEPTION 'Device ID % already exists', v_device_id USING ERRCODE = '23505';
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  INSERT INTO public.soil_devices (
    device_id,
    name,
    location,
    api_key,
    claim_pin,
    owner_user_id
  )
  VALUES (
    v_device_id,
    v_name,
    v_location,
    v_api_key,
    v_claim_pin,
    NULL
  )
  RETURNING to_jsonb(soil_devices.*) INTO v_row;

  INSERT INTO public.soil_device_configs (
    device_id,
    read_interval_sec,
    send_interval_sec,
    ph_interface_mode,
    dms_interface_mode,
    dms_calibrated
  )
  VALUES (
    v_device_id,
    2,
    2,
    'analog_adc',
    'analog_adc',
    TRUE
  )
  ON CONFLICT (device_id) DO NOTHING;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_soil_device(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_soil_device(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_reset_soil_ownership(
  p_device_id     TEXT,
  p_new_claim_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id TEXT := TRIM(COALESCE(p_device_id, ''));
  v_pin       TEXT := TRIM(COALESCE(p_new_claim_pin, ''));
  v_row       JSONB;
BEGIN
  IF NOT public.is_soil_owner_admin() THEN
    RAISE EXCEPTION 'Forbidden: owner_admin role required' USING ERRCODE = '42501';
  END IF;

  IF v_pin !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION 'New claim_pin must be exactly 6 numeric digits' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  UPDATE public.soil_devices
     SET owner_user_id     = NULL,
         claim_pin         = v_pin
   WHERE device_id = v_device_id
  RETURNING to_jsonb(soil_devices.*) INTO v_row;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'Device % not found', v_device_id USING ERRCODE = 'P0002';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_soil_ownership(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_soil_ownership(TEXT, TEXT) TO authenticated;

commit;
