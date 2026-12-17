begin;
alter table public.business_worker_cost_profiles
 add column if not exists official_mode boolean not null default false,
 add column if not exists birth_month text check(birth_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 add column if not exists official_monthly_salary numeric(14,4) check(official_monthly_salary>=0),
 add column if not exists official_vacation_days integer check(official_vacation_days between 0 and 25),
 add column if not exists official_variable_monthly numeric(14,4) check(official_variable_monthly>=0),
 add column if not exists official_extra_pension boolean;
alter table public.business_worker_cost_profiles drop constraint if exists worker_official_settings;
alter table public.business_worker_cost_profiles add constraint worker_official_settings check(
 not official_mode or (mode='calculated' and birth_month is not null and official_monthly_salary is not null and official_vacation_days is not null and official_variable_monthly is not null and official_extra_pension is not null)
);
commit;
