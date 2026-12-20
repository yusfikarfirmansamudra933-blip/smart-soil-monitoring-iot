-- Only deliberately published content belongs in this table.
create table if not exists public.soil_program (
 id int primary key check(id=1),
 intro text not null default '' check(length(intro)<=600),
 team text not null default '' check(length(team)<=1200),
 impact text not null default '' check(length(impact)<=800),
 photos jsonb not null default '[]' check(jsonb_typeof(photos)='array' and jsonb_array_length(photos)<=6 and octet_length(photos::text)<1500000),
 version uuid not null default gen_random_uuid()
);
alter table public.soil_program enable row level security;
revoke all on public.soil_program from public,anon,authenticated;
grant select on public.soil_program to anon,authenticated;
grant update on public.soil_program to authenticated;
insert into public.soil_program(id) values(1) on conflict do nothing;
drop policy if exists program_read on public.soil_program;
create policy program_read on public.soil_program for select to anon,authenticated using(true);
drop policy if exists program_edit on public.soil_program;
create policy program_edit on public.soil_program for update to authenticated using(public.is_soil_owner_admin()) with check(public.is_soil_owner_admin());
