'use client';
import {useCallback,useEffect,useState} from 'react';
import {browserClient} from '../../lib/supabase/browser';
import {T} from '../../lib/i18n';

type Alert={id:string;user_id:string;tool_name:string;serial_number:string;reported_at:string;acknowledged_at:string|null};
export default function ToolBreakageAlerts({orgId,staff}:{orgId:string;staff:{user_id:string;display_name:string}[]}){
 const [alerts,setAlerts]=useState<Alert[]>([]);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState('');
 const reload=useCallback(async()=>{
  const {data,error:e}=await browserClient().from('tool_breakage_alerts')
   .select('id,user_id,tool_name,serial_number,reported_at,acknowledged_at')
   .eq('org_id',orgId).is('acknowledged_at',null).order('reported_at',{ascending:false}).limit(100);
  if(e){setError(e.message);return}setAlerts(data||[]);setError('');
 },[orgId]);
 useEffect(()=>{
  void reload();
  // Refresh while the admin is on the site; alerts are also saved server-side even if offline.
  const timer=setInterval(()=>{void reload()},20000);
  return()=>clearInterval(timer);
 },[reload]);
 async function acknowledge(id:string){setBusy(id);setError('');
  const {error:e}=await browserClient().from('tool_breakage_alerts').update({acknowledged_at:new Date().toISOString()}).eq('id',id).eq('org_id',orgId);
  setBusy('');if(e){setError(e.message);return}setAlerts(old=>old.filter(x=>x.id!==id));
 }
 return <section className="panel" aria-live="polite">
  <h2><T text="Уведомления о поломке инструмента"/>{alerts.length>0&&<span className="status-chip"> {alerts.length}</span>}</h2>
  {alerts.length===0&&!error&&<p className="muted"><T text="Новых сообщений о поломке нет."/></p>}
  {alerts.map(a=><div key={a.id} className="order-card">
   <p><strong>⚠️ <T text="Сломался инструмент"/></strong></p>
   <p><T text="Сотрудник"/>: <strong>{staff.find(s=>s.user_id===a.user_id)?.display_name||a.user_id}</strong></p>
   <p><T text="Название инструмента"/>: {a.tool_name} · <T text="Серийный номер"/>: {a.serial_number}</p>
   <p className="muted">{new Date(a.reported_at).toLocaleString()}</p>
   <button type="button" className="secondary" disabled={busy===a.id} onClick={()=>void acknowledge(a.id)}><T text="Отметить прочитанным"/></button>
  </div>)}
  {error&&<p className="error" role="alert">{error} <T text="Проверьте миграцию 017 в Supabase."/></p>}
 </section>;
}
