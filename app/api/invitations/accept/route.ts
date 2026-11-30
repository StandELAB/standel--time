import {NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {serverClient} from '../../../../lib/supabase/server';
import {adminClient} from '../../../../lib/supabase/admin';

export async function POST(req:Request){
 try{
  const {token}=await req.json();
  if(typeof token!=='string'||!/^[-\w]{40,100}$/.test(token))return NextResponse.json({error:'Invalid invite token'},{status:400});
  const db=await serverClient();
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError||!user||!user.email||!user.email_confirmed_at)return NextResponse.json({error:'Confirm your email first'},{status:401});
  const hash=createHash('sha256').update(token).digest('hex');
  const admin=adminClient();
  const {data:inv,error:lookupError}=await admin.from('invitations')
   .select('id,org_id,channel,recipient,auth_user_id,accepted_at,revoked_at,expires_at,token_hash')
   .eq('token_hash',hash).maybeSingle();
  if(lookupError)return NextResponse.json({error:'Could not check invitation'},{status:500});
  if(!inv||inv.accepted_at||inv.revoked_at||Date.parse(inv.expires_at)<=Date.now())
   return NextResponse.json({error:'Invitation invalid or expired'},{status:403});
  const verifiedEmail=user.email.trim().toLowerCase();
  if(inv.channel==='email' && inv.recipient.trim().toLowerCase()!==verifiedEmail)
   return NextResponse.json({error:'Use the email address to which the invitation was sent'},{status:403});
  // SMS invitations hold a pre-created phone-only auth user. The signed invitation link
  // plus a verified email authorizes binding the invitation to the new email account.
  // This conditional update doesn't create a second organization member or expose
  // the service-role key. The existing claim_invitation RPC still performs final checks.
  if(inv.channel==='sms'){
   const {data:updated,error:updateError}=await admin.from('invitations')
    .update({auth_user_id:user.id,channel:'email',recipient:verifiedEmail})
    .eq('id',inv.id).eq('token_hash',hash).eq('auth_user_id',inv.auth_user_id)
    .is('accepted_at',null).is('revoked_at',null)
    .select('id').maybeSingle();
   if(updateError||!updated)return NextResponse.json({error:'Invitation could not be activated'},{status:409});
  }else if(inv.auth_user_id!==user.id){
   return NextResponse.json({error:'Invitation belongs to a different account'},{status:403});
  }
  const {data,error}=await db.rpc('claim_invitation',{p_hash:hash});
  if(error)return NextResponse.json({error:'Invitation invalid, expired or already used'},{status:403});
  return NextResponse.json({ok:true,role:data});
 }catch{return NextResponse.json({error:'Invalid request'},{status:400})}
}
