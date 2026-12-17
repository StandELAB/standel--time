// Pure monthly calculations; never assume missing monetary values are zero.
export type Category='regular'|'overtime'|'ob';
export type FinanceTime={project_id:string;user_id:string;hours:number|string;category:Category;work_date:string};
export type ProjectMonth={project_id:string;billing_mode:'hourly'|'fixed';regular_rate:number|null;overtime_rate:number|null;ob_rate:number|null;fixed_revenue:number|null;planned_hours:number|null;planned_revenue:number|null};
export type WorkerMonth={user_id:string;regular_cost:number|null;overtime_cost:number|null;ob_cost:number|null};
export type Expense={id:string;project_id:string;expense_date:string;category:string;description:string;amount_sek:number};
export type FinanceProject={id:string;name:string;project_code:string|null;client_name:string|null;archived_at:string|null};
export type FinanceWorker={user_id:string;display_name:string;status:string};
export type PayrollMonth={user_id:string;status:string};
type Result={project:FinanceProject;hours:number;unlockedHours:number;revenue:number|null;labor:number|null;expenses:number;result:number|null;margin:number|null;plannedHours:number|null;plannedRevenue:number|null;missingWorkerIds:string[];missingRevenue:boolean};
const round=(x:number)=>Math.round((x+Number.EPSILON)*100)/100;
function valid(x:unknown):x is number|string{return x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))&&Number(x)>=0}
function rate(record:ProjectMonth|WorkerMonth|undefined,category:Category,suffix:'rate'|'cost'):number|null {
 const field=category+'_'+suffix;
 const value=record?(record as unknown as Record<string,unknown>)[field]:null;
 return valid(value)?Number(value):null;
}
export type CostResolver=(entry:FinanceTime,legacy:WorkerMonth|undefined)=>number|null;
export function calculateFinance(projects:FinanceProject[],time:FinanceTime[],plans:ProjectMonth[],workers:WorkerMonth[],expenses:Expense[],payroll:PayrollMonth[],resolveCost?:CostResolver):Result[]{
 const planMap=new Map(plans.map(x=>[x.project_id,x]));
 const workerMap=new Map(workers.map(x=>[x.user_id,x]));
 const approved=new Set(payroll.filter(x=>x.status==='approved').map(x=>x.user_id));
 return projects.map(project=>{
  const rows=time.filter(x=>x.project_id===project.id),plan=planMap.get(project.id);
  const hours=round(rows.reduce((s,x)=>s+Number(x.hours),0));
  const unlockedHours=round(rows.filter(x=>!approved.has(x.user_id)).reduce((s,x)=>s+Number(x.hours),0));
  let revenue:number|null=null, labor:number|null=0;
  let missingRevenue=!plan;const missingWorkerIds=new Set<string>();
  if(plan?.billing_mode==='fixed'){revenue=valid(plan.fixed_revenue)?Number(plan.fixed_revenue):null;missingRevenue=revenue===null}
  if(plan?.billing_mode==='hourly'){
   missingRevenue=rows.some(x=>rate(plan,x.category,'rate')===null);
   revenue=missingRevenue?null:round(rows.reduce((s,x)=>s+Number(x.hours)*Number(rate(plan,x.category,'rate')),0));
  }
  for(const x of rows){const legacy=workerMap.get(x.user_id);const cost=resolveCost?resolveCost(x,legacy):rate(legacy,x.category,'cost');if(cost===null)missingWorkerIds.add(x.user_id);else labor=Number(labor)+Number(x.hours)*cost}
  labor=missingWorkerIds.size?null:round(Number(labor));
  const direct=round(expenses.filter(x=>x.project_id===project.id).reduce((s,x)=>s+Number(x.amount_sek),0));
  const result=revenue===null||labor===null?null:round(revenue-labor-direct);
  return {project,hours,unlockedHours,revenue,labor,expenses:direct,result,margin:result!==null&&revenue!==null&&revenue>0?round(result/revenue*100):null,plannedHours:plan?.planned_hours==null?null:Number(plan.planned_hours),plannedRevenue:plan?.planned_revenue==null?null:Number(plan.planned_revenue),missingWorkerIds:[...missingWorkerIds],missingRevenue};
 });
}
export function sumKnown(values:(number|null)[]):number|null{return values.some(v=>v===null)?null:round(values.reduce<number>((s,v)=>s+Number(v),0))}

export type DatedProjectMonth=ProjectMonth&{month_start:string};
export type DatedWorkerMonth=WorkerMonth&{month_start:string};
export type DatedPayrollMonth=PayrollMonth&{month_start:string};
export type FinancePeriod={start:string;end:string;weekly:boolean};
const dateString=(d:Date)=>d.toISOString().slice(0,10);
export function shiftFinanceDate(date:string,days:number):string{
 const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return dateString(d);
}
export function financePeriod(mode:'month'|'week',selection:string):FinancePeriod{
 if(mode==='month'){const end=dateString(new Date(Date.UTC(Number(selection.slice(0,4)),Number(selection.slice(5,7)),0)));return {start:selection+'-01',end,weekly:false}}
 const d=new Date(selection+'T12:00:00Z'),start=shiftFinanceDate(selection,-((d.getUTCDay()+6)%7));
 return {start,end:shiftFinanceDate(start,6),weekly:true};
}
export function financeWeekLabel(start:string):string{
 const thursday=new Date(shiftFinanceDate(start,3)+'T12:00:00Z'),year=thursday.getUTCFullYear();
 const jan1=new Date(Date.UTC(year,0,1,12));
 const week=Math.ceil(((thursday.getTime()-jan1.getTime())/86400000+1)/7);
 return 'v.'+String(week).padStart(2,'0')+' / '+year;
}
function monthSlices(period:FinancePeriod){
 const slices:{month:string;start:string;end:string;days:number}[]=[];
 let start=period.start;
 while(start<=period.end){
  const month=start.slice(0,7)+'-01',endMonth=financePeriod('month',start.slice(0,7)).end;
  const end=endMonth<period.end?endMonth:period.end;
  slices.push({month,start,end,days:Number(endMonth.slice(8,10))});
  start=shiftFinanceDate(end,1);
 }
 return slices;
}
// Allocating a monthly amount by calendar days uses cumulative rounding:
// adjacent period portions add up to the exact monthly amount (to the cent).
function prorate(value:number|null,slice:{start:string;end:string;days:number}):number|null{
 if(value===null||value===undefined)return null;
 const n=Number(value);
 return round(round(n*Number(slice.end.slice(8,10))/slice.days)-round(n*(Number(slice.start.slice(8,10))-1)/slice.days));
}
export function calculateFinancePeriod(projects:FinanceProject[],time:FinanceTime[],plans:DatedProjectMonth[],workers:DatedWorkerMonth[],expenses:Expense[],payroll:DatedPayrollMonth[],period:FinancePeriod,resolveCost?:CostResolver):Result[]{
 const slices=monthSlices(period);
 const chunks=slices.map(s=>{
  const rows=time.filter(x=>x.work_date>=s.start&&x.work_date<=s.end);
  const costs=expenses.filter(x=>x.expense_date>=s.start&&x.expense_date<=s.end);
  const monthPlans=plans.filter(x=>x.month_start===s.month).map(p=>period.weekly?{...p,fixed_revenue:prorate(p.fixed_revenue,s),planned_hours:prorate(p.planned_hours,s),planned_revenue:prorate(p.planned_revenue,s)}:p);
  const result=calculateFinance(projects,rows,monthPlans,workers.filter(x=>x.month_start===s.month),costs,payroll.filter(x=>x.month_start===s.month),resolveCost);
  return result
 });
 return projects.map(project=>{
  // For a crossing week, do not report a partial plan or revenue as a full-period value.
  const rows=chunks.map(c=>c.find(r=>r.project.id===project.id)!);
  const revenue=sumKnown(rows.map(r=>r.revenue)),labor=sumKnown(rows.map(r=>r.labor)),direct=sumKnown(rows.map(r=>r.expenses))??0;
  const result=revenue===null||labor===null?null:round(revenue-labor-direct);
  return {project,hours:sumKnown(rows.map(r=>r.hours))??0,unlockedHours:sumKnown(rows.map(r=>r.unlockedHours))??0,revenue,labor,expenses:direct,result,margin:result!==null&&revenue!==null&&revenue>0?round(result/revenue*100):null,plannedHours:sumKnown(rows.map(r=>r.plannedHours)),plannedRevenue:sumKnown(rows.map(r=>r.plannedRevenue)),missingWorkerIds:[...new Set(rows.flatMap(r=>r.missingWorkerIds))],missingRevenue:rows.some(r=>r.missingRevenue)};
 });
}
