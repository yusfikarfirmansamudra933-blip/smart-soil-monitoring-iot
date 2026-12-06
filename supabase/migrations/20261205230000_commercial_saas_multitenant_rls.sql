-- =============================================================================
-- Smart Soil Monitoring IoT — Commercial SaaS Multi-Tenant Auth & Strict RLS
-- Migration: 20261205230000_commercial_saas_multitenant_rls
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. USER PROFILES TABLE
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.soil_user_profiles (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT        NOT NULL DEFAULT '',
  phone_wa   TEXT        NOT NULL DEFAULT '',
  role       TEXT        NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.soil_user_profiles ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 2. ALTER soil_devices FOR MULTI-TENANCY & SUBSCRIPTIONS
-- -----------------------------------------------------------------------------

ALTER TABLE public.soil_devices
  ADD COLUMN IF NOT EXISTS claim_pin         TEXT,
  ADD COLUMN IF NOT EXISTS owner_user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subscription_plan TEXT NOT NULL DEFAULT 'basic',
  ADD COLUMN IF NOT EXISTS pro_expires_at    TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'soil_devices_claim_pin_check'
      AND conrelid = 'public.soil_devices'::regclass
  ) THEN
    ALTER TABLE public.soil_devices
      ADD CONSTRAINT soil_devices_claim_pin_check
      CHECK (claim_pin IS NULL OR claim_pin ~ '^[0-9]{6}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'soil_devices_subscription_plan_check'
      AND conrelid = 'public.soil_devices'::regclass
  ) THEN
    ALTER TABLE public.soil_devices
      ADD CONSTRAINT soil_devices_subscription_plan_check
      CHECK (subscription_plan IN ('basic', 'pro'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_soil_devices_owner_user_id
  ON public.soil_devices (owner_user_id);

-- -----------------------------------------------------------------------------
-- 3. OWNER ADMIN HELPER (MUST PRECEDE POLICIES & TRIGGERS)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_soil_owner_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.soil_user_profiles
    WHERE user_id = (SELECT auth.uid())
      AND role = 'owner_admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_soil_owner_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_soil_owner_admin() TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. PRIVILEGE-ESCALATION PROTECTION TRIGGERS & AUTH USER SYNC
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.protect_soil_user_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin')
     OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF (SELECT auth.uid()) IS NOT NULL AND NOT public.is_soil_owner_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'customer';
    ELSE
      NEW.role := COALESCE(OLD.role, 'customer');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_protect_soil_user_profile_role
  BEFORE INSERT OR UPDATE ON public.soil_user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_soil_user_profile_role();

CREATE OR REPLACE FUNCTION public.protect_soil_device_api_key()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_soil_device_commercial_fields()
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
    NEW.subscription_plan := OLD.subscription_plan;
    NEW.pro_expires_at := OLD.pro_expires_at;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_protect_soil_device_commercial_fields
  BEFORE UPDATE ON public.soil_devices
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_soil_device_commercial_fields();

CREATE OR REPLACE FUNCTION public.handle_new_soil_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_full_name TEXT;
  v_phone_wa TEXT;
BEGIN
  v_role := CASE
    WHEN LOWER(COALESCE(NEW.email, '')) = 'yusfikarfirmansamudra933@gmail.com'
      THEN 'owner_admin'
    ELSE 'customer'
  END;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    ''
  );

  v_phone_wa := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone_wa'), ''),
    ''
  );

  INSERT INTO public.soil_user_profiles (user_id, full_name, phone_wa, role)
  VALUES (NEW.id, v_full_name, v_phone_wa, v_role)
  ON CONFLICT (user_id) DO UPDATE
    SET full_name = CASE
          WHEN public.soil_user_profiles.full_name = '' THEN EXCLUDED.full_name
          ELSE public.soil_user_profiles.full_name
        END,
        phone_wa = CASE
          WHEN public.soil_user_profiles.phone_wa = '' THEN EXCLUDED.phone_wa
          ELSE public.soil_user_profiles.phone_wa
        END,
        role = CASE
          WHEN EXCLUDED.role = 'owner_admin' THEN 'owner_admin'
          ELSE public.soil_user_profiles.role
        END;

  IF v_role = 'owner_admin' THEN
    PERFORM set_config('soil.trusted_rpc', 'on', true);
    UPDATE public.soil_devices
       SET owner_user_id = NEW.id
     WHERE device_id = 'SOIL-001'
       AND owner_user_id IS NULL;
    PERFORM set_config('soil.trusted_rpc', 'off', true);
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created_soil
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_soil_user();

REVOKE ALL ON FUNCTION public.handle_new_soil_user() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. INITIAL OWNER_ADMIN & SOIL-001 BACKFILL
-- -----------------------------------------------------------------------------

INSERT INTO public.soil_user_profiles (user_id, full_name, phone_wa, role)
SELECT
  u.id,
  COALESCE(
    NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
    'Owner Admin'
  ),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'phone_wa'), ''), ''),
  'owner_admin'
FROM auth.users u
WHERE LOWER(u.email) = 'yusfikarfirmansamudra933@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET role = 'owner_admin',
      full_name = CASE
        WHEN public.soil_user_profiles.full_name = '' THEN EXCLUDED.full_name
        ELSE public.soil_user_profiles.full_name
      END;

DO $$
DECLARE
  v_owner_id UUID;
BEGIN
  SELECT id
    INTO v_owner_id
    FROM auth.users
   WHERE LOWER(email) = 'yusfikarfirmansamudra933@gmail.com'
   LIMIT 1;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  INSERT INTO public.soil_devices (
    device_id,
    name,
    location,
    firmware_version,
    api_key,
    claim_pin,
    owner_user_id,
    subscription_plan,
    pro_expires_at
  )
  VALUES (
    'SOIL-001',
    'Smart Soil Station #1',
    'Lahan Pertanian Blok A',
    'v3.3.0-esp32s3-realtime',
    'sk_soil_001_esp32_4g_key_2026',
    '001001',
    v_owner_id,
    'pro',
    NOW() + INTERVAL '3650 days'
  )
  ON CONFLICT (device_id) DO UPDATE
    SET claim_pin         = COALESCE(public.soil_devices.claim_pin, '001001'),
        subscription_plan = 'pro',
        pro_expires_at    = COALESCE(public.soil_devices.pro_expires_at, NOW() + INTERVAL '3650 days'),
        owner_user_id     = COALESCE(public.soil_devices.owner_user_id, v_owner_id);

  INSERT INTO public.soil_device_configs (
    device_id,
    read_interval_sec,
    send_interval_sec,
    ph_interface_mode,
    dms_interface_mode,
    dms_calibrated
  )
  VALUES (
    'SOIL-001',
    2,
    2,
    'analog_adc',
    'analog_adc',
    TRUE
  )
  ON CONFLICT (device_id) DO NOTHING;

  PERFORM set_config('soil.trusted_rpc', 'off', true);
END $$;

-- -----------------------------------------------------------------------------
-- 6. SECURITY-DEFINER COMMERCIAL SAAS & HARDWARE RPCs
-- -----------------------------------------------------------------------------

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
     SET owner_user_id     = v_uid,
         subscription_plan = 'pro',
         pro_expires_at    = NOW() + INTERVAL '90 days'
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
    'last_seen', last_seen,
    'subscription_plan', subscription_plan,
    'pro_expires_at', pro_expires_at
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
  subscription_plan TEXT,
  pro_expires_at    TIMESTAMPTZ,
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
    d.subscription_plan,
    d.pro_expires_at,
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
    owner_user_id,
    subscription_plan,
    pro_expires_at
  )
  VALUES (
    v_device_id,
    v_name,
    v_location,
    v_api_key,
    v_claim_pin,
    NULL,
    'basic',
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

CREATE OR REPLACE FUNCTION public.admin_extend_soil_subscription(
  p_device_id TEXT,
  p_days      INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id TEXT := TRIM(COALESCE(p_device_id, ''));
  v_row       JSONB;
BEGIN
  IF NOT public.is_soil_owner_admin() THEN
    RAISE EXCEPTION 'Forbidden: owner_admin role required' USING ERRCODE = '42501';
  END IF;

  IF p_days IS NULL OR p_days <= 0 OR p_days > 3650 THEN
    RAISE EXCEPTION 'Invalid p_days (must be 1..3650)' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  UPDATE public.soil_devices
     SET subscription_plan = 'pro',
         pro_expires_at    = GREATEST(COALESCE(pro_expires_at, NOW()), NOW()) + make_interval(days => p_days)
   WHERE device_id = v_device_id
  RETURNING to_jsonb(soil_devices.*) INTO v_row;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'Device % not found', v_device_id USING ERRCODE = 'P0002';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_extend_soil_subscription(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_soil_subscription(TEXT, INTEGER) TO authenticated;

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
         subscription_plan = 'basic',
         pro_expires_at    = NULL,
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

CREATE OR REPLACE FUNCTION public.device_api_get_config_public(
  p_device_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id TEXT := TRIM(COALESCE(p_device_id, ''));
  v_config    JSONB;
  v_device    JSONB;
BEGIN
  SELECT to_jsonb(c.*)
    INTO v_config
    FROM public.soil_device_configs c
   WHERE c.device_id = v_device_id;

  SELECT jsonb_build_object(
    'device_id', d.device_id,
    'name', d.name,
    'location', d.location,
    'firmware_version', d.firmware_version
  )
    INTO v_device
    FROM public.soil_devices d
   WHERE d.device_id = v_device_id;

  RETURN jsonb_build_object(
    'config', v_config,
    'device', v_device
  );
END;
$$;

REVOKE ALL ON FUNCTION public.device_api_get_config_public(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.device_api_get_config_public(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.device_api_get_telemetry_context(
  p_device_id TEXT,
  p_api_key   TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id  TEXT := TRIM(COALESCE(p_device_id, ''));
  v_api_key    TEXT := TRIM(COALESCE(p_api_key, ''));
  v_stored_key TEXT;
  v_authorized BOOLEAN := FALSE;
  v_config     JSONB := NULL;
BEGIN
  SELECT d.api_key
    INTO v_stored_key
    FROM public.soil_devices d
   WHERE d.device_id = v_device_id;

  IF NOT FOUND
     AND v_device_id = 'SOIL-001'
     AND v_api_key = 'sk_soil_001_esp32_4g_key_2026' THEN
    PERFORM set_config('soil.trusted_rpc', 'on', true);

    INSERT INTO public.soil_devices (
      device_id,
      name,
      api_key,
      claim_pin,
      subscription_plan,
      pro_expires_at
    )
    VALUES (
      'SOIL-001',
      'Smart Soil Station #1',
      'sk_soil_001_esp32_4g_key_2026',
      '001001',
      'pro',
      NOW() + INTERVAL '3650 days'
    )
    ON CONFLICT (device_id) DO NOTHING;

    INSERT INTO public.soil_device_configs (device_id)
    VALUES ('SOIL-001')
    ON CONFLICT (device_id) DO NOTHING;

    PERFORM set_config('soil.trusted_rpc', 'off', true);

    SELECT d.api_key
      INTO v_stored_key
      FROM public.soil_devices d
     WHERE d.device_id = v_device_id;
  END IF;

  v_authorized := (v_stored_key IS NOT NULL AND v_api_key <> '' AND v_stored_key = v_api_key);

  IF v_authorized THEN
    SELECT to_jsonb(c.*)
      INTO v_config
      FROM public.soil_device_configs c
     WHERE c.device_id = v_device_id;
  END IF;

  RETURN jsonb_build_object(
    'authorized', v_authorized,
    'config', v_config
  );
END;
$$;

REVOKE ALL ON FUNCTION public.device_api_get_telemetry_context(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.device_api_get_telemetry_context(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.device_api_commit_telemetry(
  p_device_id             TEXT,
  p_api_key               TEXT,
  p_telemetry             JSONB,
  p_device_update         JSONB,
  p_alerts                JSONB,
  p_clear_pending_command BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id          TEXT := TRIM(COALESCE(p_device_id, ''));
  v_api_key            TEXT := TRIM(COALESCE(p_api_key, ''));
  v_stored_key         TEXT;
  v_inserted_telemetry JSONB;
  v_alert              JSONB;
  v_fw_version         TEXT;
BEGIN
  SELECT d.api_key
    INTO v_stored_key
    FROM public.soil_devices d
   WHERE d.device_id = v_device_id;

  IF v_stored_key IS NULL OR v_api_key = '' OR v_stored_key <> v_api_key THEN
    RAISE EXCEPTION 'Unauthorized device API key' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'on', true);

  INSERT INTO public.soil_telemetry (
    device_id,
    ts,
    soil_ph,
    soil_ph_raw,
    soil_moisture,
    soil_dms_raw,
    soil_temperature,
    hardware_temperature,
    battery_voltage,
    battery_current,
    battery_power,
    battery_energy_wh,
    battery_remaining_hours,
    solar_voltage,
    solar_current,
    solar_power,
    solar_energy_wh,
    power_save_mode,
    charging_status,
    modem_quota_mb,
    modem_credit_rp,
    buzzer_active,
    edge_moisture_slope_per_hr,
    edge_hours_to_dryout,
    edge_anomaly_status,
    edge_noise_rms_adc,
    psram_used_kb,
    psram_buffer_samples,
    sensor_status,
    is_demo
  )
  VALUES (
    v_device_id,
    COALESCE(NULLIF(p_telemetry->>'ts', '')::TIMESTAMPTZ, NOW()),
    (p_telemetry->>'soil_ph')::REAL,
    (p_telemetry->>'soil_ph_raw')::REAL,
    (p_telemetry->>'soil_moisture')::REAL,
    (p_telemetry->>'soil_dms_raw')::REAL,
    (p_telemetry->>'soil_temperature')::REAL,
    (p_telemetry->>'hardware_temperature')::DOUBLE PRECISION,
    (p_telemetry->>'battery_voltage')::REAL,
    (p_telemetry->>'battery_current')::REAL,
    (p_telemetry->>'battery_power')::REAL,
    (p_telemetry->>'battery_energy_wh')::DOUBLE PRECISION,
    (p_telemetry->>'battery_remaining_hours')::DOUBLE PRECISION,
    (p_telemetry->>'solar_voltage')::REAL,
    (p_telemetry->>'solar_current')::REAL,
    (p_telemetry->>'solar_power')::REAL,
    (p_telemetry->>'solar_energy_wh')::DOUBLE PRECISION,
    COALESCE((p_telemetry->>'power_save_mode')::BOOLEAN, FALSE),
    NULLIF(p_telemetry->>'charging_status', ''),
    (p_telemetry->>'modem_quota_mb')::NUMERIC,
    (p_telemetry->>'modem_credit_rp')::NUMERIC,
    COALESCE((p_telemetry->>'buzzer_active')::BOOLEAN, FALSE),
    (p_telemetry->>'edge_moisture_slope_per_hr')::REAL,
    (p_telemetry->>'edge_hours_to_dryout')::REAL,
    NULLIF(p_telemetry->>'edge_anomaly_status', ''),
    (p_telemetry->>'edge_noise_rms_adc')::REAL,
    (p_telemetry->>'psram_used_kb')::INTEGER,
    (p_telemetry->>'psram_buffer_samples')::INTEGER,
    COALESCE(
      p_telemetry->'sensor_status',
      '{"ph":"not_connected","dms":"not_connected","temperature":"not_connected"}'::JSONB
    ),
    COALESCE((p_telemetry->>'is_demo')::BOOLEAN, FALSE)
  )
  RETURNING to_jsonb(soil_telemetry.*) INTO v_inserted_telemetry;

  v_fw_version := NULLIF(TRIM(COALESCE(p_device_update->>'firmware_version', '')), '');

  UPDATE public.soil_devices
     SET esp32_status       = COALESCE(NULLIF(p_device_update->>'esp32_status', ''), 'online'),
         modem_status       = COALESCE(NULLIF(p_device_update->>'modem_status', ''), 'connected'),
         signal_rssi        = (p_device_update->>'signal_rssi')::INTEGER,
         modem_quota_mb     = (p_device_update->>'modem_quota_mb')::NUMERIC,
         modem_credit_rp    = (p_device_update->>'modem_credit_rp')::NUMERIC,
         buzzer_active      = COALESCE((p_device_update->>'buzzer_active')::BOOLEAN, FALSE),
         sensor_ph_status   = COALESCE(NULLIF(p_device_update->>'sensor_ph_status', ''), sensor_ph_status),
         sensor_dms_status  = COALESCE(NULLIF(p_device_update->>'sensor_dms_status', ''), sensor_dms_status),
         sensor_temp_status = COALESCE(NULLIF(p_device_update->>'sensor_temp_status', ''), sensor_temp_status),
         uptime_seconds     = COALESCE((p_device_update->>'uptime_seconds')::BIGINT, uptime_seconds),
         last_seen          = COALESCE(NULLIF(p_device_update->>'last_seen', '')::TIMESTAMPTZ, NOW()),
         firmware_version   = COALESCE(v_fw_version, firmware_version)
   WHERE device_id = v_device_id;

  IF p_alerts IS NOT NULL
     AND jsonb_typeof(p_alerts) = 'array'
     AND jsonb_array_length(p_alerts) > 0 THEN
    FOR v_alert IN SELECT value FROM jsonb_array_elements(p_alerts)
    LOOP
      INSERT INTO public.soil_alerts (
        device_id,
        ts,
        alert_type,
        severity,
        title,
        message,
        metric_value,
        threshold_value,
        acknowledged,
        is_demo
      )
      VALUES (
        COALESCE(NULLIF(v_alert->>'device_id', ''), v_device_id),
        COALESCE(NULLIF(v_alert->>'ts', '')::TIMESTAMPTZ, NOW()),
        COALESCE(NULLIF(v_alert->>'alert_type', ''), 'sensor_disconnected'),
        COALESCE(NULLIF(v_alert->>'severity', ''), 'warning'),
        COALESCE(NULLIF(v_alert->>'title', ''), 'Peringatan Sistem'),
        COALESCE(NULLIF(v_alert->>'message', ''), ''),
        NULLIF(v_alert->>'metric_value', ''),
        NULLIF(v_alert->>'threshold_value', ''),
        COALESCE((v_alert->>'acknowledged')::BOOLEAN, FALSE),
        COALESCE((v_alert->>'is_demo')::BOOLEAN, FALSE)
      );
    END LOOP;
  END IF;

  IF COALESCE(p_clear_pending_command, FALSE) THEN
    UPDATE public.soil_device_configs
       SET pending_command = NULL
     WHERE device_id = v_device_id;
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  RETURN jsonb_build_object('data', v_inserted_telemetry);
END;
$$;

REVOKE ALL ON FUNCTION public.device_api_commit_telemetry(TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.device_api_commit_telemetry(TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. STRICT MULTI-TENANT RLS POLICIES (TO authenticated ONLY)
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  -- soil_devices: convert legacy permissive policies in-place to strict TO authenticated
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'Allow read soil_devices') THEN
    ALTER POLICY "Allow read soil_devices" ON public.soil_devices RENAME TO "soil_devices_select";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'soil_devices_select') THEN
    ALTER POLICY "soil_devices_select" ON public.soil_devices TO authenticated
      USING (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin());
  ELSE
    CREATE POLICY "soil_devices_select" ON public.soil_devices FOR SELECT TO authenticated
      USING (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'Allow update soil_devices') THEN
    ALTER POLICY "Allow update soil_devices" ON public.soil_devices RENAME TO "soil_devices_update";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'soil_devices_update') THEN
    ALTER POLICY "soil_devices_update" ON public.soil_devices TO authenticated
      USING (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())
      WITH CHECK (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin());
  ELSE
    CREATE POLICY "soil_devices_update" ON public.soil_devices FOR UPDATE TO authenticated
      USING (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())
      WITH CHECK (owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'Allow insert soil_devices') THEN
    ALTER POLICY "Allow insert soil_devices" ON public.soil_devices RENAME TO "soil_devices_insert_admin";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'soil_devices_insert_admin') THEN
    ALTER POLICY "soil_devices_insert_admin" ON public.soil_devices TO authenticated
      WITH CHECK (public.is_soil_owner_admin());
  ELSE
    CREATE POLICY "soil_devices_insert_admin" ON public.soil_devices FOR INSERT TO authenticated
      WITH CHECK (public.is_soil_owner_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_devices' AND policyname = 'soil_devices_delete_admin') THEN
    CREATE POLICY "soil_devices_delete_admin" ON public.soil_devices FOR DELETE TO authenticated
      USING (public.is_soil_owner_admin());
  END IF;

  -- soil_device_configs
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'Allow read soil_device_configs') THEN
    ALTER POLICY "Allow read soil_device_configs" ON public.soil_device_configs RENAME TO "soil_device_configs_select";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'soil_device_configs_select') THEN
    ALTER POLICY "soil_device_configs_select" ON public.soil_device_configs TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_device_configs_select" ON public.soil_device_configs FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'Allow insert soil_device_configs') THEN
    ALTER POLICY "Allow insert soil_device_configs" ON public.soil_device_configs RENAME TO "soil_device_configs_insert";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'soil_device_configs_insert') THEN
    ALTER POLICY "soil_device_configs_insert" ON public.soil_device_configs TO authenticated
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_device_configs_insert" ON public.soil_device_configs FOR INSERT TO authenticated
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'Allow update soil_device_configs') THEN
    ALTER POLICY "Allow update soil_device_configs" ON public.soil_device_configs RENAME TO "soil_device_configs_update";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_device_configs' AND policyname = 'soil_device_configs_update') THEN
    ALTER POLICY "soil_device_configs_update" ON public.soil_device_configs TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())))
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_device_configs_update" ON public.soil_device_configs FOR UPDATE TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())))
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_device_configs.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  -- soil_telemetry
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'Allow read soil_telemetry') THEN
    ALTER POLICY "Allow read soil_telemetry" ON public.soil_telemetry RENAME TO "soil_telemetry_select";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'soil_telemetry_select') THEN
    ALTER POLICY "soil_telemetry_select" ON public.soil_telemetry TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_telemetry.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_telemetry_select" ON public.soil_telemetry FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_telemetry.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'Allow insert soil_telemetry') THEN
    ALTER POLICY "Allow insert soil_telemetry" ON public.soil_telemetry RENAME TO "soil_telemetry_insert_denied";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'soil_telemetry_insert_denied') THEN
    ALTER POLICY "soil_telemetry_insert_denied" ON public.soil_telemetry TO authenticated
      WITH CHECK (FALSE);
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'Allow update soil_telemetry') THEN
    ALTER POLICY "Allow update soil_telemetry" ON public.soil_telemetry RENAME TO "soil_telemetry_update_denied";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_telemetry' AND policyname = 'soil_telemetry_update_denied') THEN
    ALTER POLICY "soil_telemetry_update_denied" ON public.soil_telemetry TO authenticated
      USING (FALSE)
      WITH CHECK (FALSE);
  END IF;

  -- soil_alerts
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'Allow read soil_alerts') THEN
    ALTER POLICY "Allow read soil_alerts" ON public.soil_alerts RENAME TO "soil_alerts_select";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'soil_alerts_select') THEN
    ALTER POLICY "soil_alerts_select" ON public.soil_alerts TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_alerts_select" ON public.soil_alerts FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'Allow update soil_alerts') THEN
    ALTER POLICY "Allow update soil_alerts" ON public.soil_alerts RENAME TO "soil_alerts_update";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'soil_alerts_update') THEN
    ALTER POLICY "soil_alerts_update" ON public.soil_alerts TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())))
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  ELSE
    CREATE POLICY "soil_alerts_update" ON public.soil_alerts FOR UPDATE TO authenticated
      USING (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())))
      WITH CHECK (EXISTS (SELECT 1 FROM public.soil_devices d WHERE d.device_id = soil_alerts.device_id AND (d.owner_user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin())));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'Allow insert soil_alerts') THEN
    ALTER POLICY "Allow insert soil_alerts" ON public.soil_alerts RENAME TO "soil_alerts_insert_denied";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_alerts' AND policyname = 'soil_alerts_insert_denied') THEN
    ALTER POLICY "soil_alerts_insert_denied" ON public.soil_alerts TO authenticated
      WITH CHECK (FALSE);
  END IF;

  -- soil_user_profiles
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_user_profiles' AND policyname = 'soil_user_profiles_select') THEN
    CREATE POLICY "soil_user_profiles_select" ON public.soil_user_profiles FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()) OR public.is_soil_owner_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_user_profiles' AND policyname = 'soil_user_profiles_insert') THEN
    CREATE POLICY "soil_user_profiles_insert" ON public.soil_user_profiles FOR INSERT TO authenticated
      WITH CHECK (user_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'soil_user_profiles' AND policyname = 'soil_user_profiles_update') THEN
    CREATE POLICY "soil_user_profiles_update" ON public.soil_user_profiles FOR UPDATE TO authenticated
      USING (user_id = (SELECT auth.uid()))
      WITH CHECK (user_id = (SELECT auth.uid()));
  END IF;
END $$;
