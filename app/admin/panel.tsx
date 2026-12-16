'use client';
import {T} from '../../lib/i18n';
import ReminderCenter from '../components/reminder-center';
import ToolBreakageAlerts from '../components/tool-breakage-alerts';
import AdminAbsenceNotices from '../components/admin-absence-notices';
import {useState,useEffect} from 'react';
import {browserClient} from '../../lib/supabase/browser';
import SiteOperations, {type OperationsInitial} from '../components/site-operations';
import {Avatar,type AvatarRow} from '../components/avatar';
import PersonalData from '../components/personal-data';
import {exportXlsx} from '../../lib/export-xlsx';
import SwedishCalendar, {isoWeekNumber} from '../components/sweden-calendar';
import AdminSmartDashboard from '../components/admin-smart-dashboard';
import BusinessFinance from '../components/business-finance';
import {useLanguage} from '../../lib/i18n';
type User={user_id:string,display_name:string,role:string,status:string,supervisor_id:string|null};
type Project={id:string,name:string,project_code:string|null,client_name:string|null,site_address:string|null,site_city:string|null,color:string,archived_at:string|null};
type Entry={id:string,user_id:string,project_id:string,work_date:string,start_minute:number,end_minute:number,break_minutes:number,hours:number,category:string,description:string,work_order_id:string|null,deleted_at:string|null};
type Absence={id:string,user_id:string,start_date:string,end_date:string,kind:string,status:string};
type Shift={id:string,user_id:string,project_id:string,work_date:string,start_minute:number,end_minute:number};
type Cert={id:string,user_id:string,kind:string,expires_on:string};
type Assignment={project_id:string,user_id:string};
type Order={id:string,project_id:string,order_no:string,title:string,description:string,priority:string,status:string,due_on:string|null,created_at:string};
type OrderAssignee={work_order_id:string,user_id:string};
type Audit={id:number,actor_id:string|null,entity:string,action:string,created_at:string,before_data:Record<string,unknown>|null,after_data:Record<string,unknown>|null};
type FeatureAccess={org_id:string,user_id:string,feature:string,enabled:boolean};
type PendingInvite={id:string;employee_name:string;recipient:string;channel:'email'|'sms';role:string;created_at:string;expires_at:string};
type Payroll={org_id:string,user_id:string,month_start:string,status:string,approved_at:string|null};
type Props={orgId:string,adminUserId:string,operations:OperationsInitial,initial:{staff:User[],sites:Project[],entries:Entry[],absences:Absence[],shifts:Shift[],certs:Cert[],assignments:Assignment[],orders:Order[],orderAssignees:OrderAssignee[],payroll:Payroll[],audit:Audit[],avatars:AvatarRow[],features:FeatureAccess[]}};
const asClock=(n:number)=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
// Use UTC dates to keep Swedish ISO weeks stable across browsers and time zones.
const isoMonday=(day:string)=>{const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));return date.toISOString().slice(0,10)};
const isoSunday=(monday:string)=>{const date=new Date(monday+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+6);return date.toISOString().slice(0,10)};
const isoWeekYear=(day:string)=>{const date=new Date(isoMonday(day)+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+3);return date.getUTCFullYear()};
export default function AdminClient({orgId,adminUserId,operations,initial}:Props){
 const {t}=useLanguage();
 const [tab,setTab]=useState<'overview'|'attention'|'hours'|'calendar'|'workers'|'projects'|'planning'|'absences'|'documents'|'invite'|'orders'|'operations'|'audit'|'personal'|'business'>('overview');
 const [payroll,setPayroll]=useState(initial.payroll);const [orders,setOrders]=useState(initial.orders);const [orderAssignees,setOrderAssignees]=useState(initial.orderAssignees);const [orderProject,setOrderProject]=useState('');const [orderNo,setOrderNo]=useState('');const [orderTitle,setOrderTitle]=useState('');const [orderDescription,setOrderDescription]=useState('');const [orderDue,setOrderDue]=useState('');const [orderPriority,setOrderPriority]=useState('normal');const [orderWorkers,setOrderWorkers]=useState<string[]>([]);const [orderFilter,setOrderFilter]=useState('all');const [staff,setStaff]=useState(initial.staff);const [featureAccess,setFeatureAccess]=useState(initial.features);const [sites,setSites]=useState(initial.sites);const [entries,setEntries]=useState(initial.entries);const [absences,setAbsences]=useState(initial.absences);const [shifts,setShifts]=useState(initial.shifts);const [certs,setCerts]=useState(initial.certs);const [assignments,setAssignments]=useState(initial.assignments);
 useEffect(()=>{if(tab!=='absences'&&tab!=='calendar')return;
  let alive=true;
  const reload=async()=>{const {data,error}=await browserClient().from('absences').select('id,user_id,start_date,end_date,kind,status').eq('org_id',orgId).order('start_date',{ascending:false}).limit(2000);if(alive){if(error)setMsg('Не удалось обновить отсутствия: '+error.message);else setAbsences((data||[]) as Absence[])}};
  void reload();const timer=window.setInterval(()=>{if(!document.hidden)void reload()},30000);
  return()=>{alive=false;window.clearInterval(timer)};
 },[tab,orgId]);
 const [pendingInvites,setPendingInvites]=useState<PendingInvite[]>([]);const [invitesBusy,setInvitesBusy]=useState(false);const [invitesLoading,setInvitesLoading]=useState(false);
 const [msg,setMsg]=useState('');const [employeeName,setEmployeeName]=useState('');const [recipient,setRecipient]=useState('');const [channel,setChannel]=useState('email');const [invRole,setInvRole]=useState('employee');
 const [issuedTools,setIssuedTools]=useState<{id:string;user_id:string;tool_name:string;serial_number:string;is_broken:boolean}[]>([]);
 const [issuedToolsError,setIssuedToolsError]=useState('');
 const [issuedToolsLoading,setIssuedToolsLoading]=useState(false);
 const [issuedToolsVersion,setIssuedToolsVersion]=useState(0);
 useEffect(()=>{if(tab!=='workers')return;let active=true;setIssuedToolsLoading(true);setIssuedToolsError('');
  void browserClient().from('employee_issued_tools').select('id,user_id,tool_name,serial_number,is_broken')
   .eq('org_id',orgId).order('created_at',{ascending:false}).limit(1000)
   .then(({data,error})=>{if(!active)return;setIssuedToolsLoading(false);if(error)setIssuedToolsError(error.message);else setIssuedTools(data||[])});
  return()=>{active=false};
 },[tab,orgId,issuedToolsVersion]);
 async function deleteIssuedTool(id:string){if(!window.confirm('Удалить запись о выданном инструменте?'))return;
  const {error}=await browserClient().from('employee_issued_tools').delete().eq('org_id',orgId).eq('id',id);
  if(error){setIssuedToolsError(error.message);return}
  setIssuedTools(rows=>rows.filter(x=>x.id!==id));
 }
 const [workerView,setWorkerView]=useState<'active'|'archived'>('active');
 const [assignmentBusy,setAssignmentBusy]=useState<string|null>(null);const [projectView,setProjectView]=useState<'active'|'archived'>('active');const [projectWorkerToAdd,setProjectWorkerToAdd]=useState<Record<string,string>>({});const [newName,setNewName]=useState('');const [newCode,setNewCode]=useState('');const [newClient,setNewClient]=useState('');const [newAddress,setNewAddress]=useState('');const [newCity,setNewCity]=useState('');const [newColor,setNewColor]=useState('#3976de');const [selectedUser,setSelectedUser]=useState('');const [selectedProject,setSelectedProject]=useState('');const [shiftDate,setShiftDate]=useState(new Date().toLocaleDateString('en-CA'));const [shiftStart,setShiftStart]=useState('07:00');const [shiftEnd,setShiftEnd]=useState('16:00');
 const [certKind,setCertKind]=useState('ID06');const [certExpiry,setCertExpiry]=useState('');const [certFilter,setCertFilter]=useState<'all'|'expired'|'soon30'|'soon60'|'valid'>('all');
 const [uploadedCertificates,setUploadedCertificates]=useState<{id:string;user_id:string;label:string;filename:string;storage_path:string;created_at:string}[]>([]);
 const [uploadedError,setUploadedError]=useState('');
 useEffect(()=>{if(tab!=='documents')return;let active=true;void browserClient().from('employee_certificate_files').select('id,user_id,label,filename,storage_path,created_at').eq('org_id',orgId).order('created_at',{ascending:false}).limit(500).then(({data,error})=>{if(active){setUploadedCertificates(data||[]);setUploadedError(error?.message||'')}});return()=>{active=false}},[tab,orgId]);
 async function downloadUploadedCertificate(path:string,filename:string){const {data,error}=await browserClient().storage.from('standel-certificates').createSignedUrl(path,60,{download:filename});if(error||!data?.signedUrl){setMsg(error?.message||'Не удалось скачать документ');return}window.open(data.signedUrl,'_blank','noopener,noreferrer')}

 const [from,setFrom]=useState(new Date().toLocaleDateString('en-CA'));const [to,setTo]=useState(new Date().toLocaleDateString('en-CA'));const [filter,setFilter]=useState('all');
 const [hoursView,setHoursView]=useState<'list'|'calendar'>('list');
 const [hoursPeriod,setHoursPeriod]=useState<'month'|'week'>('month');
 const [hoursWeekDay,setHoursWeekDay]=useState(new Date().toLocaleDateString('en-CA'));
 const [hoursSelectedDay,setHoursSelectedDay]=useState('');
 const [hoursPeriodEntries,setHoursPeriodEntries]=useState<Entry[]>([]);
 const [hoursLoading,setHoursLoading]=useState(false);
 const [hoursError,setHoursError]=useState('');
 const [attentionMonth,setAttentionMonth]=useState(new Date().toLocaleDateString('en-CA').slice(0,7));const [attentionStaff,setAttentionStaff]=useState('');const [month,setMonth]=useState(new Date().toISOString().slice(0,7));const [reportProject,setReportProject]=useState('all');const [calendarMonth,setCalendarMonth]=useState(new Date().toISOString().slice(0,7));const [absenceFilter,setAbsenceFilter]=useState('all');const [selectedDay,setSelectedDay]=useState(new Date().toISOString().slice(0,10));const [dayDialog,setDayDialog]=useState(false);const [absenceUser,setAbsenceUser]=useState('');const [absenceStart,setAbsenceStart]=useState(new Date().toISOString().slice(0,10));const [absenceEnd,setAbsenceEnd]=useState(new Date().toISOString().slice(0,10));const [absenceKindNew,setAbsenceKindNew]=useState('no_show');
 const avatarPath=(id:string)=>initial.avatars.find(a=>a.user_id===id)?.storage_path||null;
 const featureEnabled=(uid:string,feature:string)=>featureAccess.some(x=>x.user_id===uid&&x.feature===feature&&x.enabled);
 async function toggleFeature(uid:string,feature:string,enabled:boolean){setMsg('');const {error}=await browserClient().rpc('set_employee_feature',{p_org:orgId,p_user:uid,p_feature:feature,p_enabled:enabled});if(error){setMsg(error.message);return}setFeatureAccess(old=>[...old.filter(x=>!(x.user_id===uid&&x.feature===feature)),{org_id:orgId,user_id:uid,feature,enabled}]);setMsg('Доступ сохранён')};
 async function changeWorkerStatus(person:User, next:'active'|'archived'){
  if(person.role==='admin'){setMsg('Администраторов нельзя архивировать');return}
  const question=next==='archived'
   ? `Переместить сотрудника «${person.display_name}» в архив? Его доступ к StandEL Time будет заблокирован, а история останется.`
   : `Восстановить сотрудника «${person.display_name}» и разрешить ему доступ к StandEL Time?`;
  if(!confirm(question))return;
  const {error}=await browserClient().rpc('admin_set_worker_status',{p_org:orgId,p_user:person.user_id,p_status:next});
  if(error){setMsg('Не удалось изменить статус: '+error.message);return}
  setStaff(old=>old.map(x=>x.user_id===person.user_id?{...x,status:next}:x.status==='active'&&next==='archived'&&x.supervisor_id===person.user_id?{...x,supervisor_id:null}:x));
  setMsg(next==='archived'?'Сотрудник перемещён в архив. Часы и документы сохранены.':'Сотрудник восстановлен.');
 }
 async function deleteWorker(person:User){
  if(person.role==='admin'||person.status!=='archived'){setMsg('Удалять можно только архивных работников (не администраторов)');return}
  const typed=prompt(`Безвозвратно убрать «${person.display_name}» из StandEL AB?\nЭто доступно только для архивной записи без связанных данных.\nДля подтверждения введи УДАЛИТЬ:`);
  if(typed!=='УДАЛИТЬ')return;
  const {error}=await browserClient().rpc('admin_delete_empty_worker',{p_org:orgId,p_user:person.user_id});
  if(error){setMsg('Удаление запрещено: '+error.message);return}
  setStaff(old=>old.filter(x=>x.user_id!==person.user_id));
  setMsg('Сотрудник удалён из организации. Учётная запись Supabase Auth не удалена.');
 }
 async function changeRole(uid:string,role:'foreman'|'employee'){const {error}=await browserClient().rpc('set_employee_role',{p_org:orgId,p_user:uid,p_role:role});if(error){setMsg(error.message);return}setStaff(old=>old.map(x=>x.user_id===uid?{...x,role,supervisor_id:null}:x));setMsg('Роль обновлена')};
 async function changeSupervisor(uid:string,foremanId:string){const {error}=await browserClient().rpc('set_employee_supervisor',{p_org:orgId,p_user:uid,p_foreman:foremanId||null});if(error){setMsg(error.message);return}setStaff(old=>old.map(x=>x.user_id===uid?{...x,supervisor_id:foremanId||null}:x));setMsg('Бригадир назначен')};
 async function refreshProjectSelections(){
  const {data,error}=await browserClient().from('project_assignments').select('project_id,user_id').eq('org_id',orgId);
  if(error){setMsg('Не удалось обновить список объектов: '+error.message);return}
  setAssignments(data||[]);setMsg('Списки сотрудников обновлены.');
 }
 const name=(id:string)=>staff.find(x=>x.user_id===id)?.display_name||id.slice(0,8);const site=(id:string)=>sites.find(x=>x.id===id);
 // v0.24: monitoring of dated certificate records (uploaded files have no expiration metadata).
 const certificateToday=new Date().toLocaleDateString('en-CA');
 const certificateDaysLeft=(date:string)=>Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(certificateToday+'T12:00:00Z'))/86400000);
 const certificateStatus=(c:Cert)=>{const days=certificateDaysLeft(c.expires_on);return days<0?'expired':days<=30?'soon30':days<=60?'soon60':'valid'};
 const certificateStatusText=(c:Cert)=>{const days=certificateDaysLeft(c.expires_on);return days<0?`Истёк ${Math.abs(days)} дн. назад`:days===0?'Истекает сегодня':days<=60?`Осталось ${days} дн.`:'Действителен'};
 const filteredCertificates=certs.filter(c=>certFilter==='all'||(certFilter==='expired'?certificateDaysLeft(c.expires_on)<0:certFilter==='soon30'?certificateDaysLeft(c.expires_on)>=0&&certificateDaysLeft(c.expires_on)<=30:certFilter==='soon60'?certificateDaysLeft(c.expires_on)>=0&&certificateDaysLeft(c.expires_on)<=60:certificateDaysLeft(c.expires_on)>60)).sort((a,b)=>a.expires_on.localeCompare(b.expires_on));
 const certificateCounts={expired:certs.filter(c=>certificateDaysLeft(c.expires_on)<0).length,soon30:certs.filter(c=>certificateDaysLeft(c.expires_on)>=0&&certificateDaysLeft(c.expires_on)<=30).length,soon60:certs.filter(c=>certificateDaysLeft(c.expires_on)>=0&&certificateDaysLeft(c.expires_on)<=60).length};

 const hoursWeekStart=isoMonday(hoursWeekDay);
 const hoursWeekEnd=isoSunday(hoursWeekStart);
 const hoursStart=hoursPeriod==='week'?hoursWeekStart:month+'-01';
 const hoursEnd=hoursPeriod==='week'?hoursWeekEnd:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 // Query the selected period directly: the admin landing page is intentionally limited to recent rows.
 useEffect(()=>{
  if(tab!=='hours')return;
  let cancelled=false;
  const getHours=async()=>{
   setHoursLoading(true);setHoursError('');setHoursPeriodEntries([]);
   const db=browserClient();const all:Entry[]=[];
   for(let offset=0;offset<50000;offset+=1000){
    const {data,error}=await db.from('time_entries').select('id,user_id,project_id,work_date,start_minute,end_minute,break_minutes,hours,category,description,work_order_id,deleted_at').eq('org_id',orgId).is('deleted_at',null).gte('work_date',hoursStart).lte('work_date',hoursEnd).order('work_date',{ascending:true}).order('id',{ascending:true}).range(offset,offset+999);
    if(cancelled)return;
    if(error){setHoursError('Ошибка загрузки часов: '+error.message);setHoursLoading(false);return}
    all.push(...(data||[]));
    if((data||[]).length<1000){setHoursPeriodEntries(all);setHoursLoading(false);return}
   }
   if(!cancelled){setHoursError('Слишком много записей за период. Не все данные загружены; экспорт и утверждение недоступны.');setHoursLoading(false)}
  };
  void getHours();return()=>{cancelled=true};
 },[tab,orgId,hoursStart,hoursEnd]);
 const hoursScopedEntries=hoursPeriodEntries.filter(e=>reportProject==='all'||e.project_id===reportProject);
 const hoursStaff=staff.filter(x=>x.status==='active'||hoursScopedEntries.some(e=>e.user_id===x.user_id));
 const hoursRows=hoursStaff.filter(x=>reportProject==='all'||hoursScopedEntries.some(e=>e.user_id===x.user_id)).map(person=>{
  const ee=hoursScopedEntries.filter(e=>e.user_id===person.user_id);
  const regular=ee.filter(e=>e.category==='regular').reduce((v,e)=>v+Number(e.hours),0);
  const overtime=ee.filter(e=>e.category==='overtime').reduce((v,e)=>v+Number(e.hours),0);
  const ob=ee.filter(e=>e.category==='ob').reduce((v,e)=>v+Number(e.hours),0);
  return {...person,regular,overtime,ob,total:regular+overtime+ob};
 });
 const hoursExportHeaders=['Дата','Сотрудник','Объект','Код проекта','Начало','Конец','Перерыв (мин)','Часы','Тип','Описание'];
 const hoursExportRecords=hoursScopedEntries.map(e=>[e.work_date,name(e.user_id),site(e.project_id)?.name||'',site(e.project_id)?.project_code||'',asClock(e.start_minute),asClock(e.end_minute),Number(e.break_minutes),Number(e.hours),e.category,e.description||'']);
 const hoursPeriodLabel=hoursPeriod==='week'?`v.${isoWeekNumber(new Date(hoursWeekStart+'T12:00:00Z'))} / ${isoWeekYear(hoursWeekStart)} (${hoursWeekStart} — ${hoursWeekEnd})`:month;
 const hoursDayRecords=hoursScopedEntries.filter(e=>e.work_date===hoursSelectedDay);
 const hoursDays=Array.from({length:7},(_,i)=>{const d=new Date(hoursWeekStart+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)});
  const filtered=entries.filter(e=>e.work_date>=from&&e.work_date<=to&&(filter==='all'||e.user_id===filter));
 const total=filtered.reduce((s,e)=>s+Number(e.hours),0);
 const monthlyStaff=staff.filter(x=>x.status==='active' && (reportProject==='all'||assignments.some(a=>a.project_id===reportProject&&a.user_id===x.user_id)));
 const monthlyRows=monthlyStaff.map(person=>{
  const ee=entries.filter(e=>e.user_id===person.user_id&&e.work_date.startsWith(month)&&(reportProject==='all'||e.project_id===reportProject));
  const regular=ee.filter(e=>e.category==='regular').reduce((v,e)=>v+Number(e.hours),0);
  const overtime=ee.filter(e=>e.category==='overtime').reduce((v,e)=>v+Number(e.hours),0);
  const ob=ee.filter(e=>e.category==='ob').reduce((v,e)=>v+Number(e.hours),0);
  return {...person,regular,overtime,ob,total:regular+overtime+ob};
 });
 async function changePayroll(userId:string,status:'open'|'approved'){
  const monthStart=month+'-01';const {data,error}=await browserClient().from('payroll_months').upsert({org_id:orgId,user_id:userId,month_start:monthStart,status},{onConflict:'org_id,user_id,month_start'}).select('org_id,user_id,month_start,status,approved_at').single();
  if(error){setMsg(error.message);return}setPayroll(old=>[...old.filter(x=>!(x.user_id===userId&&x.month_start===monthStart)),data]);setMsg(status==='approved'?'Месяц утверждён и заблокирован':'Месяц повторно открыт');
 }
 const isApproved=(userId:string)=>payroll.some(p=>p.user_id===userId&&p.month_start===month+'-01'&&p.status==='approved');
 // v0.19: предварительный контроль табелей по загруженным данным; это не серверная сверка полноты.
 const attentionToday=new Date().toLocaleDateString('en-CA');
 const attentionDays=Array.from({length:new Date(Number(attentionMonth.slice(0,4)),Number(attentionMonth.slice(5,7)),0).getDate()},(_,i)=>attentionMonth+'-'+String(i+1).padStart(2,'0')).filter(d=>d<attentionToday&&![0,6].includes(new Date(d+'T12:00:00').getDay()));
 const attentionRows=staff.filter(u=>u.status==='active'&&u.role!=='admin'&&attentionStaff===u.user_id).flatMap(u=>attentionDays.filter(d=>{
  const startsBefore=absences.some(a=>a.user_id===u.user_id&&a.start_date<=d&&a.end_date>=d&&['approved','reported'].includes(a.status));
  const scheduled=shifts.some(x=>x.user_id===u.user_id&&x.work_date===d);
  const assigned=assignments.some(a=>a.user_id===u.user_id&&sites.some(p=>p.id===a.project_id&&!p.archived_at));
  return !startsBefore&&(scheduled||assigned)&&!entries.some(e=>e.user_id===u.user_id&&e.work_date===d);
 }).map(d=>({user_id:u.user_id,display_name:u.display_name,day:d,shift:shifts.some(x=>x.user_id===u.user_id&&x.work_date===d)})));
 const attentionExport=()=>{if(!attentionStaff){setMsg('Сначала выбери сотрудника');return}exportXlsx('StandEL_tabeller_'+attentionMonth,['Сотрудник','Дата','Основание','Статус'],attentionRows.map(r=>[r.display_name,r.day,r.shift?'Запланирована смена':'Назначен объект','Нет записи в загруженных данных']));}
 const attentionGrouped=staff.filter(u=>u.status==='active'&&u.role!=='admin'&&attentionStaff===u.user_id).map(u=>({...u,days:attentionRows.filter(r=>r.user_id===u.user_id).map(r=>r.day)})).filter(u=>u.days.length>0);
 function reminderText(person:{display_name:string,days:string[]}){
  return `Здравствуйте, ${person.display_name}! Пожалуйста, проверьте рабочие часы в StandEL Time за ${attentionMonth}. В предварительном контроле нет записей за даты: ${person.days.join(', ')}. Если это отпуск, больничный, выходной или изменения графика, сообщите администратору. Проверить часы: https://time.standel.se/employee`;
 }
 async function copyReminder(person:{display_name:string,days:string[]}){
  try{await navigator.clipboard.writeText(reminderText(person));setMsg('Текст напоминания скопирован для '+person.display_name+'. Сообщение не отправлено.');}
  catch{setMsg('Не удалось скопировать текст. Разреши доступ к буферу обмена для сайта.');}
 }

 const absenceLabel=(kind:string)=>({vacation:'Отпуск',sick:'Больничный',no_show:'Невыход на работу',personal:'Личные обстоятельства'} as Record<string,string>)[kind]||kind;
 const calendarRows=absences.filter(x=>x.start_date<=calendarMonth+'-31'&&x.end_date>=calendarMonth+'-01'&&x.status!=='rejected'&&(absenceFilter==='all'||x.kind===absenceFilter));
 const dayAbsences=calendarRows.filter(a=>a.start_date<=selectedDay&&a.end_date>=selectedDay);
 const calendarHeaders=['Дата','Сотрудник','Причина','Статус','Начало','Окончание'];
 const calendarExportRows=(records:Absence[],day?:string)=>(records.map(a=>[day||'',name(a.user_id),absenceLabel(a.kind),a.status,a.start_date,a.end_date]));
 function exportCalendarDay(type:'xlsx'|'pdf'){
  const rows=calendarExportRows(dayAbsences,selectedDay);
  if(type==='xlsx')downloadData('StandEL_otsutstviya_'+selectedDay,calendarHeaders,rows);
  else printData('StandEL · Отсутствующие '+selectedDay,calendarHeaders,rows);
 }
 function exportCertificates(type:'xlsx'|'pdf'){
  const headers=['Сотрудник','Вид сертификата','Действителен до','Статус'];
  const rows=filteredCertificates.map(c=>[name(c.user_id),c.kind,c.expires_on,certificateStatusText(c)]);
  if(type==='xlsx')downloadData('StandEL_certificates',headers,rows);
  else printData('StandEL · Сертификаты сотрудников',headers,rows);
 }
 function downloadData(filename:string,head:string[],rows:(string|number)[][]){exportXlsx(filename,head,rows)}
 function exportActive(type:'xlsx'|'pdf'){
  let heading='StandEL '+tab;let columns:string[]=[];let records:(string|number)[][]=[];
  if(tab==='hours'){heading='Часы работников '+month;columns=['Сотрудник','Обычные','Övertid','OB','Итого','Статус'];records=monthlyRows.map(x=>[x.display_name,x.regular,x.overtime,x.ob,x.total,isApproved(x.user_id)?'approved':'open'])}
  else if(tab==='attention'){heading='Контроль табеля '+attentionMonth;columns=['Дата','Сотрудник','Основание'];records=attentionRows.map(r=>[r.day,r.display_name,t(r.shift?'Есть смена в графике':'Есть назначение на объект')])}
  else if(tab==='overview'){heading='Учёт часов '+from+' — '+to;columns=['Дата','Сотрудник','Объект','Часы','Категория','Описание'];records=filtered.map(e=>[e.work_date,name(e.user_id),site(e.project_id)?.name||'',Number(e.hours),e.category,e.description])}
  else if(tab==='workers'){columns=['Сотрудник','Роль','Статус','Бригадир','Назначенные объекты','Arbetsorder','Material','ÄTA'];records=staff.map(x=>[x.display_name,x.role,x.status,x.supervisor_id?name(x.supervisor_id):'',assignments.filter(a=>a.user_id===x.user_id).map(a=>site(a.project_id)?.name||'').join(', '),featureEnabled(x.user_id,'orders')?'да':'нет',featureEnabled(x.user_id,'materials')?'да':'нет',featureEnabled(x.user_id,'ata')?'да':'нет'])}
  else if(tab==='projects'){columns=['Объект','Код','Заказчик','Адрес','Город','Статус','Сотрудники'];records=sites.map(p=>[p.name,p.project_code||'',p.client_name||'',p.site_address||'',p.site_city||'',p.archived_at?'Архив':'Активен',assignments.filter(a=>a.project_id===p.id).map(a=>name(a.user_id)).join(', ')])}
  else if(tab==='calendar'||tab==='absences'){heading='Отсутствия '+(tab==='calendar'?calendarMonth:'');columns=['Сотрудник','С','По','Причина','Статус'];records=(tab==='calendar'?calendarRows:absences).map(a=>[name(a.user_id),a.start_date,a.end_date,a.kind,a.status])}
  else if(tab==='orders'){columns=['Номер','Объект','Название','Статус','Приоритет','Срок'];records=orders.filter(o=>orderFilter==='all'||o.project_id===orderFilter).map(o=>[o.order_no,site(o.project_id)?.name||'',o.title,o.status,o.priority,o.due_on||''])}
  else if(tab==='planning'){columns=['Дата','Сотрудник','Объект','Начало','Окончание'];records=shifts.map(s=>[s.work_date,name(s.user_id),site(s.project_id)?.name||'',asClock(s.start_minute),asClock(s.end_minute)])}
  else if(tab==='documents'){columns=['Сотрудник','Тип сертификата','Годен до'];records=certs.map(c=>[name(c.user_id),c.kind,c.expires_on])}
  else if(tab==='audit'){columns=['Дата','Пользователь','Сущность','Действие','Было','Стало'];records=initial.audit.map(a=>[a.created_at,a.actor_id?name(a.actor_id):'',a.entity,a.action,JSON.stringify(a.before_data||{}),JSON.stringify(a.after_data||{})])}
  else if(tab==='operations'){columns=['Тип','Дата','Объект','Сотрудник','Содержание','Количество/часы'];records=[...operations.materials.map(m=>['Material',m.work_date,site(m.project_id)?.name||'',name(m.user_id),m.item_name+' ('+m.unit+')',Number(m.quantity)]),...operations.diaries.map(d=>['Dagbok',d.work_date,site(d.project_id)?.name||'',name(d.user_id),d.description,'']),...operations.atas.map(a=>['ÄTA','',site(a.project_id)?.name||'',name(a.requested_by),a.title+' / '+a.status,Number(a.proposed_hours)])]}
  else{columns=['Раздел'];records=[['Для этого раздела нет отдельных записей для экспорта']]}
  if(tab==='attention'&&!attentionStaff){setMsg('Сначала выбери конкретного сотрудника для контроля табеля');return}
  if(type==='xlsx')exportXlsx('StandEL_'+tab,columns,records);else printData(heading,columns,records);
 }
 function printData(title:string,headers:string[],rows:(string|number)[][]){const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));const w=window.open('','_blank');if(!w){setMsg('Разреши всплывающие окна для PDF');return}w.document.write('<!doctype html><html lang="ru"><meta charset="utf-8"><title>'+esc(title)+'</title><style>body{font-family:Arial;padding:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:7px;text-align:left}h1{color:#173854}@media print{button{display:none}}</style><h1>'+esc(title)+'</h1><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table><p><button onclick="window.print()"><T text={"Сохранить как PDF / Печать"}/></button></p></html>');w.document.close();w.focus();}
 async function setAssignment(projectId:string,userId:string,checked:boolean){
  setMsg('');
  if(!projectId||!userId)return;
  const key=projectId+':'+userId;
  if(assignmentBusy)return;
  const project=sites.find(p=>p.id===projectId);
  const worker=staff.find(p=>p.user_id===userId);
  if(!project||!worker){setMsg('Не найден объект или сотрудник. Обновите страницу.');return}
  if(checked&&(project.archived_at||worker.status!=='active'||worker.role==='admin')){setMsg('Можно назначать только активных работников на действующие объекты.');return}
  if(checked&&assignments.some(a=>a.project_id===projectId&&a.user_id===userId))return;
  if(!checked&&!window.confirm(`Снять сотрудника «${worker.display_name}» с объекта «${project.name}»? Ранее записанные часы сохранятся.`))return;
  setAssignmentBusy(key);
  try{
   const db=browserClient();
   if(checked){
    const {error}=await db.from('project_assignments').insert({org_id:orgId,project_id:projectId,user_id:userId});
    if(error&&error.code!=='23505'){setMsg('Ошибка назначения: '+error.message);return}
    setAssignments(old=>old.some(x=>x.project_id===projectId&&x.user_id===userId)?old:[...old,{project_id:projectId,user_id:userId}]);
    setProjectWorkerToAdd(old=>({...old,[projectId]:''}));
    setMsg(`Сотрудник «${worker.display_name}» добавлен на объект «${project.name}».`);
   }else{
    const {error}=await db.from('project_assignments').delete().eq('org_id',orgId).eq('project_id',projectId).eq('user_id',userId);
    if(error){setMsg('Ошибка снятия с объекта: '+error.message);return}
    setAssignments(old=>old.filter(x=>!(x.project_id===projectId&&x.user_id===userId)));
    setMsg(`Сотрудник «${worker.display_name}» снят с объекта «${project.name}». История часов сохранена.`);
   }
  }finally{setAssignmentBusy(null)}
 }

 async function addAdminAbsence(){if(!absenceUser||absenceEnd<absenceStart){setMsg('Выбери сотрудника и корректные даты');return}const {data,error}=await browserClient().from('absences').insert({org_id:orgId,user_id:absenceUser,start_date:absenceStart,end_date:absenceEnd,kind:absenceKindNew,status:absenceKindNew==='sick'?'reported':'approved'}).select('id,user_id,start_date,end_date,kind,status').single();if(error)setMsg(error.message);else{setAbsences(old=>[data,...old]);setMsg('Отсутствие зарегистрировано')}}
 async function renameProject(p:Project){const next=prompt('Название объекта',p.name);if(next===null||!next.trim())return;const {error}=await browserClient().from('projects').update({name:next.trim()}).eq('id',p.id).eq('org_id',orgId);if(error)setMsg(error.message);else setSites(old=>old.map(x=>x.id===p.id?{...x,name:next.trim()}:x))}

 async function addProject(){setMsg('');if(!newName.trim()){setMsg('Укажи название объекта');return}const db=browserClient();const {data,error}=await db.from('projects').insert({org_id:orgId,name:newName.trim(),project_code:newCode.trim()||null,client_name:newClient.trim()||null,site_address:newAddress.trim()||null,site_city:newCity.trim()||null,color:newColor}).select('id,name,project_code,client_name,site_address,site_city,color,archived_at').single();if(error)setMsg(error.message);else{setSites(old=>[...old,data]);setNewName('');setNewCode('');setNewClient('');setNewAddress('');setNewCity('');setMsg('Объект добавлен')}}
 async function editProjectDetails(p:Project){const client=prompt('Заказчик',p.client_name||'');if(client===null)return;const address=prompt('Адрес объекта',p.site_address||'');if(address===null)return;const city=prompt('Город объекта',p.site_city||'');if(city===null)return;const values={client_name:client.trim()||null,site_address:address.trim()||null,site_city:city.trim()||null};const {error}=await browserClient().from('projects').update(values).eq('id',p.id).eq('org_id',orgId);if(error){setMsg(error.message);return}setSites(old=>old.map(x=>x.id===p.id?{...x,...values}:x));setMsg('Данные объекта сохранены')}
 async function archiveProject(p:Project){
  const archiving=!p.archived_at;
  if(!confirm(archiving?`Переместить объект «${p.name}» в архив? История часов, документы и назначения сохранятся. Сотрудники не смогут выбрать его для новых часов.`:`Восстановить объект «${p.name}» в список действующих?`))return;
  const value=archiving?new Date().toISOString():null;
  const {data,error}=await browserClient().from('projects').update({archived_at:value}).eq('id',p.id).eq('org_id',orgId).select('archived_at').single();
  if(error||!data){setMsg(error?.message||'Не удалось изменить статус объекта');return}
  setSites(old=>old.map(x=>x.id===p.id?{...x,archived_at:data.archived_at}:x));
  setMsg(archiving?'Объект перемещён в архив. История сохранена.':'Объект восстановлен из архива');
 }
 async function assign(){const db=browserClient();const {data,error}=await db.from('project_assignments').insert({org_id:orgId,user_id:selectedUser,project_id:selectedProject}).select().single();if(error)setMsg(error.message);else{setAssignments(old=>[...old,data]);setMsg('Объект назначен')}}
 async function addShift(){const db=browserClient();const {data,error}=await db.from('shifts').insert({org_id:orgId,user_id:selectedUser,project_id:selectedProject,work_date:shiftDate,start_minute:minutes(shiftStart),end_minute:minutes(shiftEnd)}).select().single();if(error)setMsg(error.message);else setShifts(old=>[data,...old])}
 async function addCertificate(){const db=browserClient();const {data,error}=await db.from('certificates').insert({org_id:orgId,user_id:selectedUser,kind:certKind,expires_on:certExpiry}).select().single();if(error)setMsg(error.message);else setCerts(old=>[data,...old])}
 async function approve(a:Absence,value:'approved'|'rejected'){const db=browserClient();const {error}=await db.from('absences').update({status:value,decided_at:new Date().toISOString()}).eq('id',a.id);if(error)setMsg(error.message);else setAbsences(old=>old.map(x=>x.id===a.id?{...x,status:value}:x))}
 async function loadInvites(){
  setInvitesLoading(true);
  try{const r=await fetch('/api/admin/invitations',{cache:'no-store'});const result=await r.json();
   if(!r.ok)throw new Error(result.error||'Ошибка загрузки приглашений');
   setPendingInvites(result.invitations||[]);
  }catch(e){setMsg(e instanceof Error?e.message:'Ошибка загрузки приглашений')}
  finally{setInvitesLoading(false)}
 }
 useEffect(()=>{if(tab==='invite')void loadInvites()},[tab]);
 async function invite(){
  setMsg('');setInvitesBusy(true);
  try{const r=await fetch('/api/admin/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employeeName,recipient,channel,role:invRole})});const result=await r.json();setMsg(r.ok?'Приглашение отправлено на '+result.recipient:result.error||'Ошибка');if(r.ok)await loadInvites()}
  catch{setMsg('Ошибка сети при отправке приглашения')}
  finally{setInvitesBusy(false)}
 }
 async function resendInvite(row:PendingInvite){
  if(!confirm(`Отправить новое приглашение для ${row.employee_name} на ${row.recipient}? Предыдущая ссылка перестанет работать.`))return;
  setMsg('');setInvitesBusy(true);
  try{const r=await fetch('/api/admin/invitations',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({invitationId:row.id})});const result=await r.json();
   setMsg(r.ok?`Приглашение повторно отправлено на ${result.recipient}. Новая ссылка действует 48 часов.`:result.error||'Ошибка повторной отправки');
   await loadInvites();
  }catch{setMsg('Ошибка сети при повторной отправке приглашения')}
  finally{setInvitesBusy(false)}
 }
 async function addOrder(){
  setMsg('');if(!orderProject||!orderNo.trim()||orderTitle.trim().length<3){setMsg('Заполни объект, номер и название задания.');return}
  const db=browserClient();const {data,error}=await db.from('work_orders').insert({org_id:orgId,project_id:orderProject,order_no:orderNo.trim(),title:orderTitle.trim(),description:orderDescription.trim(),priority:orderPriority,due_on:orderDue||null,status:'open',created_by:(await db.auth.getUser()).data.user?.id}).select('id,project_id,order_no,title,description,priority,status,due_on,created_at').single();
  if(error||!data){setMsg(error?.message||'Ошибка создания');return}
  setOrders(old=>[data,...old]);setOrderNo('');setOrderTitle('');setOrderDescription('');setOrderDue('');setMsg('Задание создано. Назначаю сотрудников…');
  if(orderWorkers.length){const {data:rows,error:assignError}=await db.from('work_order_assignees').insert(orderWorkers.map(user_id=>({org_id:orgId,work_order_id:data.id,user_id}))).select('work_order_id,user_id');if(assignError)setMsg('Задание сохранено, но назначение не завершено: '+assignError.message);else {setOrderAssignees(old=>[...old,...(rows||[])]);setMsg('Задание создано и назначено')}}
  setOrderWorkers([]);
 }
 async function updateOrderStatus(o:Order,next:string){const db=browserClient();const {error}=await db.rpc('set_work_order_status',{p_order:o.id,p_status:next});if(error){setMsg(error.message);return}setOrders(old=>old.map(x=>x.id===o.id?{...x,status:next}:x));setMsg('Статус задания обновлён')}
 async function assignOrderEmployee(o:Order,userId:string){if(!userId||orderAssignees.some(a=>a.work_order_id===o.id&&a.user_id===userId))return;const db=browserClient();const {data,error}=await db.from('work_order_assignees').insert({org_id:orgId,work_order_id:o.id,user_id:userId}).select('work_order_id,user_id').single();if(error)setMsg(error.message);else{setOrderAssignees(old=>[...old,data]);setMsg('Сотрудник назначен')}}
 async function unassignOrderEmployee(o:Order,userId:string){if(!confirm('Убрать сотрудника из задания?'))return;const db=browserClient();const {error}=await db.from('work_order_assignees').delete().eq('work_order_id',o.id).eq('user_id',userId);if(error)setMsg(error.message);else setOrderAssignees(old=>old.filter(a=>!(a.work_order_id===o.id&&a.user_id===userId)))}
 function exportCsv(){const header=['Дата','Работник','Объект','Arbetsorder','Начало','Окончание','Перерыв','Часы','Категория','Описание'];const rows=filtered.map(e=>[e.work_date,name(e.user_id),site(e.project_id)?.name||'',orders.find(o=>o.id===e.work_order_id)?.order_no||'',asClock(e.start_minute),asClock(e.end_minute),e.break_minutes,Number(e.hours),e.category,e.description]);exportXlsx('StandEL_'+from+'_'+to,header,rows)}

 return <><h1>StandEL Time</h1>
 {(tab==='overview'||tab==='workers')&&<ToolBreakageAlerts orgId={orgId} staff={staff}/> }
 {tab==='overview'&&<AdminAbsenceNotices orgId={orgId} staff={staff} openAbsences={()=>setTab('absences')}/>}
 <div className="admin-section-menu">
  <select aria-label={t('Выберите раздел')} value={tab} onChange={e=>{setTab(e.target.value as typeof tab);setMsg('')}}>
   <option value="overview">{t('Главная')}</option>
   <option value="workers">{t('Сотрудники')}</option>
   <option value="projects">{t('Объекты')}</option>
   <option value="hours">{t('Часы работников')}</option>
   <option value="business">StandEL Business · {t('Финансы объектов')}</option>
   <option value="attention">{t('Контроль табелей')}</option>
   <option value="personal">{t('Личные данные')}</option>
   <option value="calendar">{t('Календарь')}</option>
   <option value="planning">{t('Графики')}</option>
   <option value="absences">{t('Отсутствия')}</option>
   <option value="documents"><T text={"ID06 / сертификаты"}/></option>
   <option value="orders">Arbetsorder</option>
   <option value="operations">Material / Dagbok / ÄTA</option>
   <option value="invite">{t('Приглашения')}</option>
   <option value="audit">{t('История изменений')}</option>
  </select>
 </div>
 {tab!=='business'&&<div className="navbuttons"><button className="secondary" onClick={()=>exportActive('xlsx')}><T text={"Скачать Excel (.xlsx) · текущая вкладка"}/></button><button className="secondary" onClick={()=>exportActive('pdf')}><T text={"PDF / Печать · текущая вкладка"}/></button></div>}{msg&&<div className="panel" role="status"><T text={msg}/></div>}
 {tab==='business'&&<BusinessFinance orgId={orgId}/>}
 {tab==='attention'&&<ReminderCenter/>}
 {tab==='attention'&&<div className="panel"><h2><T text={"Контроль незаполненных табелей · v0.21"}/></h2><p className="muted"><T text={"Предварительные сигналы: для прошедших рабочих дней без записанных часов. Учитываются назначенные смены или активные объекты, а также подтверждённые отсутствия. Выходные пропускаются. Это"}/> <strong><T text={"не доказательство невыхода"}/></strong><T text={": часы могут быть не загружены из-за ограничений выборки, а назначение на объект не означает обязательную смену каждый день."}/></p><div className="cols"><div><label><T text={"Месяц"}/></label><input type="month" value={attentionMonth} onChange={e=>setAttentionMonth(e.target.value)}/></div><div><label><T text={"Сотрудник"}/></label><select value={attentionStaff} onChange={e=>setAttentionStaff(e.target.value)}><option value=""><T text={"Выберите сотрудника"}/></option>{staff.filter(x=>x.status==='active'&&x.role!=='admin').map(x=><option key={x.user_id} value={x.user_id}>{x.display_name}</option>)}</select></div></div>{attentionStaff?<><div className="grid3"><div className="metric"><b>{attentionRows.length}</b><p><T text={"Потенциальных пропусков"}/></p></div><div className="metric"><b>{new Set(attentionRows.map(r=>r.user_id)).size}</b><p><T text={"Сотрудников для уточнения"}/></p></div><div className="metric"><b>{attentionRows.filter(r=>r.shift).length}</b><p><T text={"По плановым сменам"}/></p></div></div><button type="button" onClick={attentionExport}><T text={"Экспорт предварительного списка Excel (.xlsx)"}/></button><div className="table-scroll"><table><thead><tr><th><T text={"Дата"}/></th><th><T text={"Сотрудник"}/></th><th><T text={"Основание"}/></th></tr></thead><tbody>{attentionRows.map(r=><tr key={r.user_id+r.day}><td>{r.day}</td><td>{r.display_name}</td><td>{t(r.shift?'Есть смена в графике':'Есть назначение на объект')}</td></tr>)}</tbody></table></div>{attentionRows.length===0&&<p className="muted"><T text={"В загруженных данных возможных пропусков не обнаружено. Это не гарантирует полноту табеля."}/></p>}<h3><T text={"Подготовить напоминание сотруднику"}/></h3><p className="muted"><T text={"Кнопка только копирует текст. Отправку через email, SMS или мессенджер выполняет администратор вручную. Не отправляй напоминание без сверки графика и отсутствий."}/></p><div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Предварительно пропущено дней"}/></th><th><T text={"Действие"}/></th></tr></thead><tbody>{attentionGrouped.map(person=><tr key={person.user_id}><td>{person.display_name}</td><td>{person.days.length}</td><td><button type="button" className="secondary" onClick={()=>void copyReminder(person)}><T text={"Копировать напоминание"}/></button></td></tr>)}</tbody></table></div><p className="muted"><T text={"Автоматическая отправка уведомлений пока не подключена. Перед расчётом зарплаты сверяй данные с полным экспортом из базы."}/></p></>:<p className="muted" role="status"><T text={"Выбери конкретного работника, чтобы увидеть контроль табеля и доступные напоминания."}/></p>}</div>}
 {tab==='personal'&&<PersonalData orgId={orgId} userId={adminUserId} name={name(adminUserId)} avatarPath={avatarPath(adminUserId)}/>}
 {tab==='overview'&&<div className="panel business-entry"><div><h2>StandEL Business</h2><p className="muted">{t('Финансы объектов')}</p></div><button onClick={()=>setTab('business')}>{t('Открыть')}</button></div>}
 {tab==='overview'&&<AdminSmartDashboard orgId={orgId} staff={staff} sites={sites} certs={certs} openTab={next=>{setTab(next);setMsg('')}}/>}

 {tab==='audit'&&<div className="panel"><h2><T text={"История изменений часов и утверждений"}/></h2><p className="muted"><T text={"Чтение журнала аудита из Supabase. Полный журнал хранится на сервере; здесь показаны последние 300 событий."}/></p><div style={{overflowX:'auto'}}><table><thead><tr><th><T text={"Дата / время"}/></th><th><T text={"Кто"}/></th><th><T text={"Тип"}/></th><th><T text={"Действие"}/></th><th><T text={"Было"}/></th><th><T text={"Стало"}/></th></tr></thead><tbody>{initial.audit.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString('ru-RU')}</td><td>{a.actor_id?name(a.actor_id):t('Система')}</td><td>{a.entity}</td><td>{a.action}</td><td><code style={{fontSize:11,whiteSpace:'pre-wrap'}}>{a.before_data?JSON.stringify(a.before_data):'—'}</code></td><td><code style={{fontSize:11,whiteSpace:'pre-wrap'}}>{a.after_data?JSON.stringify(a.after_data):'—'}</code></td></tr>)}</tbody></table></div></div>}
 {tab==='hours'&&<div className="panel"><h2><T text={"Часы работников — список и календарь"}/></h2>
  <div className="navbuttons" role="group" aria-label={t("Вид отображения часов")}><button type="button" className={hoursView==='list'?'':'secondary'} onClick={()=>setHoursView('list')}><T text={"☷ Список"}/></button><button type="button" className={hoursView==='calendar'?'':'secondary'} onClick={()=>setHoursView('calendar')}><T text={"▦ Календарь"}/></button></div>
  <div className="cols"><div><label><T text={"Период"}/></label><select value={hoursPeriod} onChange={e=>{setHoursPeriod(e.target.value as 'month'|'week');setHoursSelectedDay('')}}><option value="month"><T text={"По месяцам"}/></option><option value="week"><T text={"По неделям (vecka)"}/></option></select></div><div><label>{t(hoursPeriod==='month'?'Месяц':'Дата внутри недели')}</label>{hoursPeriod==='month'?<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setHoursSelectedDay('')}}/>:<input type="date" value={hoursWeekDay} onChange={e=>{setHoursWeekDay(e.target.value);setHoursSelectedDay('')}}/>}</div></div>
  {hoursPeriod==='week'&&<div className="navbuttons"><button className="secondary" type="button" onClick={()=>{const d=new Date(hoursWeekStart+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-7);setHoursWeekDay(d.toISOString().slice(0,10));setHoursSelectedDay('')}}><T text={"← Прошлая неделя"}/></button><button className="secondary" type="button" onClick={()=>{const d=new Date(hoursWeekStart+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+7);setHoursWeekDay(d.toISOString().slice(0,10));setHoursSelectedDay('')}}><T text={"Следующая неделя →"}/></button></div>}
  <label><T text={"Объект"}/></label><select value={reportProject} onChange={e=>setReportProject(e.target.value)}><option value="all"><T text={"Все объекты"}/></option>{sites.map(p=><option key={p.id} value={p.id}>{p.name}{p.project_code?' · '+p.project_code:''}</option>)}</select>
  <p><b><T text={"Период:"}/> {hoursPeriodLabel}</b> · {hoursScopedEntries.length} <T text={"записей ·"}/> {hoursScopedEntries.reduce((sum,e)=>sum+Number(e.hours),0).toFixed(2)} <T text={"ч"}/></p>
  {hoursLoading&&<p className="muted" role="status"><T text={"Загружаем рабочие часы из Supabase…"}/></p>}
  {hoursError&&<p className="error" role="alert">{hoursError}</p>}
  <div className="navbuttons"><button disabled={hoursLoading||!!hoursError} onClick={()=>downloadData('StandEL_hours_'+hoursStart+'_'+hoursEnd,hoursExportHeaders,hoursExportRecords)}>Excel (.xlsx)</button><button className="secondary" disabled={hoursLoading||!!hoursError} onClick={()=>printData('StandEL · Часы работников '+hoursPeriodLabel,hoursExportHeaders,hoursExportRecords)}><T text={"PDF / Печать"}/></button></div>
  {!hoursLoading&&!hoursError&&hoursView==='list'&&<div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Обычные"}/></th><th>Övertid</th><th>OB</th><th><T text={"Итого"}/></th>{hoursPeriod==='month'&&<th><T text={"Утверждение месяца"}/></th>}</tr></thead><tbody>{hoursRows.map(x=><tr key={x.user_id}><td><Avatar userId={x.user_id} name={x.display_name} path={avatarPath(x.user_id)} size={28}/> {x.display_name}</td><td>{x.regular.toFixed(2)}</td><td>{x.overtime.toFixed(2)}</td><td>{x.ob.toFixed(2)}</td><td><b>{x.total.toFixed(2)}</b></td>{hoursPeriod==='month'&&<td><button className={isApproved(x.user_id)?'secondary':''} onClick={()=>void changePayroll(x.user_id,isApproved(x.user_id)?'open':'approved')}>{t(isApproved(x.user_id)?'Открыть месяц':'Утвердить месяц')}</button></td>}</tr>)}</tbody><tfoot><tr><th><T text={"Всего"}/></th>{(['regular','overtime','ob','total'] as const).map(k=><th key={k}>{hoursRows.reduce((n,x)=>n+x[k],0).toFixed(2)}</th>)}{hoursPeriod==='month'&&<th>—</th>}</tr></tfoot></table>{hoursRows.length===0&&<p className="muted"><T text={"Нет записей за выбранный период и объект."}/></p>}</div>}
  {!hoursLoading&&!hoursError&&hoursView==='calendar'&&<><p className="muted"><T text={"Нажми на дату, чтобы увидеть сотрудников, объекты и зарегистрированное время."}/></p>
   {hoursPeriod==='month'?<SwedishCalendar month={month} renderDay={(day,dayNumber)=>{const daily=hoursScopedEntries.filter(e=>e.work_date===day);return <button type="button" className={'calday '+(hoursSelectedDay===day?'selected':'')} onClick={()=>setHoursSelectedDay(day)}><strong>{dayNumber}</strong><small>{daily.length?`${new Set(daily.map(e=>e.user_id)).size} чел. · ${daily.reduce((sum,e)=>sum+Number(e.hours),0).toFixed(1)} ч`:'—'}</small></button>}}/>:<div className="hours-week-grid">{hoursDays.map((day,i)=>{const daily=hoursScopedEntries.filter(e=>e.work_date===day);return <button key={day} type="button" className={'hours-week-day '+(hoursSelectedDay===day?'selected':'')} onClick={()=>setHoursSelectedDay(day)}><b>{['Mån','Tis','Ons','Tor','Fre','Lör','Sön'][i]}</b><span>{day.slice(5)}</span><small>{new Set(daily.map(e=>e.user_id)).size} <T text={"чел."}/></small><strong>{daily.reduce((sum,e)=>sum+Number(e.hours),0).toFixed(1)} <T text={"ч"}/></strong></button>})}</div>}
   {hoursSelectedDay&&hoursSelectedDay>=hoursStart&&hoursSelectedDay<=hoursEnd&&<div className="hours-day-detail"><h3><T text={"Записи за"}/> {hoursSelectedDay}</h3>{hoursDayRecords.length?<div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Объект"}/></th><th><T text={"Время"}/></th><th><T text={"Перерыв"}/></th><th><T text={"Часы"}/></th><th><T text={"Тип"}/></th><th><T text={"Описание"}/></th></tr></thead><tbody>{hoursDayRecords.map(e=><tr key={e.id}><td>{name(e.user_id)}</td><td>{site(e.project_id)?.name||'—'}</td><td>{asClock(e.start_minute)}–{asClock(e.end_minute)}</td><td>{e.break_minutes} <T text={"мин"}/></td><td>{Number(e.hours).toFixed(2)}</td><td>{e.category}</td><td>{e.description||'—'}</td></tr>)}</tbody></table></div>:<p className="muted"><T text={"В этот день нет зарегистрированных часов."}/></p>}</div>}</>}
  <p className="muted"><T text={"Недели по ISO 8601: понедельник — воскресенье. Утверждение табеля доступно только в месячном режиме и закрывает весь месяц сотрудника по всем объектам. Экспорт включает записи выбранного периода."}/></p>
 </div>}
 {tab==='workers'&&<div className="panel"><h2><T text={"Работники · роли и доступ"}/></h2><p className="muted"><T text={"Архивирование блокирует доступ к рабочему кабинету, сохраняя табели, сертификаты и историю. Удаление доступно только для архивной записи без связанных данных; аккаунт в Supabase Auth при этом остаётся."}/></p><div className="navbuttons"><button type="button" className={workerView==='active'?'':'secondary'} onClick={()=>setWorkerView('active')}><T text={"Действующие ("}/>{staff.filter(x=>x.status==='active').length})</button><button type="button" className={workerView==='archived'?'':'secondary'} onClick={()=>setWorkerView('archived')}><T text={"Архив ("}/>{staff.filter(x=>x.status==='archived').length})</button></div><p className="muted"><T text={"У сотрудника на главной странице находятся учёт часов и календарь; в личных данных — инструмент. Дополнительные разделы включаются индивидуально."}/></p>{staff.filter(x=>x.status===workerView).map(person=><div className="order-card" key={person.user_id}>
 <div className="worker-person"><Avatar userId={person.user_id} name={person.display_name} path={avatarPath(person.user_id)}/><b>{person.display_name} · {person.role}</b></div>
 <div className="navbuttons">{person.role!=='admin'&&<button type="button" className="secondary" onClick={()=>void changeWorkerStatus(person,workerView==='active'?'archived':'active')}>{t(workerView==='active'?'В архив':'Восстановить')}</button>}{workerView==='archived'&&person.role!=='admin'&&<button type="button" className="secondary" onClick={()=>void deleteWorker(person)}><T text={"Удалить из организации"}/></button>}</div>
 {workerView==='active'&&person.role!=='admin'&&<><label><T text={"Роль"}/></label><select value={person.role} onChange={e=>void changeRole(person.user_id,e.target.value as 'employee'|'foreman')}><option value="employee"><T text={"Работник"}/></option><option value="foreman"><T text={"Бригадир"}/></option></select></>}
 {workerView==='active'&&person.role==='employee'&&<><label><T text={"Назначенный бригадир"}/></label><select value={person.supervisor_id||''} onChange={e=>void changeSupervisor(person.user_id,e.target.value)}><option value=""><T text={"Без бригадира"}/></option>{staff.filter(x=>x.role==='foreman'&&x.status==='active').map(f=><option key={f.user_id} value={f.user_id}>{f.display_name}</option>)}</select><p><T text={"Дополнительные вкладки:"}/></p><div className="worker-choice">{([['orders','Arbetsorder'],['materials','Material'],['ata','ÄTA']] as const).map(([key,label])=><label className="checkrow" key={key}><input type="checkbox" checked={featureEnabled(person.user_id,key)} onChange={e=>void toggleFeature(person.user_id,key,e.target.checked)}/>{label}</label>)}</div></>}
 <div><h3><T text="Инструмент, выданный фирмой"/></h3>
 {issuedToolsLoading?<p className="muted"><T text="Загрузка…"/></p>:
  issuedTools.filter(x=>x.user_id===person.user_id).length?<div className="table-scroll"><table><thead><tr><th><T text="Название инструмента"/></th><th><T text="Серийный номер"/></th><th><T text="Состояние инструмента"/></th><th><T text="Действия"/></th></tr></thead><tbody>
  {issuedTools.filter(x=>x.user_id===person.user_id).map(x=><tr key={x.id}><td>{x.tool_name}</td><td>{x.serial_number}</td><td>{x.is_broken?<>✕ <T text="Сломан"/></>:<>✓ <T text="Исправен"/></>}</td><td><button type="button" className="secondary" onClick={()=>void deleteIssuedTool(x.id)}><T text="Удалить"/></button></td></tr>)}
  </tbody></table></div>:<p className="muted"><T text="Инструмент пока не добавлен."/></p>}
  {issuedToolsError&&<p className="error" role="alert">{issuedToolsError} <T text="Проверьте, что миграция 016 выполнена в Supabase."/></p>}
  </div>
 {workerView==='active'&&<><p className="muted"><T text={"Объекты, выбранные сотрудником:"}/></p><div className="worker-choice">{assignments.filter(a=>a.user_id===person.user_id).map(a=><span key={a.project_id} className="status-chip">{site(a.project_id)?.name||'Архивный объект'}</span>)}{!assignments.some(a=>a.user_id===person.user_id)&&<span className="muted"><T text={"Сотрудник пока не выбрал объект"}/></span>}</div></>}</div>)}{staff.filter(x=>x.status===workerView).length===0&&<p className="muted"><T text={"В этой категории сотрудников нет."}/></p>}</div>}
 {tab==='calendar'&&<div className="panel"><h2><T text={"Календарь отсутствий сотрудников"}/></h2><div className="cols"><div><label><T text={"Месяц"}/></label><input type="month" value={calendarMonth} onChange={e=>setCalendarMonth(e.target.value)}/></div><div><label><T text={"Тип"}/></label><select value={absenceFilter} onChange={e=>setAbsenceFilter(e.target.value)}><option value="all"><T text={"Все"}/></option><option value="vacation"><T text={"Отпуск"}/></option><option value="sick"><T text={"Болеет"}/></option><option value="no_show"><T text={"Невыход на работу"}/></option><option value="personal"><T text={"Другое"}/></option></select></div></div><SwedishCalendar month={calendarMonth} renderDay={(day, dayNumber) => {const daily=calendarRows.filter(a=>a.start_date<=day&&a.end_date>=day);return <button type="button" className={'calday '+(selectedDay===day?'selected':'')} onClick={()=>{setSelectedDay(day);setDayDialog(true)}} aria-label={'Показать отсутствующих '+day}><strong>{dayNumber}</strong><small>{daily.length?daily.length+' отсутств.':''}</small></button>}}/>{dayDialog&&<div className="standel-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDayDialog(false)}}><section className="standel-modal" role="dialog" aria-modal="true" aria-labelledby="absence-dialog-title"><div className="standel-modal-heading"><h2 id="absence-dialog-title"><T text={"Отсутствующие ·"}/> {selectedDay}</h2><button type="button" className="secondary" aria-label={t("Закрыть окно")} onClick={()=>setDayDialog(false)}>✕</button></div>{dayAbsences.length?<div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Причина"}/></th><th><T text={"Статус"}/></th></tr></thead><tbody>{dayAbsences.map(a=><tr key={a.id}><td>{name(a.user_id)}</td><td>{absenceLabel(a.kind)}</td><td>{a.status}</td></tr>)}</tbody></table></div>:<p><T text={"В выбранную дату зарегистрированных отсутствий нет."}/></p>}<div className="navbuttons"><button type="button" onClick={()=>exportCalendarDay('xlsx')}><T text={"Скачать Excel (.xlsx)"}/></button><button type="button" className="secondary" onClick={()=>exportCalendarDay('pdf')}><T text={"PDF / Печать"}/></button><button type="button" className="secondary" onClick={()=>setDayDialog(false)}><T text={"Закрыть"}/></button></div></section></div>}<h3><T text={"Зарегистрировать отсутствие"}/></h3><div className="cols"><div><label><T text={"Сотрудник"}/></label><select value={absenceUser} onChange={e=>setAbsenceUser(e.target.value)}><option value=""><T text={"Выбери сотрудника"}/></option>{staff.filter(x=>x.status==='active').map(x=><option key={x.user_id} value={x.user_id}>{x.display_name}</option>)}</select></div><div><label><T text={"Тип"}/></label><select value={absenceKindNew} onChange={e=>setAbsenceKindNew(e.target.value)}><option value="no_show"><T text={"Невыход на работу"}/></option><option value="sick"><T text={"Болеет"}/></option><option value="vacation"><T text={"Отпуск"}/></option><option value="personal"><T text={"Другое"}/></option></select></div></div><div className="cols"><div><label><T text={"С"}/></label><input type="date" value={absenceStart} onChange={e=>setAbsenceStart(e.target.value)}/></div><div><label><T text={"По"}/></label><input type="date" value={absenceEnd} onChange={e=>setAbsenceEnd(e.target.value)}/></div></div><button disabled={!absenceUser||absenceEnd<absenceStart} onClick={addAdminAbsence}><T text={"Зарегистрировать отсутствие"}/></button><h3><T text={"Сотрудники на"}/> {selectedDay}</h3>{calendarRows.filter(a=>a.start_date<=selectedDay&&a.end_date>=selectedDay).map(a=><p key={a.id}>{name(a.user_id)} · {absenceLabel(a.kind)} · {a.start_date} — {a.end_date}</p>)}<div className="navbuttons"><button onClick={()=>downloadData('StandEL_absences_'+calendarMonth,['Сотрудник','Начало','Конец','Тип','Статус'],calendarRows.map(a=>[name(a.user_id),a.start_date,a.end_date,a.kind,a.status]))}>Excel (.xlsx)</button><button className="secondary" onClick={()=>printData('StandEL · Отсутствия '+calendarMonth,['Сотрудник','Начало','Конец','Тип','Статус'],calendarRows.map(a=>[name(a.user_id),a.start_date,a.end_date,a.kind,a.status]))}><T text={"PDF / Печать"}/></button></div></div>}
 {tab==='orders'&&<>
 <div className="panel"><h2><T text={"Новый Arbetsorder"}/></h2><p className="muted"><T text={"Задание связано с одним объектом. Можно назначить сразу нескольких сотрудников, предварительно добавленных на этот объект."}/></p><label><T text={"Объект *"}/></label><select value={orderProject} onChange={e=>{setOrderProject(e.target.value);setOrderWorkers([])}}><option value=""><T text={"Выберите объект"}/></option>{sites.filter(p=>!p.archived_at).map(p=><option key={p.id} value={p.id}>{p.name} · {p.project_code}</option>)}</select>
 <div className="cols"><div><label><T text={"Номер задания *"}/></label><input placeholder="KTH-AO-001" value={orderNo} maxLength={50} onChange={e=>setOrderNo(e.target.value)}/></div><div><label><T text={"Название *"}/></label><input placeholder={t("Монтаж освещения")} value={orderTitle} maxLength={160} onChange={e=>setOrderTitle(e.target.value)}/></div></div>
 <label><T text={"Описание задания"}/></label><textarea value={orderDescription} onChange={e=>setOrderDescription(e.target.value)} maxLength={4000}/><div className="cols"><div><label><T text={"Приоритет"}/></label><select value={orderPriority} onChange={e=>setOrderPriority(e.target.value)}><option value="low"><T text={"Низкий"}/></option><option value="normal"><T text={"Обычный"}/></option><option value="high"><T text={"Срочный"}/></option></select></div><div><label><T text={"Срок выполнения"}/></label><input type="date" value={orderDue} onChange={e=>setOrderDue(e.target.value)}/></div></div>
 <label><T text={"Назначить электриков"}/></label><div className="worker-choice">{staff.filter(x=>x.status==='active'&&assignments.some(a=>a.project_id===orderProject&&a.user_id===x.user_id)).map(x=><label className="checkrow" key={x.user_id}><input type="checkbox" checked={orderWorkers.includes(x.user_id)} onChange={e=>setOrderWorkers(a=>e.target.checked?[...a,x.user_id]:a.filter(id=>id!==x.user_id))}/>{x.display_name}</label>)}{orderProject&&!assignments.some(a=>a.project_id===orderProject)&&<p className="muted"><T text={"Сначала назначьте работников на объект в разделе «Графики»."}/></p>}</div><button disabled={!orderProject||!orderNo.trim()||orderTitle.trim().length<3} onClick={addOrder}><T text={"Создать Arbetsorder"}/></button></div>
 <div className="panel"><h2><T text={"Все рабочие задания ("}/>{orders.length})</h2><label><T text={"Объект"}/></label><select value={orderFilter} onChange={e=>setOrderFilter(e.target.value)}><option value="all"><T text={"Все объекты"}/></option>{sites.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select>
 {orders.filter(o=>orderFilter==='all'||o.project_id===orderFilter).map(o=><div key={o.id} className="order-card" style={{borderLeft:`5px solid ${site(o.project_id)?.color||'#8ea1b5'}`}}><div className="order-header"><div><strong>{o.order_no} · {o.title}</strong><p className="muted">{site(o.project_id)?.name} · {o.priority} <T text={"· Срок:"}/> {o.due_on||'не указан'}</p></div><span className="status-chip">{o.status}</span></div><p>{o.description}</p><div className="order-team">{orderAssignees.filter(a=>a.work_order_id===o.id).map(a=><span key={a.user_id} className="worker-pill">{name(a.user_id)} <button aria-label={t("Убрать")} onClick={()=>unassignOrderEmployee(o,a.user_id)}>×</button></span>)}</div><label><T text={"Добавить электрика"}/></label><select defaultValue="" onChange={e=>{const v=e.target.value;if(v)void assignOrderEmployee(o,v);e.target.value=''}}><option value=""><T text={"Выберите сотрудника"}/></option>{staff.filter(x=>x.status==='active'&&assignments.some(a=>a.project_id===o.project_id&&a.user_id===x.user_id)&&!orderAssignees.some(a=>a.work_order_id===o.id&&a.user_id===x.user_id)).map(x=><option key={x.user_id} value={x.user_id}>{x.display_name}</option>)}</select><div className="navbuttons">{(o.status==='open'?['in_progress','cancelled']:o.status==='in_progress'?['done','cancelled']:o.status==='done'?['approved','in_progress']:o.status==='approved'?['in_progress']:[]).map(x=><button key={x} className="secondary" onClick={()=>updateOrderStatus(o,x)}>{t(x==='in_progress'?'В работу':x==='done'?'Завершить':x==='approved'?'Принять':'Отменить')}</button>)}</div></div>)}{orders.length===0&&<p className="muted"><T text={"Пока нет заданий"}/></p>}</div></>}
 {tab==='operations'&&<SiteOperations mode="admin" orgId={orgId} userId={adminUserId} sites={sites.filter(p=>!p.archived_at)} orders={orders} initial={operations}/>}
 {tab==='projects'&&<><div className="panel"><h2><T text={"Создать объект"}/></h2><div className="cols"><div><label><T text={"Название"}/></label><input value={newName} onChange={e=>setNewName(e.target.value)}/></div><div><label><T text={"Номер проекта"}/></label><input value={newCode} onChange={e=>setNewCode(e.target.value)}/></div></div><div className="cols"><div><label><T text={"Заказчик"}/></label><input value={newClient} onChange={e=>setNewClient(e.target.value)} placeholder={t("Например, Gullikssons El AB")}/></div><div><label><T text={"Город объекта"}/></label><input value={newCity} onChange={e=>setNewCity(e.target.value)} placeholder={t("Например, Stockholm")}/></div></div><label><T text={"Адрес объекта"}/></label><input value={newAddress} onChange={e=>setNewAddress(e.target.value)} placeholder={t("Улица, дом")}/><label><T text={"Цвет"}/></label><input type="color" value={newColor} onChange={e=>setNewColor(e.target.value)} style={{width:70}}/><p><button disabled={!newName.trim()} onClick={addProject}><T text={"Добавить объект"}/></button></p></div><div className="panel"><h2><T text={"Объекты"}/></h2><p className="muted"><T text={"Администратор может добавлять и убирать работников на каждом объекте. Ранее зарегистрированные часы сохраняются. Сотрудники также могут самостоятельно выбрать действующий объект. Нажмите «Обновить список», чтобы увидеть изменения."}/></p><button type="button" className="secondary" onClick={()=>void refreshProjectSelections()}><T text={"Обновить список сотрудников"}/></button>
 <div className="navbuttons" role="group" aria-label={t("Выбор списка объектов")}>
  <button type="button" className={projectView==='active'?'':'secondary'} onClick={()=>setProjectView('active')}><T text={"Действующие ("}/>{sites.filter(p=>!p.archived_at).length})</button>
  <button type="button" className={projectView==='archived'?'':'secondary'} onClick={()=>setProjectView('archived')}><T text={"Архив ("}/>{sites.filter(p=>!!p.archived_at).length})</button>
 </div>
 {sites.filter(p=>projectView==='active'?!p.archived_at:!!p.archived_at).map(p=>{
  const assignedWorkers=staff.filter(worker=>assignments.some(a=>a.project_id===p.id&&a.user_id===worker.user_id));
  const availableWorkers=staff.filter(worker=>worker.status==='active'&&!assignments.some(a=>a.project_id===p.id&&a.user_id===worker.user_id));
  return <div key={p.id} className="order-card" style={{borderLeft:`5px solid ${p.color}`,margin:'12px 0',padding:16}}>
   <div className="order-header"><div><h3 style={{margin:'0 0 5px'}}>{p.name}</h3><span className="muted"><T text={"Проект:"}/> {p.project_code||'без номера'}</span></div><span className="status-chip">{t(p.archived_at?'В архиве':'Действующий')}</span></div>
   <p className="muted"><T text={"Заказчик:"}/> {p.client_name||'—'} <T text={"· Город:"}/> {p.site_city||'—'} <T text={"· Адрес:"}/> {p.site_address||'—'}</p>
   <div className="navbuttons"><button className="secondary" onClick={()=>renameProject(p)}><T text={"Переименовать"}/></button><button className="secondary" onClick={()=>editProjectDetails(p)}><T text={"Заказчик / адрес"}/></button><button className="secondary" onClick={()=>archiveProject(p)}>{t(p.archived_at?'Восстановить':'В архив')}</button></div>
   <h4 style={{marginBottom:8}}><T text={"Работники на объекте ("}/>{assignedWorkers.length})</h4>
   {assignedWorkers.length===0&&<p className="muted"><T text={"Никто из сотрудников пока не выбрал объект."}/></p>}
   <div className="worker-choice">{assignedWorkers.map(worker=><div key={worker.user_id} className="checkrow" style={{justifyContent:'space-between',gap:12,alignItems:'center'}}><span><Avatar userId={worker.user_id} name={worker.display_name} path={avatarPath(worker.user_id)} size={28}/> {worker.display_name}{worker.status!=='active'?t('· неактивен'):''}</span><button type="button" className="secondary" disabled={!!assignmentBusy} onClick={()=>void setAssignment(p.id,worker.user_id,false)}><T text={"Убрать с объекта"}/></button></div>)}</div>
   {!p.archived_at&&<div style={{marginTop:14}}><label><T text={"Добавить работника на объект"}/></label><div className="navbuttons"><select value={projectWorkerToAdd[p.id]||''} onChange={e=>setProjectWorkerToAdd(old=>({...old,[p.id]:e.target.value}))}><option value=""><T text={"Выберите сотрудника"}/></option>{availableWorkers.filter(worker=>worker.role!=='admin').sort((a,b)=>a.display_name.localeCompare(b.display_name)).map(worker=><option key={worker.user_id} value={worker.user_id}>{worker.display_name}</option>)}</select><button type="button" disabled={!projectWorkerToAdd[p.id]||!!assignmentBusy} onClick={()=>void setAssignment(p.id,projectWorkerToAdd[p.id],true)}><T text={"Добавить на объект"}/></button></div>{availableWorkers.filter(worker=>worker.role!=='admin').length===0&&<p className="muted"><T text={"Все активные работники уже находятся на этом объекте."}/></p>}</div>}
   {p.archived_at&&<p className="muted"><T text={"Архивный объект: история выбора и часы сохранены. Новые сотрудники не могут выбирать этот объект."}/></p>}
  </div>;
 })}
 {sites.filter(p=>projectView==='active'?!p.archived_at:!!p.archived_at).length===0&&<p className="muted">{t(projectView==='active'?'Действующих объектов нет.':'Архив пока пуст.')}</p>}
 </div></>}
 {tab==='planning'&&<><div className="panel"><h2><T text={"Назначение и график"}/></h2><label><T text={"Сотрудник"}/></label><select value={selectedUser} onChange={e=>setSelectedUser(e.target.value)}><option value=""><T text={"Выберите"}/></option>{staff.map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select><label><T text={"Объект"}/></label><select value={selectedProject} onChange={e=>setSelectedProject(e.target.value)}><option value=""><T text={"Выберите"}/></option>{sites.filter(p=>!p.archived_at).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><p className="muted"><T text={"Для выбора объекта назначение администратора больше не требуется. Здесь можно планировать смены."}/></p><div className="cols"><div><label><T text={"Дата смены"}/></label><input type="date" value={shiftDate} onChange={e=>setShiftDate(e.target.value)}/></div><div><label><T text={"Время"}/></label><div className="cols"><input type="time" value={shiftStart} onChange={e=>setShiftStart(e.target.value)}/><input type="time" value={shiftEnd} onChange={e=>setShiftEnd(e.target.value)}/></div></div></div><button disabled={!selectedUser||!selectedProject||minutes(shiftEnd)<=minutes(shiftStart)} onClick={addShift}><T text={"Добавить смену"}/></button></div><div className="panel">{shifts.map(s=><p key={s.id}>{s.work_date} · {name(s.user_id)} · {site(s.project_id)?.name} · {asClock(s.start_minute)}–{asClock(s.end_minute)}</p>)}</div></>}
 {tab==='absences'&&<div className="panel"><h2><T text={"Отсутствия и заявки"}/></h2>{absences.map(a=><div key={a.id} className="panel"><Avatar userId={a.user_id} name={name(a.user_id)} path={avatarPath(a.user_id)} size={28}/> <b>{name(a.user_id)}</b> · {absenceLabel(a.kind)} · {a.start_date}—{a.end_date} · {a.status}{a.status==='pending'&&<p><button onClick={()=>approve(a,'approved')}><T text={"Одобрить"}/></button> <button className="secondary" onClick={()=>approve(a,'rejected')}><T text={"Отклонить"}/></button></p>}</div>)}</div>}
 {tab==='documents'&&<div className="panel"><h2><T text={"Контроль ID06 и сертификатов"}/></h2><p className="muted"><T text={"Сроки действия записей сертификатов StandEL. Предупреждения рассчитываются при открытии страницы; уведомления по email пока не отправляются автоматически."}/></p>
 <div className="cols"><div className="panel"><strong><T text={"Просрочены"}/></strong><h2>{certificateCounts.expired}</h2></div><div className="panel"><strong><T text={"Истекают в течение 30 дней"}/></strong><h2>{certificateCounts.soon30}</h2></div><div className="panel"><strong><T text={"Истекают в течение 60 дней"}/></strong><h2>{certificateCounts.soon60}</h2></div></div>
 <label htmlFor="cert-status-filter"><T text={"Показать сертификаты"}/></label><select id="cert-status-filter" value={certFilter} onChange={e=>setCertFilter(e.target.value as typeof certFilter)}><option value="all"><T text={"Все ("}/>{certs.length})</option><option value="expired"><T text={"Просроченные"}/></option><option value="soon30"><T text={"Истекают в ближайшие 30 дней"}/></option><option value="soon60"><T text={"Истекают в ближайшие 60 дней"}/></option><option value="valid"><T text={"Действуют более 60 дней"}/></option></select>
 <div className="navbuttons"><button type="button" onClick={()=>exportCertificates('xlsx')}><T text={"Скачать Excel (.xlsx)"}/></button><button type="button" className="secondary" onClick={()=>exportCertificates('pdf')}><T text={"PDF / Печать"}/></button></div>
 <div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Сертификат"}/></th><th><T text={"Действителен до"}/></th><th><T text={"Статус"}/></th></tr></thead><tbody>{filteredCertificates.map(c=><tr key={c.id}><td>{name(c.user_id)}</td><td>{c.kind}</td><td>{c.expires_on}</td><td><strong style={{color:certificateStatus(c)==='expired'?'#b42318':certificateStatus(c)==='valid'?'#176b43':'#975500'}}>{certificateStatusText(c)}</strong></td></tr>)}</tbody></table>{filteredCertificates.length===0&&<p className="muted"><T text={"По выбранному фильтру сертификатов нет."}/></p>}</div>
 <h3><T text={"Добавить сертификат с датой окончания"}/></h3><label><T text={"Сотрудник"}/></label><select value={selectedUser} onChange={e=>setSelectedUser(e.target.value)}><option value=""><T text={"Выберите"}/></option>{staff.map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select><label><T text={"Тип"}/></label><select value={certKind} onChange={e=>setCertKind(e.target.value)}>{['ID06','Lift','Fallskydd','SSG','Other'].map(x=><option key={x}>{x}</option>)}</select><label><T text={"Действителен до"}/></label><input type="date" value={certExpiry} onChange={e=>setCertExpiry(e.target.value)}/><button disabled={!selectedUser||!certExpiry} onClick={addCertificate}><T text={"Добавить"}/></button>
 <h3><T text={"Загруженные сотрудниками файлы сертификатов"}/></h3><p className="muted"><T text={"У загруженных файлов пока нет отдельного поля «Действителен до», поэтому они не включены в контроль сроков. Добавьте соответствующую запись сертификата выше."}/></p>{uploadedError&&<p className="error">{uploadedError} <T text={"— проверь миграцию 007"}/></p>}{!uploadedError&&uploadedCertificates.length===0&&<p className="muted"><T text={"Загруженных документов пока нет."}/></p>}<div className="table-scroll"><table><thead><tr><th><T text={"Сотрудник"}/></th><th><T text={"Название"}/></th><th><T text={"Файл"}/></th><th><T text={"Загружено"}/></th><th><T text={"Скачать"}/></th></tr></thead><tbody>{uploadedCertificates.map(doc=><tr key={doc.id}><td>{name(doc.user_id)}</td><td>{doc.label}</td><td>{doc.filename}</td><td>{new Date(doc.created_at).toLocaleDateString('ru-RU')}</td><td><button className="secondary" type="button" onClick={()=>void downloadUploadedCertificate(doc.storage_path,doc.filename)}><T text={"Скачать"}/></button></td></tr>)}</tbody></table></div></div>}
 {tab==='invite'&&<div className="panel"><h2><T text={"Пригласить сотрудника"}/></h2><p className="muted"><T text={"Вход доступен только после приглашения и подтверждения email или SMS. Одноразовая ссылка действует 48 часов."}/></p><label><T text={"Имя"}/></label><input value={employeeName} onChange={e=>setEmployeeName(e.target.value)}/><label><T text={"Канал"}/></label><select value={channel} onChange={e=>setChannel(e.target.value)}><option value="email">Email</option><option value="sms">SMS</option></select><label>{t(channel==='email'?'Email':'Телефон (+46...)')}</label><input value={recipient} onChange={e=>setRecipient(e.target.value)}/><label><T text={"Роль"}/></label><select value={invRole} onChange={e=>setInvRole(e.target.value)}><option value="employee"><T text={"Работник"}/></option><option value="foreman"><T text={"Бригадир"}/></option></select><button disabled={!employeeName||!recipient||invitesBusy} onClick={invite}><T text={"Отправить приглашение"}/></button>
 <h3>{t('Ожидающие приглашения')}</h3>
 <p className="muted">{t('Если человек не получил приглашение или ссылка истекла, отправьте новое. Старую ссылку использовать будет нельзя.')}</p>
 <button disabled={invitesLoading||invitesBusy} onClick={()=>void loadInvites()}>{t('Обновить список')}</button>
 {invitesLoading?<p>{t('Загрузка…')}</p>:pendingInvites.length===0?<p className="muted">{t('Нет ожидающих приглашений')}</p>:
 <div style={{overflowX:'auto'}}><table><thead><tr><th>{t('Имя')}</th><th>{t('Получатель')}</th><th>{t('Канал')}</th><th>{t('Ссылка действительна до')}</th><th>{t('Действие')}</th></tr></thead><tbody>
 {pendingInvites.map(row=><tr key={row.id}><td>{row.employee_name}</td><td>{row.recipient}</td><td>{row.channel==='sms'?'SMS':'Email'}</td><td>{new Date(row.expires_at).toLocaleString()}</td><td><button disabled={invitesBusy} onClick={()=>void resendInvite(row)}>{t('Отправить повторно')}</button></td></tr>)}
 </tbody></table></div>}
 </div>}
 </>
}
