import {NextResponse} from 'next/server';
import {serverClient} from '../../../../lib/supabase/server';
import {candidatesForDay,previousStockholmDay,sendReminder,type Channel} from '../../../../lib/reminders/core';
export const runtime='nodejs';
async function context(){const db=await serverClient();const {data:{user}}=await db.auth.getUser();if(!user)return null;const {data:member}=await db.from('org_members').select('org_id').eq('user_id',user.id).eq('status','active').eq('role','admin').maybeSingle();return member?.org_id||null;}
export async function GET(req:Request){const org=await context();if(!org)return NextResponse.json({error:'Forbidden'},{status:403});const day=new URL(req.url).searchParams.get('day')||previousStockholmDay();try{return NextResponse.json({day,candidates:await candidatesForDay(org,day)});}catch{return NextResponse.json({error:'Cannot retrieve candidate list'},{status:400});}}
export async function POST(req:Request){
 const org=await context();if(!org)return NextResponse.json({error:'Forbidden'},{status:403});
 try{
  const body=await req.json();
  const day=previousStockholmDay(); // No manual shift/day selector; one ledger entry per channel for yesterday.
  const channels=(body.channels||[body.channel]).filter((c:unknown):c is Channel=>c==='email'||c==='sms');
  const uniqueChannels=[...new Set(channels)] as Channel[];
  if(!uniqueChannels.length||uniqueChannels.length>2)return NextResponse.json({error:'Invalid channel'},{status:400});
  const requested=Array.isArray(body.userIds)?body.userIds:[body.userId];
  if(!Array.isArray(requested)||!requested.length||requested.length>50||requested.some((id:unknown)=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)))return NextResponse.json({error:'Invalid recipients (maximum 50)'},{status:400});
  const ids=[...new Set(requested)] as string[];
  if(ids.length>1&&body.bulkConfirmed!==true)return NextResponse.json({error:'Bulk sending requires explicit confirmation'},{status:400});
  const eligible=await candidatesForDay(org,day);
  const eligibleIds=new Set(eligible.map(c=>c.userId));
  if(ids.some(id=>!eligibleIds.has(id)))return NextResponse.json({error:'An employee is no longer active'},{status:409});
  let accepted=0,failed=0,skipped=0;
  const results:{userId:string;channel:Channel;ok:boolean;reason?:string}[]=[];
  for(const userId of ids){for(const channel of uniqueChannels){
   const c=eligible.find(c=>c.userId===userId)!;
   if(!c.channels.includes(channel)||c.sent.includes(channel)){skipped++;continue;}
   const result=await sendReminder(org,userId,day,channel);
   results.push({userId,channel,ok:result.ok,reason:result.ok?undefined:result.reason});
   if(result.ok)accepted++;else failed++;
  }}
  return NextResponse.json({day,accepted,failed,skipped,results});
 }catch{return NextResponse.json({error:'Could not send reminder'},{status:400});}
}
