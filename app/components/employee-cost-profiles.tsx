'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {browserClient} from '../../lib/supabase/browser';
import {useLanguage} from '../../lib/i18n';
import {calculateEmployeeCost,effectiveProfile,profileRate,employeeInputKeys,workbookExample,emptyEmployeeInputs,type EmployeeCostProfile,type EmployeeInputs,type EmployeeInputKey} from '../../lib/employee-cost';
import type {FinanceWorker,DatedWorkerMonth} from '../../lib/business-finance';
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'});
type Triple=[string,string,string];
const labels:Record<EmployeeInputKey,Triple>={
 gross_hour:['Зарплата брутто, SEK/ч','Bruttolön, SEK/h','Gross wage, SEK/h'],paid_hours:['Оплаченные часы / мес.','Betalda timmar / mån','Paid hours / month'],billable_hours:['Выставляемые часы / мес.','Debiterbara timmar / mån','Billable hours / month'],
 vacation_pct:['Отпускной резерв, %','Semesterreserv, %','Vacation reserve, %'],employer_pct:['Arbetsgivaravgifter, %','Arbetsgivaravgifter, %','Employer contributions, %'],pension_low_pct:['SAF-LO до порога, %','SAF-LO under gränsen, %','SAF-LO below threshold, %'],pension_high_pct:['SAF-LO выше порога, %','SAF-LO över gränsen, %','SAF-LO above threshold, %'],pension_threshold:['Порог пенсии, SEK/мес.','Pensionsgräns, SEK/mån','Pension threshold, SEK/month'],additional_pension_pct:['Дополнительная пенсия IN-SEF, %','Extra pension IN-SEF, %','Additional pension IN-SEF, %'],pension_tax_pct:['Налог на пенсионные расходы, %','Särskild löneskatt, %','Pension tax, %'],insurance_pct:['Прочие страховые премии, %','Övriga försäkringar, %','Other insurance, %'],
 extra_wages:['Доплаты / больничные, SEK/мес.','Tillägg / sjuklön, SEK/mån','Extra wages / sick pay, SEK/month'],housing:['Жильё, SEK/мес.','Boende, SEK/mån','Accommodation, SEK/month'],transport:['Транспорт, SEK/мес.','Transport, SEK/mån','Transport, SEK/month'],clothing_tools:['Одежда и инструмент, SEK/мес.','Kläder och verktyg, SEK/mån','Clothing and tools, SEK/month'],administration:['Администрация и прочее, SEK/мес.','Administration och övrigt, SEK/mån','Administration and other, SEK/month']
};
const groups:[Triple,EmployeeInputKey[]][]=[
 [['Зарплата и часы','Lön och timmar','Wage and hours'],['gross_hour','paid_hours','billable_hours','extra_wages']],
 [['Начисления и пенсия','Avgifter och pension','Contributions and pension'],['vacation_pct','employer_pct','pension_low_pct','pension_high_pct','pension_threshold','additional_pension_pct','pension_tax_pct','insurance_pct']],
 [['Ежемесячные расходы','Månadskostnader','Monthly expenses'],['housing','transport','clothing_tools','administration']]
];
const toStr=(v:number|null|undefined)=>v==null?'':String(v);
const asNumber=(v:string)=>v.trim()===''?null:Number(v);
export default function EmployeeCostProfiles({orgId,staff,profiles,legacy,onSaved,onBusy}:{orgId:string;staff:FinanceWorker[];profiles:EmployeeCostProfile[];legacy:DatedWorkerMonth[];onSaved:()=>void;onBusy:(busy:boolean)=>void}){
 const {language}=useLanguage();const L=(ru:string,sv:string,en:string)=>language==='sv'?sv:language==='en'?en:ru;
 const [worker,setWorker]=useState(''),[effective,setEffective]=useState(today),[mode,setMode]=useState<'manual'|'calculated'>('calculated');
 const [draft,setDraft]=useState<Record<EmployeeInputKey,string>>(()=>Object.fromEntries(employeeInputKeys.map(k=>[k,''])) as Record<EmployeeInputKey,string>);
 const [regular,setRegular]=useState(''),[overtime,setOvertime]=useState(''),[ob,setOb]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [template,setTemplate]=useState(false);
 const money=(v:number|null|undefined)=>v==null?'—':new Intl.NumberFormat('sv-SE',{maximumFractionDigits:2}).format(Number(v))+' kr';
 const inputs=Object.fromEntries(employeeInputKeys.map(k=>[k,asNumber(draft[k])])) as EmployeeInputs;
 const preview=calculateEmployeeCost(inputs);
 const profile=effectiveProfile(profiles,worker,effective);
 const old=legacy.filter(x=>x.user_id===worker&&x.month_start<=effective).sort((a,b)=>b.month_start.localeCompare(a.month_start))[0];
 function load(p?:EmployeeCostProfile,oldRate?:DatedWorkerMonth){
  setMode(p?.mode||(oldRate?'manual':'calculated'));setDraft(Object.fromEntries(employeeInputKeys.map(k=>[k,toStr(p?.[k])])) as Record<EmployeeInputKey,string>);
  setRegular(toStr(p?.manual_regular_cost??oldRate?.regular_cost));setOvertime(toStr(p?p.overtime_cost:oldRate?.overtime_cost));setOb(toStr(p?p.ob_cost:oldRate?.ob_cost));setTemplate(false);setMessage('');
 }
 useEffect(()=>{if(worker)load(profile,profile?undefined:old)},[worker,effective,profiles,legacy]); // load only when employee/date/data changes
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!worker||busy)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(effective))return setMessage(L('Выберите дату','Välj datum','Select a date'));
  if(mode==='calculated'&&!preview)return setMessage(L('Заполните все поля, включая нулевые расходы. Часы должны быть больше нуля.','Fyll i alla fält, även nollbelopp. Timmar måste vara större än noll.','Complete all fields, including zero amounts. Hours must be positive.'));
  if(mode==='manual'&&(asNumber(regular)===null||Number(regular)<0||!Number.isFinite(Number(regular))))return setMessage(L('Введите стоимость часа','Ange timkostnad','Enter hourly cost'));
  if([overtime,ob].some(x=>x!==''&&(!Number.isFinite(Number(x))||Number(x)<0)))return setMessage(L('Проверьте доплаты','Kontrollera tillägg','Check supplements'));
  const existing=profiles.some(p=>p.user_id===worker&&p.effective_from===effective);
  if(existing&&!window.confirm(L('Заменить сохранённые данные с этой даты? Более ранние даты не изменятся.','Ersätta uppgifterna från detta datum? Tidigare datum ändras inte.','Replace the saved values from this date? Earlier dates stay unchanged.')))return;
  setBusy(true);onBusy(true);setMessage('');
  try{
   const payload={org_id:orgId,user_id:worker,effective_from:effective,mode,...(mode==='calculated'?inputs:emptyEmployeeInputs()),manual_regular_cost:mode==='manual'?asNumber(regular):null,overtime_cost:asNumber(overtime),ob_cost:asNumber(ob)};
   const {error}=await browserClient().from('business_worker_cost_profiles').upsert(payload,{onConflict:'org_id,user_id,effective_from'}).select('user_id').single();
   if(error)throw new Error(error.message);
   setMessage(L('Сохранено. Данные действуют до следующего изменения.','Sparat. Gäller till nästa ändring.','Saved. Applies until the next change.'));onSaved();
  }catch(e){setMessage(String(e instanceof Error?e.message:e))}finally{setBusy(false);onBusy(false)}
 }
 const input=(key:EmployeeInputKey)=><label key={key}>{L(...labels[key])}<input type="number" step=".01" min={key==='paid_hours'||key==='billable_hours'?'.01':'0'} max={key.endsWith('_pct')?'100':'9999999999.99'} value={draft[key]} required onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}/></label>;
 const costField=(label:string,value:string,set:(x:string)=>void,required=false)=><label>{label}<input type="number" min="0" max="9999999999.99" step=".01" required={required} value={value} onChange={e=>set(e.target.value)} placeholder="—"/></label>;
 return <section className="panel"><h2>{L('Себестоимость сотрудников','Personalkostnad','Employee costs')}</h2><p className="muted">{L('Каждый профиль действует с указанной даты до следующего изменения. Суммы используются в недельном и месячном отчёте.','Varje profil gäller från valt datum till nästa ändring och används i vecko- och månadsrapporter.','Each profile applies from its effective date until the next change, in weekly and monthly reports.')}</p>
 <div className="cols"><label>{L('Сотрудник','Anställd','Employee')}<select value={worker} disabled={busy} onChange={e=>{setWorker(e.target.value);setEffective(today())}}><option value="">{L('Выберите сотрудника','Välj anställd','Select employee')}</option>{staff.map(s=><option key={s.user_id} value={s.user_id}>{s.display_name}{s.status==='archived'?' ('+L('архив','arkiv','archived')+')':''}</option>)}</select></label><label>{L('Действует с','Gäller från','Effective from')}<input type="date" disabled={busy||!worker} value={effective} required onChange={e=>{if(e.target.value)setEffective(e.target.value)}}/></label></div>
 {worker&&<form onSubmit={e=>void save(e)}><p className="muted">{profile?L('Загружен профиль от ','Laddad profil från ','Loaded profile from ')+profile.effective_from:old?L('Загружена прежняя месячная ставка.','Tidigare månadskostnad laddad.','Previous monthly rate loaded.'):L('Профиль ещё не сохранён.','Ingen sparad profil.','No saved profile.')}</p>
 <label>{L('Способ расчёта','Beräkningssätt','Cost method')}<select disabled={busy} value={mode} onChange={e=>setMode(e.target.value as 'manual'|'calculated')}><option value="calculated">{L('Подробный калькулятор','Detaljerad kalkyl','Detailed calculator')}</option><option value="manual">{L('Готовая себестоимость часа','Färdig timkostnad','Manual hourly cost')}</option></select></label>
 <fieldset disabled={busy} className="employee-cost-fields">
 {mode==='calculated'?<><button type="button" className="secondary" onClick={()=>{setDraft(Object.fromEntries(employeeInputKeys.map(k=>[k,String(workbookExample[k])])) as Record<EmployeeInputKey,string>);setTemplate(true)}}>{L('Загрузить пример из Excel','Ladda exempel från Excel','Load Excel example')}</button>
 {template&&<p className="business-warning">{L('Это пример из предоставленного Excel, не фактические данные сотрудника. Проверьте каждое значение перед сохранением.','Exempel från Excel, inte faktiska personuppgifter. Kontrollera alla värden före sparande.','These are Excel example values, not actual employee values. Review each before saving.')}</p>}
 {groups.map(([label,keys])=><div key={keys[0]}><h3>{L(...label)}</h3><div className="cols">{keys.map(input)}</div></div>)}
 <div className="business-metrics">{[[L('Полная стоимость / мес.','Total kostnad / mån','Total cost / month'),preview?.total],[L('Стоимость оплаченного часа','Kostnad per betald timme','Cost per paid hour'),preview?.paidHour],[L('Себестоимость выставленного часа','Kostnad per debiterbar timme','Cost per billable hour'),preview?.billableHour]].map(([label,value])=><div className="metric" key={String(label)}><small>{label}</small><strong>{money(value as number|undefined)}</strong></div>)}</div>
 {preview&&<details><summary>{L('Подробный расчёт','Detaljerad beräkning','Calculation details')}</summary><div className="table-scroll"><table><tbody>{[[L('Зарплата','Lön','Wages'),preview.wage],[L('Отпускной резерв','Semesterreserv','Vacation reserve'),preview.vacation],[L('Взносы работодателя','Arbetsgivaravgifter','Employer contributions'),preview.employer],[L('Пенсия SAF-LO','SAF-LO','SAF-LO pension'),preview.pension],[L('Дополнительная пенсия','Extra pension','Additional pension'),preview.additionalPension],[L('Налог на пенсию','Särskild löneskatt','Pension tax'),preview.pensionTax],[L('Страховки','Försäkringar','Insurance'),preview.insurance],[L('Прочие расходы','Övriga kostnader','Other expenses'),preview.extras]].map(([label,value])=><tr key={String(label)}><td>{label}</td><td>{money(value as number)}</td></tr>)}</tbody></table></div></details>}
 <p className="muted">{L('Расчёт использует стоимость выставляемого часа: полная стоимость / плановые оплачиваемые клиентом часы. Не дублируйте жильё, транспорт, инструмент и другие расходы в расходах объекта, если они уже включены в профиль.','Rapporten använder kostnad per debiterbar timme. Bokför inte boende, transport eller andra kostnader dubbelt i projektutgifter.','Reports use cost per billable hour. Do not double count housing, transport, tools or other costs as project expenses if included here.')}</p>
 </>:costField(L('Полная обычная себестоимость, SEK/ч','Full ordinarie kostnad, SEK/h','Full regular cost, SEK/h'),regular,setRegular,true)}
 <div className="cols">{costField(L('Övertid: полная стоимость, SEK/ч','Övertid: full kostnad, SEK/h','Overtime: full cost, SEK/h'),overtime,setOvertime)}{costField(L('OB: полная стоимость, SEK/ч','OB: full kostnad, SEK/h','OB: full cost, SEK/h'),ob,setOb)}</div><p className="muted">{L('Övertid и OB вводятся отдельно как полная себестоимость часа. Пустое поле = неизвестно, 0 = ноль.','Övertid och OB anges separat som full timkostnad. Tomt = okänt, 0 = noll.','Overtime and OB are full hourly costs. Blank means unknown, 0 means zero.')}</p>
 <button disabled={busy}>{L('Сохранить профиль','Spara profil','Save profile')}</button></fieldset></form>}
 {message&&<p role="status">{message}</p>}
 <h3>{worker?L('История изменений','Ändringshistorik','Change history'):L('Действующие профили','Aktiva profiler','Current profiles')}</h3>
 <div className="table-scroll"><table><thead><tr><th>{L('Сотрудник','Anställd','Employee')}</th><th>{L('С даты','Från datum','From date')}</th><th>{L('Обычный час','Ordinarie timme','Regular hour')}</th><th>Övertid</th><th>OB</th></tr></thead><tbody>{(worker?profiles.filter(p=>p.user_id===worker).sort((a,b)=>b.effective_from.localeCompare(a.effective_from)):staff.flatMap(s=>{const p=effectiveProfile(profiles,s.user_id,today());return p?[p]:[]})).map(p=><tr key={p.user_id+p.effective_from}><td><button className="business-project-link" type="button" disabled={busy} onClick={()=>{setWorker(p.user_id);setEffective(p.effective_from)}}>{staff.find(s=>s.user_id===p.user_id)?.display_name||p.user_id}</button></td><td>{p.effective_from}</td><td>{money(profileRate(p,'regular'))}</td><td>{money(profileRate(p,'overtime'))}</td><td>{money(profileRate(p,'ob'))}</td></tr>)}</tbody></table></div>
 </section>;
}
