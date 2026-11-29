'use client';
import {useState} from 'react';
type Channel='email'|'sms';
type Candidate={userId:string;name:string;day:string;channels:Channel[];sent:Channel[]};
type WeeklyDay={date:string;state:'work'|'absence'|'non_work'|'missing';hours:number;absenceKind?:string};
type WeeklyCandidate={userId:string;name:string;weekStart:string;weekEnd:string;missingDays:string[];days:WeeklyDay[];channels:Channel[];sent:Channel[]};
const weekdays=['Пн','Вт','Ср','Чт','Пт'];
function hoursText(hours:number){return `${Number(hours.toFixed(2)).toLocaleString('ru-RU',{maximumFractionDigits:2})} ч`;}
function absenceText(kind?:string){return kind==='vacation'?'Отпуск':kind==='sick'?'Бол.':'Отсутств.';}
export default function ReminderCenter(){
 const [list,setList]=useState<Candidate[]>([]);
 const [weekly,setWeekly]=useState<WeeklyCandidate[]>([]);
 const [weeklyLabel,setWeeklyLabel]=useState('');
 const [weeklyMsg,setWeeklyMsg]=useState('Нажмите «Предпросмотр», чтобы увидеть, кто получит автоматическое напоминание в пятницу.');
 const [weeklyBusy,setWeeklyBusy]=useState(false);
 const [selected,setSelected]=useState<string[]>([]);
 const [loaded,setLoaded]=useState(false);
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState('Загрузите список действующих сотрудников. Запланированные смены не требуются.');
 async function load(){
  setBusy(true);setMsg('Загрузка…');
  try{const r=await fetch('/api/admin/reminders',{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка');setList(j.candidates||[]);setLoaded(true);setSelected([]);setMsg(`Действующие сотрудники: ${(j.candidates||[]).length}. Отправка только по нажатию администратора.`);}
  catch(e){setList([]);setLoaded(false);setMsg(e instanceof Error?e.message:'Ошибка загрузки');}
  finally{setBusy(false)}
 }
 async function send(ids:string[],channels:Channel[]){
  if(!ids.length)return;
  const title=channels.length===2?'Email и SMS':channels[0]==='email'?'Email':'SMS';
  const n=ids.length;
  if(!window.confirm(`Отправить ${title} ${n} ${n===1?'сотруднику':'сотрудникам'}? Сообщения могут тарифицироваться. Повторная отправка в тот же день ограничена.`))return;
  setBusy(true);setMsg('Отправка…');
  try{
   const r=await fetch('/api/admin/reminders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userIds:ids,channels,bulkConfirmed:ids.length>1})});
   const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка отправки');
   await load();setMsg(`Провайдеры приняли: ${j.accepted}; ошибки: ${j.failed}; пропущено (нет контакта или уже отправлено): ${j.skipped}. Принято провайдером — не значит доставлено.`);
  }catch(e){setMsg(e instanceof Error?e.message:'Ошибка отправки');}
  finally{setBusy(false)}
 }
 async function loadWeekly(){setWeeklyBusy(true);setWeeklyMsg('Проверяем дни…');try{const r=await fetch('/api/admin/reminders/weekly',{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка');setWeekly(j.candidates||[]);setWeeklyLabel(`${j.weekStart} — ${j.weekEnd}`);setWeeklyMsg(`Найдено сотрудников с пропущенными днями: ${(j.candidates||[]).length}. Предпросмотр не отправляет сообщения.`);}catch(e){setWeekly([]);setWeeklyMsg(e instanceof Error?e.message:'Ошибка');}finally{setWeeklyBusy(false)}}
 const allSelected=list.length>0&&selected.length===list.length;
 const chosen=list.filter(c=>selected.includes(c.userId));
 const eligible=(c:Candidate,channel:Channel)=>c.channels.includes(channel)&&!c.sent.includes(channel);
 return <><section className="panel"><h2>Еженедельные автоматические напоминания</h2><p className="muted">Пятница, 19:00 по времени Стокгольма. Проверяются понедельник–пятница. Запись часов, подтверждённое отсутствие или отдельная отметка «Не работал» закрывает день. Выходные и часы по норме не учитываются. Данные в таблице — предварительный просмотр, отправки нет.</p><button type="button" disabled={weeklyBusy} onClick={()=>void loadWeekly()}>{weeklyBusy?'Проверка…':'Предпросмотр получателей'}</button><p role="status" className="muted">{weeklyMsg}</p>{weeklyLabel&&<><p><strong>Неделя:</strong> {weeklyLabel}</p><div className="table-scroll"><table><thead><tr><th>Сотрудник</th><th>Рабочая неделя · Пн–Пт</th><th>Доступные каналы</th><th>Уже отправлено</th></tr></thead><tbody>{weekly.map(w=><tr key={w.userId}><td>{w.name}</td><td><div className="weekly-day-grid" role="group" aria-label={`Рабочие дни сотрудника ${w.name}`}>
 {w.days.map((d,i)=><div key={d.date} title={`${d.date}: ${d.state==='work'?hoursText(d.hours):d.state==='absence'?absenceText(d.absenceKind):d.state==='non_work'?'Не работал':'Нет записи'}`} className={`weekly-day-cell ${d.state==='missing'?'weekly-day-missing':d.state==='non_work'?'weekly-day-not-working':'weekly-day-filled'}`}>
 <span className="weekly-day-label">{weekdays[i]} · {d.date.slice(8)}</span>
 <strong>{d.state==='work'?hoursText(d.hours):d.state==='absence'?absenceText(d.absenceKind):d.state==='non_work'?'Не работал':'—'}</strong>
 </div>)}
 </div></td><td>{w.channels.join(', ')||'Контакты отсутствуют'}</td><td>{w.sent.join(', ')||'—'}</td></tr>)}</tbody></table></div>{weekly.length===0&&<p>За текущую неделю незаполненных рабочих дней не обнаружено.</p>}</>}</section><section className="panel"><h2>Напоминания · Email и SMS</h2>
 <p className="muted">Все действующие электрики и бригадиры видны независимо от наличия графика или внесённых часов. Архивные сотрудники исключены. Напоминание просит проверить табель за предыдущий день и <strong>не утверждает, что часы пропущены</strong>. Автоматическая рассылка выключена.</p>
 <button type="button" disabled={busy} onClick={()=>void load()}>{busy?'Обработка…':'Показать сотрудников'}</button>
 <p className="muted" role="status">{msg}</p>
 {loaded&&<><div className="table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="Выбрать всех сотрудников" checked={allSelected} onChange={e=>setSelected(e.target.checked?list.map(c=>c.userId):[])}/></th><th>Сотрудник</th><th>Email</th><th>SMS</th><th>Оба канала</th></tr></thead><tbody>{list.map(c=><tr key={c.userId}><td><input type="checkbox" aria-label={'Выбрать '+c.name} checked={selected.includes(c.userId)} onChange={e=>setSelected(curr=>e.target.checked?[...curr,c.userId]:curr.filter(id=>id!==c.userId))}/></td><td>{c.name}</td>{(['email','sms'] as const).map(channel=><td key={channel}>{c.sent.includes(channel)?'Уже запрошено':<button type="button" className="secondary" disabled={busy||!eligible(c,channel)} onClick={()=>void send([c.userId],[channel])}>{c.channels.includes(channel)?'Отправить':'Нет контакта'}</button>}</td>)}<td><button type="button" className="secondary" disabled={busy||!eligible(c,'email')&&!eligible(c,'sms')} onClick={()=>void send([c.userId],['email','sms'])}>Email + SMS</button></td></tr>)}</tbody></table></div>
 {list.length===0&&<p className="muted">В организации нет действующих электриков или бригадиров.</p>}
 {chosen.length>0&&<div className="navbuttons"><button type="button" className="secondary" disabled={busy} onClick={()=>void send(chosen.map(c=>c.userId),['email'])}>Выбранным: Email ({chosen.length})</button><button type="button" className="secondary" disabled={busy} onClick={()=>void send(chosen.map(c=>c.userId),['sms'])}>Выбранным: SMS ({chosen.length})</button><button type="button" disabled={busy} onClick={()=>void send(chosen.map(c=>c.userId),['email','sms'])}>Выбранным: Email + SMS ({chosen.length})</button></div>}
 </>}
 <p className="muted">Нужны email и/или телефон в «Личных данных» (SMS: +46…). Для автоматической рассылки требуется отдельное подтверждение нового списка получателей и настройка расписания.</p>
 </section></>;
}
