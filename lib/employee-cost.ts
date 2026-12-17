// Model follows the supplied StandEL employee cost workbook (Калькулятор B4:B33).
// Percent inputs are percentage points, e.g. 13 = 13%. These are editable estimates.
export const employeeInputKeys=['gross_hour','paid_hours','billable_hours','vacation_pct','employer_pct','pension_low_pct','pension_high_pct','pension_threshold','additional_pension_pct','pension_tax_pct','insurance_pct','extra_wages','housing','transport','clothing_tools','administration'] as const;
export type EmployeeInputKey=typeof employeeInputKeys[number];
export type EmployeeInputs=Record<EmployeeInputKey,number|null>;
export type EmployeeCostProfile=EmployeeInputs&{user_id:string;effective_from:string;mode:'calculated'|'manual';manual_regular_cost:number|null;overtime_cost:number|null;ob_cost:number|null};
export const workbookExample:Record<EmployeeInputKey,number>={gross_hour:200,paid_hours:160,billable_hours:150,vacation_pct:13,employer_pct:31.42,pension_low_pct:4.4,pension_high_pct:30,pension_threshold:52125,additional_pension_pct:1.9,pension_tax_pct:24.26,insurance_pct:.5,extra_wages:0,housing:0,transport:0,clothing_tools:500,administration:1000};
export const emptyEmployeeInputs=():EmployeeInputs=>Object.fromEntries(employeeInputKeys.map(k=>[k,null])) as EmployeeInputs;
const n=(x:unknown)=>x===null||x===undefined||x===''?null:Number(x);
const valid=(x:unknown)=>{const a=n(x);return a!==null&&Number.isFinite(a)&&a>=0};
export function calculateEmployeeCost(inputs:EmployeeInputs){
 if(employeeInputKeys.some(k=>!valid(inputs[k]))||Number(inputs.paid_hours)<=0||Number(inputs.billable_hours)<=0||employeeInputKeys.some(k=>k.endsWith('_pct')&&Number(inputs[k])>100))return null;
 const x=Object.fromEntries(employeeInputKeys.map(k=>[k,Number(inputs[k])])) as Record<EmployeeInputKey,number>;
 const wage=x.gross_hour*x.paid_hours+x.extra_wages;
 const vacation=wage*x.vacation_pct/100,base=wage+vacation;
 const employer=base*x.employer_pct/100;
 const pension=Math.min(base,x.pension_threshold)*x.pension_low_pct/100+Math.max(0,base-x.pension_threshold)*x.pension_high_pct/100;
 const additionalPension=base*x.additional_pension_pct/100;
 const pensionTax=(pension+additionalPension)*x.pension_tax_pct/100;
 const insurance=base*x.insurance_pct/100;
 const extras=x.housing+x.transport+x.clothing_tools+x.administration;
 const total=base+employer+pension+additionalPension+pensionTax+insurance+extras;
 return {wage,vacation,base,employer,pension,additionalPension,pensionTax,insurance,extras,total,paidHour:total/x.paid_hours,billableHour:total/x.billable_hours};
}
export function effectiveProfile(profiles:EmployeeCostProfile[],userId:string,date:string):EmployeeCostProfile|undefined{
 return profiles.filter(p=>p.user_id===userId&&p.effective_from<=date).sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0];
}
export function profileRate(profile:EmployeeCostProfile,category:'regular'|'overtime'|'ob'):number|null{
 if(category==='regular'&&profile.mode==='calculated')return calculateEmployeeCost(profile)?.billableHour??null;
 const value=category==='regular'?profile.manual_regular_cost:category==='overtime'?profile.overtime_cost:profile.ob_cost;
 return valid(value)?Number(value):null;
}

export type LegacyEmployeeRate={user_id:string;month_start:string;regular_cost:number|null;overtime_cost:number|null;ob_cost:number|null};
export function resolveEmployeeCost(profiles:EmployeeCostProfile[],legacy:LegacyEmployeeRate[],entry:{user_id:string;work_date:string;category:'regular'|'overtime'|'ob'}):number|null{
 const profile=effectiveProfile(profiles,entry.user_id,entry.work_date);
 if(profile)return profileRate(profile,entry.category);
 // Before first profile, the last saved legacy monthly rate remains effective.
 const prev=legacy.filter(x=>x.user_id===entry.user_id&&x.month_start<=entry.work_date).sort((a,b)=>b.month_start.localeCompare(a.month_start))[0];
 if(!prev)return null;
 const value=entry.category==='regular'?prev.regular_cost:entry.category==='overtime'?prev.overtime_cost:prev.ob_cost;
 return valid(value)?Number(value):null;
}
