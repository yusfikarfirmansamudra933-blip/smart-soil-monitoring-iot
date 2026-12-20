-- Existing stations retain their original 3S thresholds and history.
-- Only newly provisioned stations default to the 1S6P board.
alter table public.soil_device_configs
  add column if not exists battery_profile text not null default '3S'
    check (battery_profile in ('3S', '1S6P'));
alter table public.soil_device_configs
  alter column battery_profile set default '1S6P',
  alter column battery_low_alarm set default 3.6;
