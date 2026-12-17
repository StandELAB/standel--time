-- StandEL v0.67: individual effective-dated cost profiles.
-- Does not modify existing worker months, time entries, projects or permissions.
begin;
create table if not exists public.business_worker_cost_profiles (
 org_id uuid not null, user_id uuid not null, effective_from date not null,
 mode text not null check(mode in ('calculated','manual')),
 gross_hour numeric(14,4) check(gross_hour>=0),
 paid_hours numeric(14,4) check(paid_hours>0),
 billable_hours numeric(14,4) check(billable_hours>0),
 vacation_pct numeric(14,4) check(vacation_pct between 0 and 100),
 employer_pct numeric(14,4) check(employer_pct between 0 and 100),
 pension_low_pct numeric(14,4) check(pension_low_pct between 0 and 100),
 pension_high_pct numeric(14,4) check(pension_high_pct between 0 and 100),
 pension_threshold numeric(14,4) check(pension_threshold>=0),
 additional_pension_pct numeric(14,4) check(additional_pension_pct between 0 and 100),
 pension_tax_pct numeric(14,4) check(pension_tax_pct between 0 and 100),
 insurance_pct numeric(14,4) check(insurance_pct between 0 and 100),
 extra_wages numeric(14,4) check(extra_wages>=0),
 housing numeric(14,4) check(housing>=0),
 transport numeric(14,4) check(transport>=0),
 clothing_tools numeric(14,4) check(clothing_tools>=0),
 administration numeric(14,4) check(administration>=0),
 manual_regular_cost numeric(14,4) check(manual_regular_cost>=0),
 overtime_cost numeric(14,4) check(overtime_cost>=0),
 ob_cost numeric(14,4) check(ob_cost>=0),
 primary key(org_id,user_id,effective_from),
 foreign key(org_id,user_id) references public.org_members(org_id,user_id),
 check((mode='manual' and manual_regular_cost is not null) or
       (mode='calculated' and gross_hour is not null and paid_hours is not null and billable_hours is not null and vacation_pct is not null and employer_pct is not null and pension_low_pct is not null and pension_high_pct is not null and pension_threshold is not null and additional_pension_pct is not null and pension_tax_pct is not null and insurance_pct is not null and extra_wages is not null and housing is not null and transport is not null and clothing_tools is not null and administration is not null))
);
alter table public.business_worker_cost_profiles enable row level security;
revoke all on public.business_worker_cost_profiles from anon, authenticated, public;
grant select,insert,update on public.business_worker_cost_profiles to authenticated;
drop policy if exists business_worker_cost_profile_admin on public.business_worker_cost_profiles;
create policy business_worker_cost_profile_admin on public.business_worker_cost_profiles for all to authenticated
 using(private.is_admin(org_id)) with check(private.is_admin(org_id));
commit;
