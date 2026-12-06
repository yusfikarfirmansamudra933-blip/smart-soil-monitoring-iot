-- =============================================================================
-- Smart Soil Monitoring IoT — Column-level SELECT Restriction on soil_devices
-- Migration: 20261205233000_revoke_soil_devices_secret_columns
-- Prevents authenticated customers (or anon) from selecting api_key / claim_pin
-- directly via PostgREST while keeping admin_list_soil_devices() functional.
-- =============================================================================

REVOKE SELECT ON public.soil_devices FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  device_id,
  name,
  location,
  firmware_version,
  esp32_status,
  modem_status,
  signal_rssi,
  modem_quota_mb,
  modem_credit_rp,
  buzzer_active,
  sensor_ph_status,
  sensor_dms_status,
  sensor_temp_status,
  uptime_seconds,
  last_seen,
  created_at,
  owner_user_id,
  subscription_plan,
  pro_expires_at
) ON public.soil_devices TO authenticated;
