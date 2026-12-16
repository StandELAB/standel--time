import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const sql=readFileSync(new URL('../sql/019_business_finance.sql',import.meta.url),'utf8');
const org1='00000000-0000-0000-0000-000000000001',org2='00000000-0000-0000-0000-000000000002',p1='00000000-0000-0000-0000-000000000003',p2='00000000-0000-0000-0000-000000000004',admin='00000000-0000-0000-0000-000000000005',employee='00000000-0000-0000-0000-000000000006',other='00000000-0000-0000-0000-000000000007',archived='00000000-0000-0000-0000-000000000008',foreman='00000000-0000-0000-0000-000000000009';
await db.exec(`create role authenticated; create role anon; create schema private;
create table public.projects(org_id uuid not null,id uuid primary key,unique(org_id,id));
create table public.org_members(org_id uuid not null,user_id uuid not null,role text,status text,primary key(org_id,user_id));
insert into public.projects values ('${org1}','${p1}'),('${org2}','${p2}');
insert into public.org_members values ('${org1}','${admin}','admin','active'),('${org1}','${employee}','employee','active'),('${org2}','${other}','admin','active'),('${org1}','${archived}','admin','archived'),('${org1}','${foreman}','foreman','active');
create function private.is_admin(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.org_members m where m.org_id=p_org and m.user_id::text=current_setting('request.jwt.claim.sub',true) and m.role='admin' and m.status='active') $$;
revoke all on function private.is_admin(uuid) from public; grant usage on schema private to authenticated; grant execute on function private.is_admin(uuid) to authenticated;`);
await db.exec(sql);await db.exec(sql); // rerunnable
const as=async (u,role='authenticated')=>db.exec(`reset role; set role ${role}; set request.jwt.claim.sub='${u}';`);
const insert=(o,p)=>`insert into public.business_project_months(org_id,project_id,month_start,billing_mode,regular_rate) values ('${o}','${p}','2026-12-01','hourly',430)`;
await as(admin);await db.exec(insert(org1,p1));assert.equal((await db.query('select * from public.business_project_months')).rows.length,1);
await db.exec(`insert into public.business_worker_months(org_id,user_id,month_start,regular_cost) values ('${org1}','${employee}','2026-12-01',280); insert into public.business_expenses(org_id,project_id,expense_date,category,description,amount_sek) values ('${org1}','${p1}','2026-12-03','housing','test',100);`);
await assert.rejects(db.exec(insert(org2,p2)));await assert.rejects(db.exec(insert(org1,p2)));
await assert.rejects(db.exec(`update public.business_project_months set regular_rate=-1`));
await assert.rejects(db.exec('delete from public.business_expenses'));
for(const user of [employee,foreman,other,archived]){await as(user);for(const table of ['business_project_months','business_worker_months','business_expenses'])assert.equal((await db.query('select * from public.'+table)).rows.length,0);await assert.rejects(db.exec(insert(org1,p1)));}
await as('', 'anon');await assert.rejects(db.query('select * from public.business_expenses'));
await as(admin);await db.exec("update public.business_expenses set archived_at=now()");assert.equal((await db.query('select * from public.business_expenses where archived_at is null')).rows.length,0);
console.log('PASS: migration rerun, admin read/write, employee/foreman/archived/cross-org blocked, anonymous denied, FK and nonnegative checks, no DELETE, archive');
await db.close();
