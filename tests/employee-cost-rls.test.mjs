import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const sql=readFileSync(new URL('../sql/020_employee_cost_profiles.sql',import.meta.url),'utf8');
const org1='00000000-0000-0000-0000-000000000001',org2='00000000-0000-0000-0000-000000000002',p1='00000000-0000-0000-0000-000000000003',p2='00000000-0000-0000-0000-000000000004',admin='00000000-0000-0000-0000-000000000005',employee='00000000-0000-0000-0000-000000000006',other='00000000-0000-0000-0000-000000000007',archived='00000000-0000-0000-0000-000000000008',foreman='00000000-0000-0000-0000-000000000009';
await db.exec(`create role authenticated; create role anon; create schema private;
create table public.projects(org_id uuid not null,id uuid primary key,unique(org_id,id));
create table public.org_members(org_id uuid not null,user_id uuid not null,role text,status text,primary key(org_id,user_id));
insert into public.projects values ('${org1}','${p1}'),('${org2}','${p2}');
insert into public.org_members values ('${org1}','${admin}','admin','active'),('${org1}','${employee}','employee','active'),('${org2}','${other}','admin','active'),('${org1}','${archived}','admin','archived'),('${org1}','${foreman}','foreman','active');
create function private.is_admin(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.org_members m where m.org_id=p_org and m.user_id::text=current_setting('request.jwt.claim.sub',true) and m.role='admin' and m.status='active') $$;
revoke all on function private.is_admin(uuid) from public; grant usage on schema private to authenticated; grant execute on function private.is_admin(uuid) to authenticated;`);

await db.exec(sql);await db.exec(sql);
const as=async (u,role='authenticated')=>db.exec(`reset role; set role ${role}; set request.jwt.claim.sub='${u}';`);
const insert=(o,u,d,rate)=>`insert into public.business_worker_cost_profiles(org_id,user_id,effective_from,mode,manual_regular_cost) values ('${o}','${u}','${d}','manual',${rate})`;
const table='public.business_worker_cost_profiles';
await as(admin);await db.exec(insert(org1,employee,'2026-12-01',300));await db.exec(insert(org1,employee,'2027-01-01',350));
assert.equal((await db.query('select * from '+table)).rows.length,2);
await db.exec(`update ${table} set manual_regular_cost=360 where effective_from='2027-01-01'`);
assert.equal(Number((await db.query(`select manual_regular_cost from ${table} where effective_from='2026-12-01'`)).rows[0].manual_regular_cost),300);
await assert.rejects(db.exec(insert(org2,other,'2026-12-01',300)));
await assert.rejects(db.exec(insert(org1,other,'2026-12-01',300)));
await assert.rejects(db.exec(insert(org1,employee,'2026-12-02',-1)));
await assert.rejects(db.exec(`insert into ${table}(org_id,user_id,effective_from,mode) values ('${org1}','${employee}','2026-12-03','calculated')`));
await assert.rejects(db.exec('delete from '+table));
for(const u of [employee,foreman,other,archived]){
 await as(u);assert.equal((await db.query('select * from '+table)).rows.length,0);
 await assert.rejects(db.exec(insert(org1,employee,'2026-12-04',300)));
 assert.equal((await db.query('update '+table+' set manual_regular_cost=0 returning *')).rows.length,0);
}
await as('','anon');await assert.rejects(db.query('select * from '+table));
console.log('PASS: effective dates, SQL constraints, RLS restrictions, migration rerun');
await db.close();
