'use client';
import {useEffect,useState} from 'react';
import {T} from '../../lib/i18n';
import {browserClient} from '../../lib/supabase/browser';

type Tool={id:string;tool_name:string;serial_number:string;created_at:string;is_broken:boolean};
export default function IssuedTools({orgId,userId}:{orgId:string;userId:string}){
 const [tools,setTools]=useState<Tool[]>([]);
 const [toolName,setToolName]=useState('');
 const [serial,setSerial]=useState('');
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');
  void browserClient().from('employee_issued_tools').select('id,tool_name,serial_number,created_at,is_broken')
   .eq('org_id',orgId).eq('user_id',userId).order('created_at',{ascending:false})
   .then(({data,error:e})=>{if(!active)return;setLoading(false);if(e)setError(e.message);else setTools(data||[])});
  return()=>{active=false};
 },[orgId,userId]);
 async function add(){const name=toolName.trim(),number=serial.trim();if(!name||!number||busy)return;
  setError('');setNotice('');setBusy(true);
  const {data,error:e}=await browserClient().from('employee_issued_tools')
   .insert({org_id:orgId,user_id:userId,tool_name:name,serial_number:number})
   .select('id,tool_name,serial_number,created_at,is_broken').single();
  setBusy(false);
  if(e){setError(e.code==='23505'?'Инструмент с таким серийным номером уже зарегистрирован.':e.message);return}
  setTools(current=>[data,...current]);setToolName('');setSerial('');setNotice('Инструмент добавлен');
 }
 async function updateStatus(tool:Tool,broken:boolean){
  if(busy||tool.is_broken===broken)return;
  setBusy(true);setError('');setNotice('');
  const {data,error:e}=await browserClient().from('employee_issued_tools')
   .update({is_broken:broken}).eq('org_id',orgId).eq('user_id',userId).eq('id',tool.id)
   .select('id,is_broken').single();
  setBusy(false);
  if(e||!data){setError(e?.message||'Не удалось обновить статус');return}
  setTools(current=>current.map(x=>x.id===tool.id?{...x,is_broken:data.is_broken}:x));
  setNotice(broken?'Поломка зарегистрирована. Администратор получил уведомление в приложении.':'Инструмент отмечен как исправный.');
 }
 return <section className="panel"><h2><T text="Инструмент, выданный фирмой"/></h2>
  <p className="muted"><T text="Добавьте каждый выданный электрический инструмент с названием и серийным номером. Администратор увидит эту запись в карточке сотрудника."/></p>
  <div className="cols"><div><label htmlFor="issued-tool-name"><T text="Название инструмента"/></label>
   <input id="issued-tool-name" value={toolName} maxLength={160} onChange={e=>setToolName(e.target.value)} placeholder="Makita DHP486"/></div>
   <div><label htmlFor="issued-tool-serial"><T text="Серийный номер"/></label>
   <input id="issued-tool-serial" value={serial} maxLength={160} onChange={e=>setSerial(e.target.value)} placeholder="SN123456"/></div></div>
  <button type="button" disabled={busy||!toolName.trim()||!serial.trim()} onClick={()=>void add()}><T text="Добавить инструмент"/></button>
  <h3><T text="Мой инструмент"/></h3>
  {loading?<p><T text="Загрузка…"/></p>:tools.length?<div className="table-scroll"><table><thead><tr><th><T text="Название инструмента"/></th><th><T text="Серийный номер"/></th><th><T text="Состояние инструмента"/></th></tr></thead><tbody>
   {tools.map(x=><tr key={x.id}><td>{x.tool_name}</td><td>{x.serial_number}</td><td><div className="navbuttons">
    <button type="button" className={!x.is_broken?'':'secondary'} disabled={busy} onClick={()=>void updateStatus(x,false)} aria-pressed={!x.is_broken}>✓ <T text="Исправен"/></button>
    <button type="button" className={x.is_broken?'':'secondary'} disabled={busy} onClick={()=>void updateStatus(x,true)} aria-pressed={x.is_broken}>✕ <T text="Сломан"/></button>
   </div></td></tr>)}
  </tbody></table></div>:!error?<p className="muted"><T text="Инструмент пока не добавлен."/></p>:null}
  {error&&<p role="alert" className="error"><T text="Ошибка: "/>{error} <T text="Проверьте миграции 016 и 017 в Supabase."/></p>}
  {notice&&<p role="status" className="ok"><T text={notice}/></p>}
 </section>;
}
