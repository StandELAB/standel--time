-- v0.58. Execute after 016_employee_issued_tools.sql in Supabase SQL Editor.
begin;
alter table public.employee_issued_tools
 add column if not exists is_broken boolean not null default false;
alter table public.employee_issued_tools
 add column if not exists status_changed_at timestamptz;
-- Employees can update ONLY their own tool status. Admins may also correct status.
drop policy if exists employee_issued_tools_update on public.employee_issued_tools;
create policy employee_issued_tools_update on public.employee_issued_tools
 for update to authenticated
 using (user_id=auth.uid() or private.is_admin(org_id))
 with check (user_id=auth.uid() or private.is_admin(org_id));
grant update (is_broken,status_changed_at) on public.employee_issued_tools to authenticated;

create table if not exists public.tool_breakage_alerts (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null,
 tool_id uuid,
 user_id uuid not null,
 tool_name text not null,
 serial_number text not null,
 reported_at timestamptz not null default now(),
 acknowledged_at timestamptz,
 acknowledged_by uuid
);
create index if not exists tool_breakage_alerts_org_date_idx
 on public.tool_breakage_alerts(org_id, reported_at desc);
alter table public.tool_breakage_alerts enable row level security;
drop policy if exists tool_breakage_alerts_admin_select on public.tool_breakage_alerts;
create policy tool_breakage_alerts_admin_select on public.tool_breakage_alerts
 for select to authenticated using (private.is_admin(org_id));
drop policy if exists tool_breakage_alerts_admin_update on public.tool_breakage_alerts;
create policy tool_breakage_alerts_admin_update on public.tool_breakage_alerts
 for update to authenticated using (private.is_admin(org_id)) with check (private.is_admin(org_id));
revoke all on public.tool_breakage_alerts from public,anon,authenticated;
grant select to authenticated on public.tool_breakage_alerts;
grant update (acknowledged_at,acknowledged_by) on public.tool_breakage_alerts to authenticated;

create or replace function public.notify_broken_issued_tool()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if TG_OP='UPDATE' and NEW.is_broken is distinct from OLD.is_broken then
   NEW.status_changed_at := now();
   if NEW.is_broken then
     insert into public.tool_breakage_alerts(org_id,tool_id,user_id,tool_name,serial_number)
     values (NEW.org_id,NEW.id,NEW.user_id,NEW.tool_name,NEW.serial_number);
   end if;
 end if;
 return NEW;
end;
$$;
revoke all on function public.notify_broken_issued_tool() from public,anon,authenticated;
drop trigger if exists issued_tool_breakage_notify on public.employee_issued_tools;
create trigger issued_tool_breakage_notify before update of is_broken on public.employee_issued_tools
 for each row execute function public.notify_broken_issued_tool();
commit;
