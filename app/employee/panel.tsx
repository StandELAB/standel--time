'use client';
import {T} from '../../lib/i18n';
import {useState,useEffect} from 'react';
import {browserClient} from '../../lib/supabase/browser';
import SiteOperations, {type OperationsInitial} from '../components/site-operations';
import {Avatar,type AvatarRow} from '../components/avatar';
import PersonalData from '../components/personal-data';
import {exportXlsx} from '../../lib/export-xlsx';
import SwedishCalendar from '../components/sweden-calendar';
import WeekSummary from '../components/week-summary';
import CompactTimePicker from '../components/compact-time-picker';
import {useLanguage} from '../../lib/i18n';
const dateNow=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const minute=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
type Project={id:string,name:string,color:string,project_code:string|null};
type Entry={id:string,project_id:string,work_date:string,start_minute:number,end_minute:number,break_minutes:number,hours:number,category:string,description:string,work_order_id?:string|null};
type Absence={id:string,start_date:string,end_date:string,kind:string,status:string};
type Shift={id:string,work_date:string,project_id:string,start_minute:number,end_minute:number};
type Order={id:string,project_id:string,order_no:string,title:string,description:string,priority:string,status:string,due_on:string|null};
type TeamEntry={id:string,user_id:string,work_date:string,hours:number,category:string};
type TeamShift={id:string,user_id:string,work_date:string};
export default function EmployeePanel({userId,orgId,displayName,role,avatarPath,features,team,teamAvatars,teamFeatures,projects,initialEntries,initialAbsences,initialNonWorkDays,shifts,initialOrders,operations,initialPayroll}:{userId:string,orgId:string,displayName:string,role:string,avatarPath:string|null,features:{feature:string,enabled:boolean}[],team:{user_id:string,display_name:string}[],teamAvatars:AvatarRow[],teamFeatures:{user_id:string,feature:string,enabled:boolean}[],projects:Project[],initialEntries:Entry[],initialAbsences:Absence[],initialNonWorkDays:string[],shifts:Shift[],initialOrders:Order[],operations:OperationsInitial,initialPayroll:{month_start:string,status:string}[]}){
 const {t,language}=useLanguage();
 const [tab,setTab]=useState<'overview'|'materials'|'ata'|'team'|'personal'>('overview');
 const [teamAccess,setTeamAccess]=useState(teamFeatures);
 const [teamMonth,setTeamMonth]=useState(dateNow().slice(0,7));
 const [teamEntries,setTeamEntries]=useState<TeamEntry[]>([]);
 const [teamShifts,setTeamShifts]=useState<TeamShift[]>([]);
 const [teamLoading,setTeamLoading]=useState(false);
 const [teamLoaded,setTeamLoaded]=useState(false);
 const [teamWarning,setTeamWarning]=useState('');
 async function loadTeamReport(){
  if(role!=='foreman')return;
  setTeamLoading(true);setTeamLoaded(false);setTeamWarning('');
  const ids=team.map(t=>t.user_id);
  if(!ids.length){setTeamEntries([]);setTeamShifts([]);setTeamLoading(false);setTeamLoaded(true);return}
  const [y,m]=teamMonth.split('-').map(Number);
  const nextMonth=m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`;
  const db=browserClient();
  const [time,plans]=await Promise.all([
   db.from('time_entries').select('id,user_id,work_date,hours,category').eq('org_id',orgId).in('user_id',ids).gte('work_date',teamMonth+'-01').lt('work_date',nextMonth+'-01').is('deleted_at',null).order('work_date',{ascending:false}).limit(1000),
   db.from('shifts').select('id,user_id,work_date').eq('org_id',orgId).in('user_id',ids).gte('work_date',teamMonth+'-01').lt('work_date',nextMonth+'-01').limit(1000)
  ]);
  if(time.error||plans.error){setTeamWarning('Не удалось загрузить данные бригады: '+(time.error?.message||plans.error?.message));setTeamEntries([]);setTeamShifts([])}
  else{setTeamEntries(time.data||[]);setTeamShifts(plans.data||[]);setTeamLoaded(true);if((time.data||[]).length===1000||(plans.data||[]).length===1000)setTeamWarning('Достигнут предел загрузки 1000 строк. Сверь данные с отчётом администратора.');}
  setTeamLoading(false);
 }
 const teamRows=team.map(member=>{
   const own=teamEntries.filter(e=>e.user_id===member.user_id);
   const total=own.reduce((sum,e)=>sum+Number(e.hours),0);
   const missing=Array.from(new Set(teamShifts.filter(s=>s.user_id===member.user_id&&s.work_date<dateNow()&&!own.some(e=>e.work_date===s.work_date)).map(s=>s.work_date))).sort();
   return {...member,total,days:new Set(own.map(e=>e.work_date)).size,missing};
 });
 function exportTeamReport(){exportXlsx('StandEL_brigada_'+teamMonth,['Сотрудник','Месяц','Часы','Дней с записями','Плановые смены без часов'],teamRows.map(t=>[t.display_name,teamMonth,Number(t.total.toFixed(2)),t.days,t.missing.join(', ')]))}

 const allowed=(key:string)=>role==='foreman'||features.some(x=>x.feature===key&&x.enabled);
 async function grantTeam(uid:string,feature:string,enabled:boolean){const {error}=await browserClient().rpc('set_employee_feature',{p_org:orgId,p_user:uid,p_feature:feature,p_enabled:enabled});if(error){setMessage(error.message);return}setTeamAccess(old=>[...old.filter(x=>!(x.user_id===uid&&x.feature===feature)),{user_id:uid,feature,enabled}]);setMessage('Разрешение сохранено для сотрудника')};
 const [payroll,setPayroll]=useState(initialPayroll);const [loadingMonth,setLoadingMonth]=useState(false);const [monthLoadError,setMonthLoadError]=useState('');const [calendarMonth,setCalendarMonth]=useState(dateNow().slice(0,7));const [selectedDay,setSelectedDay]=useState(dateNow());const [dayDialog,setDayDialog]=useState(false);const [editingId,setEditingId]=useState<string|null>(null);const [orders,setOrders]=useState(initialOrders);const [orderId,setOrderId]=useState('');const [entries,setEntries]=useState(initialEntries);const [absences,setAbsences]=useState(initialAbsences);const [nonWorkDays,setNonWorkDays]=useState(initialNonWorkDays);const [projectId,setProjectId]=useState('');const [date,setDate]=useState(dateNow());const [start,setStart]=useState('07:00');const [end,setEnd]=useState('16:00');const [rest,setRest]=useState(60);const [desc,setDesc]=useState('');const [category,setCategory]=useState('regular');const [method,setMethod]=useState<'manual'|'timer'>('manual');const [runningSince,setRunningSince]=useState('');const [timeNow,setTimeNow]=useState(Date.now());const [message,setMessage]=useState('');const [absenceFrom,setAbsenceFrom]=useState(dateNow());const [absenceTo,setAbsenceTo]=useState(dateNow());const [absenceKind,setAbsenceKind]=useState('sick');
 useEffect(()=>{const key='standel_project_'+userId+'_'+orgId;const saved=window.localStorage.getItem(key);if(saved&&projects.some(p=>p.id===saved))setProjectId(saved);else setProjectId('')},[userId,orgId,projects]);
 useEffect(()=>{if(projectId&&projects.some(p=>p.id===projectId))window.localStorage.setItem('standel_project_'+userId+'_'+orgId,projectId)},[projectId,userId,orgId,projects]);
 function exportMyTab(){let cols:string[]=[];let rows:(string|number)[][]=[];
  if(tab==='overview'){cols=['Дата','Объект','С','До','Перерыв','Часы','Категория','Описание'];rows=entries.filter(e=>e.work_date.startsWith(calendarMonth)).map(e=>[e.work_date,projects.find(p=>p.id===e.project_id)?.name||'',e.start_minute,e.end_minute,e.break_minutes,Number(e.hours),e.category,e.description])}
  else if(tab==='materials'){cols=['Дата','Объект','Материал','Ед.','Количество'];rows=operations.materials.map(m=>[m.work_date,projects.find(p=>p.id===m.project_id)?.name||'',m.item_name,m.unit,Number(m.quantity)])}
  else if(tab==='ata'){cols=['Номер','Объект','Описание','Часы','Статус'];rows=operations.atas.map(a=>[a.ata_no||'',projects.find(p=>p.id===a.project_id)?.name||'',a.description,Number(a.proposed_hours),a.status])}
  else if(tab==='team'){cols=['Сотрудник','Material','ÄTA'];rows=team.map(t=>[t.display_name,...['materials','ata'].map(f=>teamAccess.some(x=>x.user_id===t.user_id&&x.feature===f&&x.enabled)?'да':'нет')])}
  exportXlsx('StandEL_'+tab,cols,rows);
 }
 // Register self-selection immediately. PostgreSQL RLS validates the user and active project.
 async function selectOwnProject(nextId:string){
  if(!nextId){setProjectId('');setOrderId('');return}
  if(!projects.some(p=>p.id===nextId)){setMessage('Выбранный объект недоступен');return}
  const {error}=await browserClient().from('project_assignments').insert({org_id:orgId,user_id:userId,project_id:nextId});
  if(error&&error.code!=='23505'){
   setMessage('Не удалось сохранить выбор объекта: '+error.message);
   return;
  }
  setProjectId(nextId);setOrderId('');setMessage('Объект выбран. Администратор увидит вас в списке этого объекта.');
 }
 // Always fetch the selected month rather than relying on the latest 200 time entries.
 // Payroll locks are refreshed along with the month so administrator reopening is visible.
 useEffect(()=>{
  let cancelled=false;
  async function loadCalendarMonth(){
   setLoadingMonth(true);setMonthLoadError('');setDayDialog(false);
   const db=browserClient();
   const [year,month]=calendarMonth.split('-').map(Number);
   if(!year||!month||month<1||month>12){setMonthLoadError('Неверный месяц');setLoadingMonth(false);return}
   const nextMonth=month===12?`${year+1}-01-01`:`${year}-${String(month+1).padStart(2,'0')}-01`;
   const loaded:Entry[]=[];
   for(let offset=0;offset<10000;offset+=500){
    const {data,error}=await db.from('time_entries')
     .select('id,project_id,work_date,start_minute,end_minute,break_minutes,hours,category,description,work_order_id')
     .eq('org_id',orgId).eq('user_id',userId).is('deleted_at',null)
     .gte('work_date',calendarMonth+'-01').lt('work_date',nextMonth)
     .order('work_date',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
    if(cancelled)return;
    if(error){setMonthLoadError('Не удалось загрузить часы: '+error.message);setLoadingMonth(false);return}
    loaded.push(...(data||[]));
    if(!data||data.length<500)break;
   }
   const {data:monthLock,error:lockError}=await db.from('payroll_months')
    .select('month_start,status').eq('org_id',orgId).eq('user_id',userId)
    .eq('month_start',calendarMonth+'-01').maybeSingle();
   if(cancelled)return;
   if(lockError){setMonthLoadError('Не удалось проверить блокировку месяца: '+lockError.message);setLoadingMonth(false);return}
   setEntries(old=>[...old.filter(e=>!e.work_date.startsWith(calendarMonth)),...loaded]);
   setPayroll(old=>[...old.filter(x=>x.month_start!==calendarMonth+'-01'),...(monthLock?[monthLock]:[])]);
   setLoadingMonth(false);
  }
  void loadCalendarMonth();
  return ()=>{cancelled=true};
 },[calendarMonth,orgId,userId]);
 const monthApproved=(d:string)=>payroll.some(p=>p.month_start===d.slice(0,7)+'-01'&&p.status==='approved');
 const dayEntries=entries.filter(e=>e.work_date===selectedDay);
 const monthEntries=entries.filter(e=>e.work_date.startsWith(calendarMonth));
 const monthTotal=monthEntries.reduce((v,e)=>v+Number(e.hours),0);
 const calendarDays=new Date(Number(calendarMonth.slice(0,4)),Number(calendarMonth.slice(5,7)),0).getDate();
 function selectEdit(e:Entry){if(monthApproved(e.work_date)){setMessage('Месяц утверждён администратором');return}setEditingId(e.id);setProjectId(e.project_id);setOrderId(e.work_order_id||'');setDate(e.work_date);setStart(`${String(Math.floor(e.start_minute/60)).padStart(2,'0')}:${String(e.start_minute%60).padStart(2,'0')}`);setEnd(`${String(Math.floor(e.end_minute/60)).padStart(2,'0')}:${String(e.end_minute%60).padStart(2,'0')}`);setRest(e.break_minutes);setCategory(e.category);setDesc(e.description);setMethod('manual');setMessage('Редактирование выбранной записи')}
 async function removeEntry(e:Entry){if(monthApproved(e.work_date)){setMessage('Месяц утверждён');return}if(!window.confirm('Удалить запись? Она останется в истории изменений.'))return;const {error}=await browserClient().from('time_entries').update({deleted_at:new Date().toISOString()}).eq('org_id',orgId).eq('user_id',userId).eq('id',e.id);if(error)setMessage(error.message);else{setEntries(old=>old.filter(x=>x.id!==e.id));setMessage('Запись архивирована, история сохранена.')}}
 useEffect(()=>{const handle=setInterval(()=>setTimeNow(Date.now()),1000);return()=>clearInterval(handle)},[]);
 const projectName=(id:string)=>projects.find(p=>p.id===id)?.name||'Объект';
 async function save(){setMessage('');if(nonWorkDays.includes(date)){setMessage('На эту дату уже отмечено «Не работал». Сначала уберите отметку.');return}const db=browserClient();const startMinute=minute(start),endMinute=minute(end);if(!projectId||!desc.trim()||endMinute<=startMinute+rest||rest<0){setMessage('Проверь объект, часы, перерыв и описание.');return}if(monthApproved(date)){setMessage('Месяц утверждён, запись запрещена.');return}if(!editingId){const {error:pickError}=await db.from('project_assignments').insert({org_id:orgId,user_id:userId,project_id:projectId});if(pickError&&pickError.code!=='23505'){setMessage('Не удалось подтвердить выбор объекта: '+pickError.message);return}}const row={project_id:projectId,work_date:date,start_minute:startMinute,end_minute:endMinute,break_minutes:rest,category,description:desc.trim(),work_order_id:editingId?(entries.find(e=>e.id===editingId)?.work_order_id||null):null};
 if(editingId){const {data,error}=await db.from('time_entries').update(row).eq('id',editingId).eq('org_id',orgId).eq('user_id',userId).select('id,project_id,work_date,start_minute,end_minute,break_minutes,hours,category,description,work_order_id').single();if(error){setMessage(error.message);return}setEntries(old=>old.map(x=>x.id===editingId?data:x));setEditingId(null);setDesc('');setMessage('Часы приняты');setTab('overview');window.scrollTo({top:0,behavior:'smooth'});return}
 const {data,error}=await db.from('time_entries').insert({...row,org_id:orgId,user_id:userId,input_method:method}).select('id,project_id,work_date,start_minute,end_minute,break_minutes,hours,category,description,work_order_id').single();if(error)setMessage(error.message);else{setEntries(old=>[data,...old]);setMessage('Часы приняты');setTab('overview');setDesc('');window.scrollTo({top:0,behavior:'smooth'})}}
 async function changeOrderStatus(o:Order,next:'in_progress'|'done'){setMessage('');const db=browserClient();const {error}=await db.rpc('set_work_order_status',{p_order:o.id,p_status:next});if(error)setMessage(error.message);else{setOrders(old=>old.map(x=>x.id===o.id?{...x,status:next}:x));setMessage('Статус Arbetsorder обновлён')}}
 function startTimer(){const now=new Date();setRunningSince(now.toISOString());setStart(`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`);setDate(dateNow());setMessage('Таймер запущен. Не закрывайте приложение до остановки в этой версии.')}
 function stopTimer(){if(!runningSince)return;const s=new Date(runningSince),e=new Date();if(dateNow()!==`${s.getFullYear()}-${String(s.getMonth()+1).padStart(2,'0')}-${String(s.getDate()).padStart(2,'0')}`){setMessage('Ночные смены будут добавлены отдельно.');return}const duration=(e.getTime()-s.getTime())/60000;if(duration<1){setMessage('Смена должна длиться не меньше минуты.');return}setEnd(`${String(e.getHours()).padStart(2,'0')}:${String(e.getMinutes()).padStart(2,'0')}`);setRunningSince('');setMessage('Проверьте окончание смены и сохраните запись.')}
 async function toggleNonWorkDay(workDate:string){
  setMessage('');
  if(monthApproved(workDate)){setMessage('Месяц утверждён, отметку изменить нельзя.');return}
  const db=browserClient();
  const currentEntries=entries.filter(e=>e.work_date===workDate);
  if(!nonWorkDays.includes(workDate)&&currentEntries.length){
   if(!window.confirm(`За ${workDate} внесено ${currentEntries.reduce((n,e)=>n+Number(e.hours),0).toFixed(2)} ч (${currentEntries.length} записей). Заменить все часы за этот день на «Не работал»? Записи часов сохранятся в истории изменений.`))return;
   const {error}=await db.rpc('replace_hours_with_non_work_day',{p_org:orgId,p_work_date:workDate});
   if(error){setMessage('Не удалось заменить часы: '+error.message);return}
   setEntries(old=>old.filter(e=>e.work_date!==workDate));
   setNonWorkDays(old=>old.includes(workDate)?old:[...old,workDate]);
   setEditingId(null);setDesc('');setDayDialog(false);
   setMessage('Не работал — отметка принята');setTab('overview');window.scrollTo({top:0,behavior:'smooth'});return;
  }
  if(nonWorkDays.includes(workDate)){
   const {error}=await db.from('employee_non_work_days').delete().eq('org_id',orgId).eq('user_id',userId).eq('work_date',workDate);
   if(error){setMessage('Не удалось удалить отметку: '+error.message);return}
   setNonWorkDays(old=>old.filter(x=>x!==workDate));setMessage('Отметка «Не работал» отменена.');return;
  }
  const {error}=await db.from('employee_non_work_days').insert({org_id:orgId,user_id:userId,work_date:workDate});
  if(error){setMessage('Не удалось сохранить отметку: '+error.message);return}
  setNonWorkDays(old=>[...old,workDate]);setMessage('Не работал — отметка принята');setTab('overview');window.scrollTo({top:0,behavior:'smooth'});
 }
 async function correctDayToWorked(workDate:string){
  setMessage('');
  if(loadingMonth||monthLoadError){setMessage('Сначала дождитесь загрузки календаря.');return}
  if(monthApproved(workDate)){setMessage('Месяц закрыт администратором. Попросите открыть его.');return}
  const activeAbsence=absences.find(a=>a.start_date<=workDate&&a.end_date>=workDate&&a.status!=='rejected');
  if(activeAbsence&&!['sick','personal'].includes(activeAbsence.kind)){
   setMessage('Эту отметку может изменить только администратор.');return;
  }
  if(!activeAbsence&&!nonWorkDays.includes(workDate)){
   setMessage('На выбранный день нет отметки об отсутствии.');return;
  }
  if(!window.confirm(`Отменить ошибочную отметку за ${workDate} и перейти к регистрации рабочих часов? Остальные дни отсутствия не изменятся.`))return;
  const db=browserClient();
  if(activeAbsence){
   const {error}=await db.rpc('correct_own_absence_day',{p_org:orgId,p_absence:activeAbsence.id,p_day:workDate});
   if(error){setMessage('Не удалось изменить отсутствие: '+error.message+' (проверьте миграцию 018)');return;}
   // Re-read the canonical records: multi-day absences may have been split on the server.
   const {data,error:readError}=await db.from('absences').select('id,start_date,end_date,kind,status').eq('org_id',orgId).eq('user_id',userId);
   if(readError){setMessage('Отметка исправлена, но календарь не обновился: '+readError.message);return;}
   setAbsences((data||[]) as Absence[]);
  }
  if(nonWorkDays.includes(workDate)){
   const {error}=await db.from('employee_non_work_days').delete().eq('org_id',orgId).eq('user_id',userId).eq('work_date',workDate);
   if(error){setMessage('Не удалось отменить «Не работал»: '+error.message);return;}
   setNonWorkDays(old=>old.filter(d=>d!==workDate));
  }
  setDate(workDate);setEditingId(null);setDayDialog(false);setTab('overview');
  setMessage('Отметка отменена. Выберите объект, укажите часы и сохраните запись.');
  window.scrollTo({top:0,behavior:'smooth'});
 }
 async function submitAbsence(){setMessage('');const db=browserClient();if(absenceFrom>absenceTo){setMessage('Проверьте даты');return}const record={org_id:orgId,user_id:userId,start_date:absenceFrom,end_date:absenceTo,kind:absenceKind,status:absenceKind==='sick'?'reported':'pending'};const {data,error}=await db.from('absences').insert(record).select('id,start_date,end_date,kind,status').single();if(error)setMessage(error.message);else{setAbsences(old=>[data,...old]);setMessage('Отсутствие сохранено')}}
 return <><h1><T text={"Привет,"}/> {displayName}</h1>
 {tab==='overview'&&(message==='Часы приняты'||message==='Не работал — отметка принята')&&<section className="panel" role="status" aria-live="polite" style={{border:'2px solid #16a34a',background:'#dcfce7',color:'#14532d',fontWeight:700,marginBottom:16}}>✓ {message==='Часы приняты'?t('Часы приняты и сохранены.'):t('Отметка «Не работал» принята и сохранена.')}</section>}
 <nav className="employee-tabs" aria-label={t("Разделы работника")}>{([['overview',t('Главная')],['personal',t('Личные данные')],...(allowed('materials')?[['materials',t('Material')]]:[]),...(allowed('ata')?[['ata','ÄTA']]:[]),...(role==='foreman'?[['team',t('Моя бригада')]]:[])] as [string,string][]).map(([id,label])=><button key={id} className={tab===id?'':'secondary'} onClick={()=>{setTab(id as typeof tab);setMessage('')}}>{label}</button>)}</nav>
 <div className="navbuttons"><button className="secondary" onClick={exportMyTab}>{t('Скачать Excel (.xlsx)')}</button></div>
 {tab==='personal'&&<PersonalData orgId={orgId} userId={userId} name={displayName} avatarPath={avatarPath}/>}
 {tab==='overview'&&<h2><T text={"Мои часы"}/></h2>}
 {tab==='team'&&role==='foreman'&&<><section className="panel"><h2><T text={"Часы моей бригады · v0.20"}/></h2><p className="muted"><T text={"Только сотрудники, назначенные вам администратором. Данные читаются из Supabase с проверкой RLS. Пропуски отмечаются только по запланированным сменам и требуют уточнения."}/></p><div className="cols"><div><label><T text={"Месяц"}/></label><input type="month" value={teamMonth} onChange={e=>{setTeamMonth(e.target.value);setTeamLoaded(false);setTeamEntries([]);setTeamShifts([])}}/></div><div><label><T text={"Обновить с сервера"}/></label><button type="button" disabled={teamLoading} onClick={()=>void loadTeamReport()}>{t(teamLoading?'Загрузка…':'Показать часы команды')}</button></div></div>{teamWarning&&<p role="status" className="error"><T text={teamWarning}/></p>}{teamLoaded&&<><div className="grid3"><div className="metric"><b>{team.length}</b><p><T text={"В бригаде"}/></p></div><div className="metric"><b>{teamRows.reduce((sum,r)=>sum+r.total,0).toFixed(2)}</b><p><T text={"Часов за месяц"}/></p></div><div className="metric"><b>{teamRows.reduce((sum,r)=>sum+r.missing.length,0)}</b><p><T text={"Плановых смен без часов"}/></p></div></div><button type="button" className="secondary" onClick={exportTeamReport}><T text={"Скачать отчёт бригады (.xlsx)"}/></button><div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Часы"}/></th><th><T text={"Дней с записями"}/></th><th><T text={"Смены без часов"}/></th></tr></thead><tbody>{teamRows.map(t=><tr key={t.user_id}><td>{t.display_name}</td><td>{t.total.toFixed(2)}</td><td>{t.days}</td><td>{t.missing.length?t.missing.join(', '):'—'}</td></tr>)}</tbody></table></div></>}{!teamLoaded&&!teamLoading&&<p className="muted"><T text={"Нажмите «Показать часы команды», чтобы загрузить выбранный месяц."}/></p>}</section><section className="panel"><h2><T text={"Моя бригада · доступ"}/></h2><p className="muted"><T text={"Разрешено управлять дополнительными вкладками только сотрудников, назначенных вам администратором."}/></p>{team.map(member=><div key={member.user_id} className="order-card"><div className="worker-person"><Avatar userId={member.user_id} name={member.display_name} path={teamAvatars.find(x=>x.user_id===member.user_id)?.storage_path}/><b>{member.display_name}</b></div><div className="worker-choice">{([['orders',t('Arbetsorder')],['materials',t('Material')],['ata','ÄTA']] as const).map(([f,label])=><label className="checkrow" key={f}><input type="checkbox" checked={teamAccess.some(x=>x.user_id===member.user_id&&x.feature===f&&x.enabled)} onChange={e=>void grantTeam(member.user_id,f,e.target.checked)}/>{label}</label>)}</div></div>)}{team.length===0&&<p><T text={"Администратор ещё не назначил сотрудников в вашу бригаду."}/></p>}</section></>}
 {projects.length===0&&tab==='overview'&&<section className="panel error"><T text={"Нет действующих объектов в организации. Обратитесь к администратору, чтобы создать объект."}/></section>}{tab==='overview'&&<div className="cols"><section className="panel" ><h2>{t('Учёт рабочего времени')}</h2><label><T text={"Способ"}/></label><select value={method} onChange={e=>setMethod(e.target.value as 'manual'|'timer')}><option value="manual"><T text={"Вручную"}/></option><option value="timer"><T text={"Таймер"}/></option></select><label><T text={"Объект"}/></label><select value={projectId} onChange={e=>void selectOwnProject(e.target.value)}><option value=""><T text={"— Выберите действующий объект —"}/></option>{projects.map(p=><option key={p.id} value={p.id}>{p.name} {p.project_code?`(${p.project_code})`:""}</option>)}</select><p className="muted"><T text={"Выбор объекта сразу сохраняется в Supabase — не требуется назначение администратора."}/></p><label><T text={"Дата"}/></label><input type="date" value={date} onChange={e=>setDate(e.target.value)}/><div className="non-work-box"><label className="non-work-check"><input type="checkbox" checked={nonWorkDays.includes(date)} disabled={monthApproved(date)||!!runningSince} onChange={()=>void toggleNonWorkDay(date)}/> <T text={"Не работал в этот день"}/></label><p className="muted"><T text={"Отдельная отметка без указания причины. Часы и объект для неё не нужны. Если часы за дату уже есть, предложим заменить их с сохранением истории. День считается заполненным для напоминаний."}/></p></div><div className="standel-time-range"><CompactTimePicker label={t('С')} value={start} onChange={setStart} disabled={!!runningSince||monthApproved(date)||nonWorkDays.includes(date)}/><CompactTimePicker label={t('До')} value={end} onChange={setEnd} disabled={!!runningSince||monthApproved(date)||nonWorkDays.includes(date)}/></div>{method==='timer'&&<><p><T text={"Таймер:"}/> {runningSince?`${Math.max(0,Math.floor((timeNow-new Date(runningSince).getTime())/1000))} сек`:t('остановлен')}</p><button className="secondary" onClick={runningSince?stopTimer:startTimer}>{t(runningSince?'Закончить смену':'Начать смену')}</button></>}<label><T text={"Перерыв, минут"}/></label><input type="number" min={0} value={rest} onChange={e=>setRest(Number(e.target.value))}/><p className="standel-time-total" role="status"><T text={"Итого рабочих часов"}/>: <strong>{minute(end)>minute(start)+rest&&rest>=0?((minute(end)-minute(start)-rest)/60).toLocaleString(language==='sv'?'sv-SE':language==='en'?'en-US':'ru-RU',{maximumFractionDigits:2}):'—'} <T text={"ч"}/></strong></p><label><T text={"Категория"}/></label><select value={category} onChange={e=>setCategory(e.target.value)}><option value="regular"><T text={"Обычные"}/></option><option value="overtime">Övertid</option><option value="ob">OB</option></select><label><T text={"Выполненные работы"}/></label><textarea value={desc} onChange={e=>setDesc(e.target.value)}/><button disabled={!projects.length||!!runningSince||monthApproved(date)||nonWorkDays.includes(date)} onClick={save}>{t(editingId?'Сохранить исправления':'Сохранить часы')}</button>{editingId&&<button className="secondary" onClick={()=>{setEditingId(null);setDesc('');setMessage('Редактирование отменено')}}><T text={"Отмена редактирования"}/></button>}{monthApproved(date)&&<p className="muted"><T text={"Месяц утверждён и закрыт для исправлений."}/></p>}</section><section className="panel"><h2>{t('Мои записи — календарь')}</h2><label><T text={"Месяц"}/></label><input type="month" value={calendarMonth} onChange={e=>setCalendarMonth(e.target.value)}/>{loadingMonth&&<p role="status">{t("Загрузка…")}</p>}{monthLoadError&&<p role="alert" className="error">{monthLoadError}</p>}<p><b>{monthTotal.toFixed(2)} <T text={"ч за месяц"}/></b> {payroll.some(x=>x.month_start===calendarMonth+'-01'&&x.status==='approved')?t('· Табель утверждён'):''}</p><WeekSummary month={calendarMonth} entries={monthEntries} projects={projects}/><SwedishCalendar month={calendarMonth} renderDay={(d, dayNumber) => {const hrs=entries.filter(x=>x.work_date===d).reduce((n,x)=>n+Number(x.hours),0);const absence=absences.find(a=>a.start_date<=d&&a.end_date>=d&&a.status!=='rejected');return <button type="button" className={'calday '+(absence?'nonworking':hrs>0?'recorded':nonWorkDays.includes(d)?'nonworking':(d<=dateNow()&&![0,6].includes(new Date(d+'T12:00:00').getDay()))?'unfilled':'')+' '+(selectedDay===d?'selected':'')} onClick={()=>{setSelectedDay(d);setDayDialog(true)}} aria-label={`${t('Показать работы за')} ${d}`}><strong>{dayNumber}</strong><small>{absence?t(absence.kind==='sick'?'Болеет':absence.kind==='vacation'?'Отпуск':'Личные обстоятельства'):hrs?hrs.toFixed(2)+' ч':nonWorkDays.includes(d)?t('Не работал'):'—'}</small></button>}}/>{dayDialog&&<div className="standel-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDayDialog(false)}}><section className="standel-modal" role="dialog" aria-modal="true" aria-labelledby="employee-day-dialog-title"><div className="standel-modal-heading"><h2 id="employee-day-dialog-title"><T text={"Работы за"}/> {selectedDay}</h2><button type="button" className="secondary" aria-label={t("Закрыть окно")} onClick={()=>setDayDialog(false)}>✕</button></div><p><strong><T text={"Всего:"}/> {dayEntries.reduce((sum,e)=>sum+Number(e.hours),0).toFixed(2)} <T text={"ч"}/></strong></p>{nonWorkDays.includes(selectedDay)&&<p className="non-work-status"><T text={"День отмечен: Не работал (без указания причины)."}/></p>}<button type="button" className="secondary" disabled={loadingMonth||!!monthLoadError||monthApproved(selectedDay)||absences.some(a=>a.start_date<=selectedDay&&a.end_date>=selectedDay&&a.status!=='rejected')} onClick={()=>void toggleNonWorkDay(selectedDay)}>{t(nonWorkDays.includes(selectedDay)?'Отменить отметку «Не работал»':'Отметить «Не работал»')}</button>{(nonWorkDays.includes(selectedDay)||absences.some(a=>a.start_date<=selectedDay&&a.end_date>=selectedDay&&a.status!=='rejected'&&['sick','personal'].includes(a.kind)))&&<button type="button" disabled={loadingMonth||!!monthLoadError||monthApproved(selectedDay)} onClick={()=>void correctDayToWorked(selectedDay)}>{t('Исправить: я работал в этот день')}</button>}{dayEntries.length===0&&!nonWorkDays.includes(selectedDay)&&<p className="muted"><T text={"За выбранную дату часы не зарегистрированы."}/></p>}{dayEntries.map(e=><div key={e.id} className="order-card"><p><strong><T text={"Объект:"}/></strong> {projectName(e.project_id)}</p><p><strong><T text={"Время:"}/></strong> {String(Math.floor(e.start_minute/60)).padStart(2,'0')}:{String(e.start_minute%60).padStart(2,'0')}–{String(Math.floor(e.end_minute/60)).padStart(2,'0')}:{String(e.end_minute%60).padStart(2,'0')}</p><p><strong><T text={"Перерыв:"}/></strong> {e.break_minutes} <T text={"мин ·"}/> <strong><T text={"Часы:"}/></strong> {Number(e.hours).toFixed(2)}</p><p><strong><T text={"Категория:"}/></strong> {e.category}</p><p><strong><T text={"Выполненные работы:"}/></strong> {e.description||t('Описание не указано')}</p><div className="navbuttons"><button type="button" className="secondary" disabled={loadingMonth||!!monthLoadError||monthApproved(e.work_date)} onClick={()=>{selectEdit(e);setDayDialog(false);setTab('overview')}}><T text={"Редактировать"}/></button><button type="button" className="secondary" disabled={loadingMonth||!!monthLoadError||monthApproved(e.work_date)} onClick={()=>void removeEntry(e)}><T text={"Удалить"}/></button></div></div>)}{shifts.filter(s=>s.work_date===selectedDay).map(s=><p key={s.id}><strong><T text={"По графику:"}/></strong> {projectName(s.project_id)} · {String(Math.floor(s.start_minute/60)).padStart(2,'0')}:{String(s.start_minute%60).padStart(2,'0')}–{String(Math.floor(s.end_minute/60)).padStart(2,'0')}:{String(s.end_minute%60).padStart(2,'0')}</p>)}{absences.filter(a=>a.start_date<=selectedDay&&a.end_date>=selectedDay).map(a=><p key={a.id}><strong><T text={"Отсутствие:"}/></strong> {a.kind} · {a.status}</p>)}<button type="button" className="secondary" onClick={()=>setDayDialog(false)}><T text={"Закрыть"}/></button></section></div>}<h2 style={{marginTop:20}}><T text={"Отсутствия"}/></h2><div className="cols"><div><label><T text={"С даты"}/></label><input type="date" value={absenceFrom} onChange={e=>setAbsenceFrom(e.target.value)}/></div><div><label><T text={"По дату"}/></label><input type="date" value={absenceTo} onChange={e=>setAbsenceTo(e.target.value)}/></div></div><label><T text={"Причина"}/></label><select value={absenceKind} onChange={e=>setAbsenceKind(e.target.value)}><option value="sick"><T text={"Болеет"}/></option><option value="personal"><T text={"Личные обстоятельства"}/></option><option value="vacation"><T text={"Отпуск"}/></option></select><button onClick={submitAbsence}><T text={"Добавить в календарь"}/></button><h2 style={{marginTop:30}}><T text={"Мои графики"}/></h2>{shifts.map(s=><p key={s.id}>{s.work_date} · {projectName(s.project_id)} · {Math.floor(s.start_minute/60)}:00–{Math.floor(s.end_minute/60)}:00</p>)}<h2 style={{marginTop:30}}><T text={"Дни «Не работал»"}/></h2>{nonWorkDays.filter(d=>d.startsWith(calendarMonth)).sort().map(d=><p key={d}>{d} <T text={"· Не работал"}/></p>)}<h2 style={{marginTop:30}}><T text={"Мои отсутствия"}/></h2>{absences.map(a=><p key={a.id}>{a.start_date} — {a.end_date} · {a.kind} · {a.status}</p>)}</section></div>}{(['materials','ata'] as const).includes(tab as 'materials'|'ata')&&allowed(tab)&&<SiteOperations key={tab} allowedTabs={[tab as 'materials'|'ata']} initialTab={tab as 'materials'|'ata'} mode="employee" orgId={orgId} userId={userId} sites={projects} orders={orders} initial={operations}/>} {message&&!(tab==='overview'&&(message==='Часы приняты'||message==='Не работал — отметка принята'))&&<section className="panel" role="status"><T text={message}/></section>}</>;
}
