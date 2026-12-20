-- Windowed history respects the requesting user's telemetry RLS.
create index if not exists soil_history_page on public.soil_telemetry(device_id,is_demo,ts desc,id desc);
create or replace function public.soil_history_summary(p_device text,p_start timestamptz,p_end timestamptz,p_demo boolean)
returns table(ts timestamptz,soil_ph float8,soil_moisture float8,soil_dms_raw float8,soil_temperature float8,battery_voltage float8,solar_voltage float8,solar_power float8,samples bigint)
language sql stable security invoker set search_path=public as $$
 select min(t.ts),avg(t.soil_ph),avg(t.soil_moisture),avg(t.soil_dms_raw),avg(t.soil_temperature),avg(t.battery_voltage),avg(t.solar_voltage),avg(t.solar_power),count(*)
 from public.soil_telemetry t
 where t.device_id=p_device and t.ts between p_start and p_end and t.is_demo=p_demo
 group by floor(extract(epoch from t.ts-p_start)/greatest(1,extract(epoch from p_end-p_start)/480))
 order by min(t.ts)
$$;
revoke all on function public.soil_history_summary(text,timestamptz,timestamptz,boolean) from public,anon;
grant execute on function public.soil_history_summary(text,timestamptz,timestamptz,boolean) to authenticated;
