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
export function calculateFinance(projects:FinanceProject[],time:FinanceTime[],plans:ProjectMonth[],workers:WorkerMonth[],expenses:Expense[],payroll:PayrollMonth[]):Result[]{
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
  for(const x of rows){const cost=rate(workerMap.get(x.user_id),x.category,'cost');if(cost===null)missingWorkerIds.add(x.user_id);else labor=Number(labor)+Number(x.hours)*cost}
  labor=missingWorkerIds.size?null:round(Number(labor));
  const direct=round(expenses.filter(x=>x.project_id===project.id).reduce((s,x)=>s+Number(x.amount_sek),0));
  const result=revenue===null||labor===null?null:round(revenue-labor-direct);
  return {project,hours,unlockedHours,revenue,labor,expenses:direct,result,margin:result!==null&&revenue!==null&&revenue>0?round(result/revenue*100):null,plannedHours:plan?.planned_hours==null?null:Number(plan.planned_hours),plannedRevenue:plan?.planned_revenue==null?null:Number(plan.planned_revenue),missingWorkerIds:[...missingWorkerIds],missingRevenue};
 });
}
export function sumKnown(values:(number|null)[]):number|null{return values.some(v=>v===null)?null:round(values.reduce<number>((s,v)=>s+Number(v),0))}
