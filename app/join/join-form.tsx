'use client';
import {T} from '../../lib/i18n';
import {Suspense,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {browserClient} from '../../lib/supabase/browser';

function Form(){
 const token=useSearchParams().get('token')||'';
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [confirm,setConfirm]=useState('');
 const [code,setCode]=useState('');
 const [stage,setStage]=useState<'credentials'|'verify'|'password'>('credentials');
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState('');
 const [success,setSuccess]=useState(false);
 const normalizedEmail=email.trim().toLowerCase();
 const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
 async function start(){
  setMsg('');
  if(!validEmail){setMsg('Введите действующий адрес электронной почты.');return}
  if(password.length<12){setMsg('Пароль должен содержать не менее 12 символов.');return}
  if(password!==confirm){setMsg('Пароли не совпадают.');return}
  setBusy(true);
  try{
   const {error}=await browserClient().auth.signInWithOtp({email:normalizedEmail,options:{shouldCreateUser:true}});
   if(error){setMsg(error.message);return}
   setStage('verify');setMsg('На email отправлен код подтверждения.');
  }catch{setMsg('Не удалось отправить письмо. Повторите попытку.')}finally{setBusy(false)}
 }
 async function finish(){
  setMsg('');
  if(code.trim().length<6){setMsg('Введите код из письма.');return}
  setBusy(true);
  try{
   const db=browserClient();
   const {error}=await db.auth.verifyOtp({email:normalizedEmail,token:code.trim(),type:'email'});
   if(error){setMsg(error.message);return}
   const response=await fetch('/api/invitations/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
   const body=await response.json();
   if(!response.ok){setMsg(body.error||'Не удалось принять приглашение.');return}
   // Claim the invitation before setting a password. If updating the password fails,
   // the confirmed user can retry without consuming the invitation again.
   setStage('password');
   await savePassword(db);
  }catch{setMsg('Не удалось завершить регистрацию. Повторите попытку.')}finally{setBusy(false)}
 }
 async function savePassword(db=browserClient()){
  const {error}=await db.auth.updateUser({password});
  if(error){setMsg('Email подтверждён, но пароль не сохранён: '+error.message);return}
  setPassword('');setConfirm('');setSuccess(true);
  window.location.assign('/employee');
 }
 async function retryPassword(){setBusy(true);setMsg('');try{await savePassword()}catch{setMsg('Ошибка сохранения пароля.')}finally{setBusy(false)}}
 if(!token)return <p className="error"><T text="Нужна личная ссылка приглашения от администратора."/></p>;
 return <form style={{maxWidth:470}} onSubmit={e=>{e.preventDefault();if(stage==='credentials')void start();else if(stage==='verify')void finish();else void retryPassword()}}>
  <p className="muted"><T text="Введите email и придумайте пароль. Затем подтвердите email кодом из письма."/></p>
  <label htmlFor="join-email"><T text="Ваш email"/></label>
  <input id="join-email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={e=>setEmail(e.target.value)} disabled={stage!=='credentials'||busy}/>
  <label htmlFor="join-password"><T text="Придумайте пароль (от 12 символов)"/></label>
  <input id="join-password" type="password" autoComplete="new-password" required minLength={12} value={password} onChange={e=>setPassword(e.target.value)} disabled={stage!=='credentials'||busy}/>
  <label htmlFor="join-confirm"><T text="Повторите пароль"/></label>
  <input id="join-confirm" type="password" autoComplete="new-password" required minLength={12} value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={stage!=='credentials'||busy}/>
  {stage==='credentials'&&<button type="submit" disabled={busy||!validEmail||password.length<12||password!==confirm}><T text="Продолжить и подтвердить email"/></button>}
  {stage==='verify'&&<>
   <p className="muted"><T text="Проверьте почту и введите код подтверждения."/></p>
   <label htmlFor="join-code"><T text="Код подтверждения из email"/></label>
   <input id="join-code" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)} required disabled={busy}/>
   <button type="submit" disabled={busy||code.trim().length<6}><T text="Подтвердить email и зарегистрироваться"/></button>
   <button type="button" className="secondary" disabled={busy} onClick={()=>void start()}><T text="Отправить код повторно"/></button>
   <button type="button" className="secondary" disabled={busy} onClick={()=>{setStage('credentials');setCode('');setMsg('')}}><T text="Изменить email"/></button>
  </>}
  {stage==='password'&&!success&&<button type="button" disabled={busy} onClick={()=>void retryPassword()}><T text="Завершить регистрацию"/></button>}
  {msg&&<p role="status" className={stage==='verify'&&msg==='На email отправлен код подтверждения.'?'ok':'error'}><T text={msg}/></p>}
 </form>;
}
export default function JoinForm(){return <Suspense fallback={<p><T text="Загрузка..."/></p>}><Form/></Suspense>}
