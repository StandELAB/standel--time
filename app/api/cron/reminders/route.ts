import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {adminClient} from '../../../../lib/supabase/admin';
import {sendWeeklyReminder,stockholmNow,stockholmWeek,weeklyCandidates} from '../../../../lib/reminders/weekly';
export const runtime='nodejs';
export const maxDuration=300;

export async function POST(req:Request){
 const secret=process.env.REMINDER_CRON_SECRET;
 const provided=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!secret||!provided||Buffer.byteLength(secret)!==Buffer.byteLength(provided)||!timingSafeEqual(Buffer.from(secret),Buffer.from(provided)))return NextResponse.json({error:'Unauthorized'},{status:401});
 if(process.env.REMINDERS_ENABLED!=='true'||process.env.REMINDERS_ALL_ACTIVE_CONFIRMED!=='true')return NextResponse.json({enabled:false,reason:'Weekly automatic reminders disabled'});
 const {day,hour}=stockholmNow();const week=stockholmWeek(day);
 // Never send outside Friday evening in Sweden, even if the cron service misfires.
 if(day!==week.end||hour<19)return NextResponse.json({skipped:true,reason:'Not Friday after 19:00 Europe/Stockholm'});
 const orgId=process.env.REMINDER_ORG_ID;
 if(!orgId||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId))return NextResponse.json({error:'REMINDER_ORG_ID not configured'},{status:503});
 const db=adminClient();const {data:organization,error}=await db.from('organizations').select('id').eq('id',orgId).maybeSingle();
 if(error||!organization)return NextResponse.json({error:'Organization not available'},{status:503});
 let recipients=0,attempted=0,accepted=0,failed=0;
 try{
  const candidates=await weeklyCandidates(orgId,day);
  for(const c of candidates){
   if(!c.channels.some(channel=>!c.sent.includes(channel)))continue;
   recipients++;
   for(const channel of c.channels){
    if(c.sent.includes(channel))continue;
    attempted++;const result=await sendWeeklyReminder(orgId,c.userId,day,channel);
    if(result.ok)accepted++;else if(result.reason!=='already_attempted'&&result.reason!=='not_eligible')failed++;
   }
  }
  return NextResponse.json({weekStart:week.start,weekEnd:week.end,recipients,attempted,accepted,failed});
 }catch{return NextResponse.json({error:'Weekly reminder processing failed',recipients,attempted,accepted,failed},{status:500});}
}
