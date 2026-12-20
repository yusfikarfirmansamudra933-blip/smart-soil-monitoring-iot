-- Earlier production databases recorded successful signups on the profile.
-- Only the outbox should enqueue new events.
drop trigger if exists trg_notify_admin_wa_on_signup on public.soil_user_profiles;
create or replace function public.admin_list_registered_users()
returns table(user_id uuid,email text,full_name text,phone_wa text,role text,signup_wa_notified boolean,claimed_devices_count bigint,created_at timestamptz)
language sql security definer set search_path=public as $$
 select p.user_id,u.email::text,p.full_name,p.phone_wa,p.role,
 coalesce((to_jsonb(p)->>'signup_wa_notified')::boolean,false) or o.sent_at is not null,
 (select count(*) from public.soil_devices d where d.owner_user_id=p.user_id),p.created_at
 from public.soil_user_profiles p join auth.users u on p.user_id=u.id
 left join public.soil_wa_outbox o on o.event_id='signup:'||p.user_id
 where public.is_soil_owner_admin() order by p.created_at desc
$$;
revoke all on function public.admin_list_registered_users() from public,anon;
grant execute on function public.admin_list_registered_users() to authenticated;
