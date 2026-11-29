-- StandEL Time v0.40. Apply to production before deploying application code.
-- Only the service role may read/write delivery logs.
begin;
create table if not exists public.weekly_reminder_deliveries (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null,
 user_id uuid not null,
 week_start date not null,
 channel text not null check (channel in ('email','sms')),
 status text not null default 'sending' check(status in ('sending','sent','failed')),
 provider_message_id text,
 error_code text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(org_id,user_id,week_start,channel),
 foreign key(org_id,user_id) references public.org_members(org_id,user_id)
);
create index if not exists weekly_reminders_org_week on public.weekly_reminder_deliveries(org_id,week_start);
alter table public.weekly_reminder_deliveries enable row level security;
revoke all on public.weekly_reminder_deliveries from public,anon,authenticated;
grant select,insert,update on public.weekly_reminder_deliveries to service_role;
-- The server-side read-only weekly validation needs access to these existing tables.
grant usage on schema public to service_role;
grant select on public.org_members,public.employee_personal_details,public.time_entries,public.absences to service_role;
commit;
