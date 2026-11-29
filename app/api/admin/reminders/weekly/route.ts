import {NextResponse} from 'next/server';
import {serverClient} from '../../../../../lib/supabase/server';
import {stockholmNow,stockholmWeek,weeklyCandidates} from '../../../../../lib/reminders/weekly';
export const runtime='nodejs';
export async function GET(){
 const db=await serverClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const {data:member,error}=await db.from('org_members').select('org_id').eq('user_id',user.id).eq('status','active').eq('role','admin').maybeSingle();
 if(error||!member)return NextResponse.json({error:'Forbidden'},{status:403});
 const day=stockholmNow().day;
 const week=stockholmWeek(day);
 try{
  const candidates=await weeklyCandidates(member.org_id,week.end);
  return NextResponse.json({weekStart:week.start,weekEnd:week.end,day,candidates});
 }catch{return NextResponse.json({error:'Cannot preview weekly reminders. Check migration 013 and service role grants.'},{status:500});}
}
