alter table public.soil_devices
  add column if not exists modem_quota_mb numeric,
  add column if not exists modem_credit_rp numeric,
  add column if not exists buzzer_active boolean default false;

alter table public.soil_telemetry
  add column if not exists hardware_temperature float8,
  add column if not exists battery_energy_wh float8,
  add column if not exists battery_remaining_hours float8,
  add column if not exists solar_energy_wh float8,
  add column if not exists power_save_mode boolean default false,
  add column if not exists modem_quota_mb numeric,
  add column if not exists modem_credit_rp numeric,
  add column if not exists buzzer_active boolean default false,
  add column if not exists edge_moisture_slope_per_hr real,
  add column if not exists edge_hours_to_dryout real,
  add column if not exists edge_anomaly_status text,
  add column if not exists edge_noise_rms_adc real,
  add column if not exists psram_used_kb integer,
  add column if not exists psram_buffer_samples integer,
  add column if not exists sample_id text;

alter table public.soil_alerts
  add column if not exists resolved_at timestamptz;

alter table public.soil_device_configs
  add column if not exists pending_command text,
  add column if not exists command_id uuid,
  add column if not exists force_power_save boolean default false,
  add column if not exists active_crop text default 'Umum',
  add column if not exists planting_date date,
  add column if not exists weather_lat float8,
  add column if not exists weather_lon float8,
  add column if not exists weather_location_name text,
  add column if not exists modem_quota_min_mb numeric default 500,
  add column if not exists modem_credit_min_rp numeric default 10000,
  add column if not exists buzzer_enabled boolean default true;
