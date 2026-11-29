import {adminClient} from '../supabase/admin';
import type {Channel} from './core';

type WorkEntry={user_id:string;work_date:string;hours:number};
type Leave={user_id:string;start_date:string;end_date:string;status:string;kind:string};
type NonWork={user_id:string;work_date:string};
type Member={user_id:string;display_name:string};
type Contact={user_id:string;phone:string|null;contact_email:string|null};
type Delivery={user_id:string;channel:string;status:string};
export type WeeklyDay={date:string;state:'work'|'absence'|'non_work'|'missing';hours:number;absenceKind?:string};
export type WeeklyCandidate={userId:string;name:string;weekStart:string;weekEnd:string;missingDays:string[];days:WeeklyDay[];channels:Channel[];sent:Channel[]};
const isoPhone=/^\+[1-9]\d{7,14}$/;
const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Intl gives a Stockholm calendar date independently of the process/server time zone.
export function stockholmNow(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const part=(name:string)=>parts.find(p=>p.type===name)?.value||'';
 const day=`${part('year')}-${part('month')}-${part('day')}`;
 return {day,hour:Number(part('hour')),minute:Number(part('minute'))};
}
function addDays(iso:string,delta:number){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10)}
function weekday(iso:string){return new Date(iso+'T12:00:00Z').getUTCDay()}
export function stockholmWeek(day:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||Number.isNaN(Date.parse(day+'T12:00:00Z')))throw Error('Invalid date');
 const wd=weekday(day),start=addDays(day,-((wd+6)%7));
 return {start,end:addDays(start,4),days:Array.from({length:5},(_,i)=>addDays(start,i))};
}
async function allRows<T>(query: (from:number,to:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>,table:string):Promise<T[]>{
 const rows:T[]=[];
 for(let start=0;start<10000;start+=500){
  const {data,error}=await query(start,start+499);
  if(error)throw Error('Database lookup failed: '+table);
  rows.push(...(data||[]));if(!data||data.length<500)break;
 }
 return rows;
}
export async function weeklyCandidates(orgId:string,friday:string):Promise<WeeklyCandidate[]>{
 const week=stockholmWeek(friday);
 if(friday!==week.end)throw Error('Weekly reminder day must be Friday');
 const db=adminClient();
 const [members,contacts,entries,leaves,nonWorkDays,deliveries]=await Promise.all([
  allRows<Member>((from,to)=>db.from('org_members').select('user_id,display_name').eq('org_id',orgId).eq('status','active').in('role',['employee','foreman']).order('user_id').range(from,to),'org_members'),
  allRows<Contact>((from,to)=>db.from('employee_personal_details').select('user_id,phone,contact_email').eq('org_id',orgId).order('user_id').range(from,to),'employee_personal_details'),
  allRows<WorkEntry>((from,to)=>db.from('time_entries').select('user_id,work_date,hours').eq('org_id',orgId).gte('work_date',week.start).lte('work_date',week.end).is('deleted_at',null).order('id').range(from,to),'time_entries'),
  allRows<Leave>((from,to)=>db.from('absences').select('user_id,start_date,end_date,status,kind').eq('org_id',orgId).lte('start_date',week.end).gte('end_date',week.start).in('status',['approved','reported']).order('id').range(from,to),'absences'),
  allRows<NonWork>((from,to)=>db.from('employee_non_work_days').select('user_id,work_date').eq('org_id',orgId).gte('work_date',week.start).lte('work_date',week.end).order('user_id').range(from,to),'employee_non_work_days'),
  allRows<Delivery>((from,to)=>db.from('weekly_reminder_deliveries').select('user_id,channel,status').eq('org_id',orgId).eq('week_start',week.start).order('user_id').range(from,to),'weekly_reminder_deliveries')
 ]);
 const byContact=new Map(contacts.map(c=>[c.user_id,c]));
 const dailyHours=new Map<string,number>();
 for(const e of entries){const k=`${e.user_id}:${e.work_date}`;dailyHours.set(k,(dailyHours.get(k)||0)+Number(e.hours||0));}
 const recorded=new Set(entries.map(e=>`${e.user_id}:${e.work_date}`));
 const nonWorkByDay=new Set(nonWorkDays.map(x=>`${x.user_id}:${x.work_date}`));
 const absenceByDay=new Map<string,string>();
 for(const a of leaves){for(const d of week.days){if(a.start_date<=d&&a.end_date>=d)absenceByDay.set(`${a.user_id}:${d}`,a.kind)}}
 return members.map(m=>{
  const contact=byContact.get(m.user_id);
  const days:WeeklyDay[]=week.days.map(d=>{
   const key=`${m.user_id}:${d}`;
   if(recorded.has(key))return {date:d,state:'work',hours:dailyHours.get(key)||0};
   if(nonWorkByDay.has(key))return {date:d,state:'non_work',hours:0};
   const absenceKind=absenceByDay.get(key);
   if(absenceKind)return {date:d,state:'absence',hours:0,absenceKind};
   return {date:d,state:'missing',hours:0};
  });
  const missingDays=days.filter(d=>d.state==='missing').map(d=>d.date);
  const channels:Channel[]=[];
  if(contact?.contact_email&&emailValid.test(contact.contact_email.trim()))channels.push('email');
  if(contact?.phone&&isoPhone.test(contact.phone.trim()))channels.push('sms');
  const sent=deliveries.filter(x=>x.user_id===m.user_id&&x.status!=='failed').map(x=>x.channel as Channel);
  return {userId:m.user_id,name:m.display_name,weekStart:week.start,weekEnd:week.end,missingDays,days,channels,sent};
 }).filter(x=>x.missingDays.length>0);
}
function formatDay(d:string){return new Intl.DateTimeFormat('sv-SE',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'))}
function dayList(missing:string[]){return missing.map(formatDay).join(', ')}
async function deliverEmail(to:string,name:string,weekStart:string,weekEnd:string,missing:string[]){
 const key=process.env.RESEND_API_KEY,from=process.env.INVITE_FROM_EMAIL;
 if(!key||!from)throw Error('email_not_configured');
 const url=process.env.APP_URL||'https://time.standel.se';
 const body=`Hej ${name}! Vi saknar tidrapportering för följande dagar denna vecka (${weekStart}–${weekEnd}): ${dayList(missing)}. Kontrollera och komplettera tidrapporten. Om du varit ledig eller sjuk, registrera eller meddela frånvaron. ${url}`;
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:'StandEL Time – komplettera veckans tidrapport',text:body}),cache:'no-store'});
 if(!res.ok)throw Error('email_provider_rejected');const result=await res.json().catch(()=>({}));return String(result.id||'');
}
async function deliverSms(to:string,missing:string[]){
 const sid=process.env.TWILIO_ACCOUNT_SID,token=process.env.TWILIO_AUTH_TOKEN,from=process.env.TWILIO_FROM_NUMBER;
 if(!sid||!token||!from)throw Error('sms_not_configured');
 const url=process.env.APP_URL||'https://time.standel.se';
 const body=`StandEL Time: Tidrapport saknas för ${dayList(missing)}. Kontrollera veckan och komplettera eller registrera frånvaro: ${url}`;
 const form=new URLSearchParams({To:to,From:from,Body:body});
 const res=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:form.toString(),cache:'no-store'});
 if(!res.ok)throw Error('sms_provider_rejected');const result=await res.json().catch(()=>({}));return String(result.sid||'');
}
export async function sendWeeklyReminder(orgId:string,userId:string,friday:string,channel:Channel){
 const candidate=(await weeklyCandidates(orgId,friday)).find(c=>c.userId===userId);
 if(!candidate||!candidate.channels.includes(channel)||candidate.sent.includes(channel))return {ok:false,reason:'not_eligible'};
 const db=adminClient();
 const {error:claimed}=await db.from('weekly_reminder_deliveries').insert({org_id:orgId,user_id:userId,week_start:candidate.weekStart,channel,status:'sending'});
 if(claimed){if(claimed.code==='23505')return {ok:false,reason:'already_attempted'};throw Error('weekly_delivery_claim_failed');}
 try{
  const {data:contact,error}=await db.from('employee_personal_details').select('phone,contact_email').eq('org_id',orgId).eq('user_id',userId).single();
  if(error||!contact)throw Error('contact_not_found');
  // Double-check eligibility after claiming, before the provider request.
  const fresh=(await weeklyCandidates(orgId,friday)).find(c=>c.userId===userId);
  if(!fresh||!fresh.missingDays.length)throw Error('no_longer_missing');
  const id=channel==='email'?await deliverEmail((contact.contact_email||'').trim(),candidate.name,candidate.weekStart,candidate.weekEnd,fresh.missingDays):await deliverSms((contact.phone||'').trim(),fresh.missingDays);
  const {error:updated}=await db.from('weekly_reminder_deliveries').update({status:'sent',provider_message_id:id,updated_at:new Date().toISOString()}).eq('org_id',orgId).eq('user_id',userId).eq('week_start',candidate.weekStart).eq('channel',channel);
  if(updated)return {ok:false,reason:'provider_accepted_but_ledger_update_failed'};
  return {ok:true};
 }catch(err){
  const reason=err instanceof Error?err.message:'delivery_failed';
  // Never automatically retry an unknown outcome after a provider request.
  await db.from('weekly_reminder_deliveries').update({status:'failed',error_code:reason.slice(0,80),updated_at:new Date().toISOString()}).eq('org_id',orgId).eq('user_id',userId).eq('week_start',candidate.weekStart).eq('channel',channel);
  return {ok:false,reason};
 }
}
