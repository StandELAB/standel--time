-- StandEL v0.64: optional management finance. Run on a TEST copy first.
-- Additive migration; no changes to time entries, projects, roles or payroll.
begin;
create table if not exists public.business_project_months (
 org_id uuid not null, project_id uuid not null, month_start date not null,
 billing_mode text not null check(billing_mode in ('hourly','fixed')),
 regular_rate numeric(12,2) check(regular_rate>=0),
 overtime_rate numeric(12,2) check(overtime_rate>=0),
 ob_rate numeric(12,2) check(ob_rate>=0),
 fixed_revenue numeric(14,2) check(fixed_revenue>=0),
 planned_hours numeric(12,2) check(planned_hours>=0),
 planned_revenue numeric(14,2) check(planned_revenue>=0),
 primary key(org_id,project_id,month_start),
 foreign key(org_id,project_id) references public.projects(org_id,id),
 check(extract(day from month_start)=1),
 check((billing_mode='hourly' and fixed_revenue is null) or
       (billing_mode='fixed' and regular_rate is null and overtime_rate is null and ob_rate is null))
);
create table if not exists public.business_worker_months (
 org_id uuid not null, user_id uuid not null, month_start date not null,
 regular_cost numeric(12,2) check(regular_cost>=0),
 overtime_cost numeric(12,2) check(overtime_cost>=0),
 ob_cost numeric(12,2) check(ob_cost>=0),
 primary key(org_id,user_id,month_start),
 foreign key(org_id,user_id) references public.org_members(org_id,user_id),
 check(extract(day from month_start)=1)
);
create table if not exists public.business_expenses (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null, project_id uuid not null, expense_date date not null,
 category text not null check(category in ('materials','housing','travel','tools','other')),
 description text not null check(length(trim(description)) between 1 and 500),
 amount_sek numeric(14,2) not null check(amount_sek>=0),
 created_at timestamptz not null default now(), archived_at timestamptz,
 foreign key(org_id,project_id) references public.projects(org_id,id)
);
create index if not exists business_expenses_period_idx on public.business_expenses(org_id,expense_date,id);
alter table public.business_project_months enable row level security;
alter table public.business_worker_months enable row level security;
alter table public.business_expenses enable row level security;
-- Only authenticated active administrators of the same organization.
-- No access for anonymous, employees or foremen; no DELETE access.
revoke all on public.business_project_months, public.business_worker_months, public.business_expenses from anon, authenticated, public;
grant select,insert,update on public.business_project_months, public.business_worker_months, public.business_expenses to authenticated;
drop policy if exists business_project_admin on public.business_project_months;
create policy business_project_admin on public.business_project_months for all to authenticated
 using(private.is_admin(org_id)) with check(private.is_admin(org_id));
drop policy if exists business_worker_admin on public.business_worker_months;
create policy business_worker_admin on public.business_worker_months for all to authenticated
 using(private.is_admin(org_id)) with check(private.is_admin(org_id));
drop policy if exists business_expense_admin on public.business_expenses;
create policy business_expense_admin on public.business_expenses for all to authenticated
 using(private.is_admin(org_id)) with check(private.is_admin(org_id));
commit;
