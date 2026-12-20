create table if not exists public.soil_admin_settings (
 id int primary key check(id=1),wa_enabled boolean not null default false,
 wa_provider text not null check(wa_provider in ('fonnte','callmebot')),
 wa_target_phone text not null,wa_api_key text not null,updated_at timestamptz default now()
);
alter table public.soil_admin_settings enable row level security;
revoke all on public.soil_admin_settings from public,anon,authenticated;
grant select,insert,update on public.soil_admin_settings to authenticated;
grant select on public.soil_admin_settings to service_role;
drop policy if exists soil_wa_owner on public.soil_admin_settings;
create policy soil_wa_owner on public.soil_admin_settings to authenticated using(public.is_soil_owner_admin()) with check(public.is_soil_owner_admin());

create table if not exists public.soil_wa_outbox(
 event_id text primary key, payload jsonb not null, attempts int not null default 0,
 retry_at timestamptz not null default now(), sent_at timestamptz, last_error text
);
alter table public.soil_wa_outbox enable row level security;
revoke all on public.soil_wa_outbox from public,anon,authenticated;
grant select,update on public.soil_wa_outbox to service_role;
create or replace function public.soil_enqueue_wa() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if not exists(select from public.soil_admin_settings where id=1 and wa_enabled and wa_api_key<>'') then return new; end if;
 if tg_table_name='soil_alerts' then
   if not new.is_demo then
     insert into public.soil_wa_outbox(event_id,payload)
     values('alert:'||new.id,jsonb_build_object('message',new.device_id||' · '||new.title||' — '||new.message)) on conflict do nothing;
   end if;
 elsif new.role='customer' then
   insert into public.soil_wa_outbox(event_id,payload)
   select 'signup:'||new.user_id,jsonb_build_object('fullName',new.full_name,'phoneWa',new.phone_wa,'email',coalesce(u.email,''))
   from auth.users u where u.id=new.user_id on conflict do nothing;
 end if;
 return new;
end $$;
create or replace trigger soil_alert_wa after insert on public.soil_alerts for each row execute function public.soil_enqueue_wa();
create or replace trigger soil_signup_wa after insert on public.soil_user_profiles for each row execute function public.soil_enqueue_wa();

create or replace function public.soil_take_wa() returns setof public.soil_wa_outbox language sql security definer set search_path=public as $$
 update public.soil_wa_outbox o set attempts=attempts+1,retry_at=now()+make_interval(mins=>2*(attempts+1))
 where event_id in(select event_id from public.soil_wa_outbox where sent_at is null and retry_at<=now() and attempts<5 order by retry_at limit 3 for update skip locked)
 returning o.*
$$;
revoke all on function public.soil_take_wa() from public,anon,authenticated;
grant execute on function public.soil_take_wa() to service_role;
create or replace function public.admin_list_registered_users()
returns table(user_id uuid,email text,full_name text,phone_wa text,role text,signup_wa_notified boolean,claimed_devices_count bigint,created_at timestamptz)
language sql security definer set search_path=public as $$
 select p.user_id,u.email::text,p.full_name,p.phone_wa,p.role,o.sent_at is not null,
 (select count(*) from public.soil_devices d where d.owner_user_id=p.user_id),p.created_at
 from public.soil_user_profiles p join auth.users u on p.user_id=u.id
 left join public.soil_wa_outbox o on o.event_id='signup:'||p.user_id
 where public.is_soil_owner_admin() order by p.created_at desc
$$;
revoke all on function public.admin_list_registered_users() from public,anon;
grant execute on function public.admin_list_registered_users() to authenticated;
