'use client';
import {useCallback,useEffect,useState} from 'react';
import {browserClient} from '../../lib/supabase/browser';
import {T} from '../../lib/i18n';

type Employee={user_id:string;display_name:string};
type Absence={id:string;user_id:string;start_date:string;end_date:string;kind:string;status:string};
const label=(kind:string)=>({sick:'Болеет',vacation:'Отпуск',personal:'Личные обстоятельства',no_show:'Не работал'} as Record<string,string>)[kind]||kind;
const statusLabel=(status:string)=>({pending:'Ожидает согласования',reported:'Сообщено',approved:'Согласовано',rejected:'Отклонено'} as Record<string,string>)[status]||status;

// Read the database directly, so new employee reports show without reloading the admin page.
export default function AdminAbsenceNotices({orgId,staff,openAbsences}:{orgId:string;staff:Employee[];openAbsences:()=>void}){
 const [items,setItems]=useState<Absence[]>([]);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const refresh=useCallback(async()=>{
  const {data,error:readError}=await browserClient().from('absences')
   .select('id,user_id,start_date,end_date,kind,status').eq('org_id',orgId)
   .in('kind',['sick','vacation']).neq('status','rejected')
   .order('start_date',{ascending:false}).limit(150);
  if(readError)setError(readError.message);
  else{setItems((data||[]) as Absence[]);setError('')}
  setLoading(false);
 },[orgId]);
 useEffect(()=>{
  void refresh();
  const timer=window.setInterval(()=>{if(!document.hidden)void refresh()},30000);
  const onFocus=()=>void refresh();
  window.addEventListener('focus',onFocus);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',onFocus)};
 },[refresh]);
 const today=new Date().toLocaleDateString('en-CA');
 const shown=items.filter(a=>a.end_date>=today).sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1)||a.start_date.localeCompare(b.start_date));
 const pending=shown.filter(a=>a.status==='pending').length;
 const names=new Map(staff.map(s=>[s.user_id,s.display_name]));
 return <section className="panel" aria-label="Отпуска и больничные сотрудников">
  <div className="smart-section-title"><h2><T text="Отпуска и больничные сотрудников"/></h2><button className="secondary" type="button" onClick={openAbsences}><T text="Все отсутствия ›"/></button></div>
  <p className="muted"><T text="Заявки и сообщения сотрудников из календаря. Обновляются автоматически каждые 30 секунд."/></p>
  {loading&&<p role="status"><T text="Загрузка…"/></p>}
  {error&&<p role="alert" className="error"><T text="Не удалось загрузить отсутствия:"/> {error}</p>}
  {!loading&&!error&&<>
   <p><strong>{shown.length}</strong> <T text="текущих и предстоящих отсутствий"/> · <strong>{pending}</strong> <T text="ожидают согласования"/></p>
   {shown.length===0?<p className="muted"><T text="Текущих и будущих отпусков и больничных нет."/></p>:<div className="table-scroll"><table><thead><tr><th><T text="Сотрудник"/></th><th><T text="Причина"/></th><th><T text="Даты"/></th><th><T text="Статус"/></th></tr></thead><tbody>
    {shown.slice(0,12).map(a=><tr key={a.id}><td>{names.get(a.user_id)||'—'}</td><td>{label(a.kind)}</td><td>{a.start_date} — {a.end_date}</td><td>{statusLabel(a.status)}</td></tr>)}
   </tbody></table></div>}
   {shown.length>12&&<p className="muted"><T text="Остальные записи доступны в разделе «Отсутствия»."/></p>}
  </>}
 </section>;
}
