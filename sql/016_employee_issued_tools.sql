-- v0.57: Tools issued by StandEL AB. Run in Supabase SQL Editor before deployment.
begin;
create table if not exists public.employee_issued_tools (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null,
 user_id uuid not null,
 tool_name text not null check(length(btrim(tool_name)) between 1 and 160),
 serial_number text not null check(length(btrim(serial_number)) between 1 and 160),
 created_at timestamptz not null default now(),
 foreign key (org_id,user_id) references public.org_members(org_id,user_id) on delete cascade
);
create unique index if not exists employee_issued_tools_serial_uq
 on public.employee_issued_tools(org_id, lower(btrim(serial_number)));
create index if not exists employee_issued_tools_employee_idx
 on public.employee_issued_tools(org_id,user_id,created_at desc);
alter table public.employee_issued_tools enable row level security;
drop policy if exists employee_issued_tools_select on public.employee_issued_tools;
create policy employee_issued_tools_select on public.employee_issued_tools
 for select to authenticated using(user_id=auth.uid() or private.is_admin(org_id));
drop policy if exists employee_issued_tools_insert on public.employee_issued_tools;
create policy employee_issued_tools_insert on public.employee_issued_tools
 for insert to authenticated
 with check(user_id=auth.uid() and private.member_role(org_id) in ('employee','foreman','admin'));
drop policy if exists employee_issued_tools_delete on public.employee_issued_tools;
create policy employee_issued_tools_delete on public.employee_issued_tools
 for delete to authenticated using(private.is_admin(org_id));
revoke all on public.employee_issued_tools from public,anon,authenticated;
grant select,insert,delete on public.employee_issued_tools to authenticated;
commit;
