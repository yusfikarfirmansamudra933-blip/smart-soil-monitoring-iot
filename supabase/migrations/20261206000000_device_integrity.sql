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

alter table public.soil_devices alter column api_key set default (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));
alter table public.soil_device_configs alter column read_interval_sec set default 2, alter column send_interval_sec set default 2, alter column battery_low_alarm set default 10.8;
drop function if exists public.device_api_get_config_public(text);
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
  v_role := 'customer';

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



  RETURN NEW;
END;
$$;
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

drop function if exists public.device_api_commit_telemetry(text,text,jsonb,jsonb,jsonb,boolean);
drop function if exists public.device_api_commit_telemetry(text,text,jsonb,jsonb,jsonb,boolean,boolean);
create table if not exists public.soil_ingest_windows(
  device_id text references public.soil_devices on delete cascade,
  backfill boolean, bucket timestamptz not null, hits integer not null, primary key(device_id,backfill)
);
alter table public.soil_ingest_windows enable row level security;
create unique index if not exists soil_sample_once on public.soil_telemetry(device_id,is_demo,sample_id);
with ranked as (
  select id,row_number() over(partition by device_id,alert_type,is_demo order by ts desc,id desc) n
  from public.soil_alerts where resolved_at is null
) update public.soil_alerts set resolved_at=now() where id in (select id from ranked where n>1);
create unique index if not exists soil_one_open on public.soil_alerts(device_id,alert_type,is_demo) where resolved_at is null;

create or replace function public.soil_issue_command_id() returns trigger language plpgsql as $$
begin
  if new.pending_command is null then new.command_id:=null;
  elsif tg_op='INSERT' or old.pending_command is distinct from new.pending_command or old.command_id is null then
    new.command_id:=gen_random_uuid();
  else new.command_id:=old.command_id;
  end if;
  return new;
end $$;
create or replace trigger soil_assign_command before insert or update on public.soil_device_configs
  for each row execute function public.soil_issue_command_id();
update public.soil_device_configs set pending_command=pending_command where pending_command is not null and command_id is null;
CREATE OR REPLACE FUNCTION public.device_api_commit_telemetry(
  p_device_id             TEXT,
  p_api_key               TEXT,
  p_telemetry             JSONB,
  p_device_update         JSONB,
  p_alerts                JSONB,
  p_skip_device_update BOOLEAN,
  p_command_ack UUID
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


  -- Lock the station before changing incident, quota or acknowledgement state.
  PERFORM 1 FROM public.soil_devices WHERE device_id=v_device_id FOR UPDATE;
  IF (p_telemetry->>'ts')::timestamptz > now()+interval '2 minutes' THEN
    RAISE EXCEPTION 'future timestamp';
  END IF;
  p_skip_device_update := coalesce(p_skip_device_update,false) OR coalesce((p_telemetry->>'is_demo')::boolean,false);
  INSERT INTO public.soil_ingest_windows AS w(device_id,backfill,bucket,hits)
    VALUES(v_device_id,p_skip_device_update,date_trunc('minute',now()),1)
    ON CONFLICT(device_id,backfill) DO UPDATE SET bucket=excluded.bucket,
    hits=CASE WHEN w.bucket=excluded.bucket THEN w.hits+1 ELSE 1 END;
  IF EXISTS(SELECT FROM public.soil_ingest_windows WHERE device_id=v_device_id AND backfill=p_skip_device_update
      AND hits>CASE WHEN p_skip_device_update THEN 360 ELSE 120 END) THEN
    RETURN jsonb_build_object('limited',true);
  END IF;

  INSERT INTO public.soil_telemetry (
    sample_id,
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
    nullif(p_telemetry->>'sample_id',''),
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
  ON CONFLICT (device_id,is_demo,sample_id) DO NOTHING
  RETURNING to_jsonb(soil_telemetry.*) INTO v_inserted_telemetry;

  IF p_skip_device_update OR v_inserted_telemetry IS NULL THEN
    RETURN jsonb_build_object('data',v_inserted_telemetry,'duplicate',v_inserted_telemetry IS NULL);
  END IF;
  UPDATE public.soil_alerts a SET resolved_at=now()
  WHERE a.device_id=v_device_id AND NOT a.is_demo AND a.resolved_at IS NULL
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(coalesce(p_alerts,'[]'::jsonb)) x WHERE x->>'alert_type'=a.alert_type);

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
        v_device_id,
        COALESCE(NULLIF(v_alert->>'ts', '')::TIMESTAMPTZ, NOW()),
        COALESCE(NULLIF(v_alert->>'alert_type', ''), 'sensor_disconnected'),
        COALESCE(NULLIF(v_alert->>'severity', ''), 'warning'),
        COALESCE(NULLIF(v_alert->>'title', ''), 'Peringatan Sistem'),
        COALESCE(NULLIF(v_alert->>'message', ''), ''),
        NULLIF(v_alert->>'metric_value', ''),
        NULLIF(v_alert->>'threshold_value', ''),
        COALESCE((v_alert->>'acknowledged')::BOOLEAN, FALSE),
        false
      ) ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  IF p_command_ack IS NOT NULL THEN
    UPDATE public.soil_device_configs SET pending_command=NULL,command_id=NULL,updated_at=now()
      WHERE device_id=v_device_id AND command_id=p_command_ack;
  END IF;

  PERFORM set_config('soil.trusted_rpc', 'off', true);

  RETURN jsonb_build_object('data', v_inserted_telemetry,
    'command', (SELECT jsonb_build_object('id',command_id,'value',pending_command)
      FROM public.soil_device_configs WHERE device_id=v_device_id AND command_id IS NOT NULL));
END;
$$;
revoke all on function public.device_api_commit_telemetry(text,text,jsonb,jsonb,jsonb,boolean,uuid) from public;
grant execute on function public.device_api_commit_telemetry(text,text,jsonb,jsonb,jsonb,boolean,uuid) to anon, authenticated;

alter policy soil_telemetry_select on public.soil_telemetry to authenticated using (
 public.is_soil_owner_admin() or exists(select from public.soil_devices d where d.device_id=soil_telemetry.device_id
 and d.owner_user_id=(select auth.uid()) and (ts>=now()-interval '24 hours' or (d.subscription_plan='pro' and d.pro_expires_at>now()))));
revoke update on public.soil_alerts from public,anon,authenticated;
grant update(acknowledged) on public.soil_alerts to authenticated;

do $$
declare t text;
begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
   foreach t in array array['soil_telemetry','soil_devices','soil_alerts'] loop
     if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
       execute format('alter publication supabase_realtime add table public.%I',t);
     end if;
   end loop;
 end if;
end $$;

create or replace function public.soil_check_offline() returns void language sql security definer set search_path=public as $$
 insert into public.soil_alerts(device_id,alert_type,severity,title,message)
 select d.device_id,'esp32_offline','critical','ESP32 offline','Tidak ada telemetri baru dari perangkat.'
 from public.soil_devices d left join public.soil_device_configs c using(device_id)
 where d.last_seen < now()-make_interval(secs=>greatest(30,coalesce(c.send_interval_sec,2)*3))
 on conflict do nothing;
$$;
revoke all on function public.soil_check_offline() from public,anon,authenticated;
grant execute on function public.soil_check_offline() to service_role;
do $$ begin
 if exists(select from pg_extension where extname='pg_cron') then
   perform cron.schedule('soil-offline','* * * * *','select public.soil_check_offline()');
 end if;
end $$;
