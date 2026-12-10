/** Sweden's statutory public holidays (Lag 1989:253) plus notable holiday eves.
 * Pure UTC date arithmetic prevents timezone-dependent off-by-one errors.
 * 'eve' is informational, NOT a statutory public holiday.
 */
export type SwedishHoliday = {kind: 'public' | 'eve'; name: {sv:string; ru:string; en:string}; short: {sv:string; ru:string; en:string}};
const h = (kind: SwedishHoliday['kind'], sv:string,ru:string,en:string, shortSv=sv,shortRu=ru,shortEn=en): SwedishHoliday => ({kind,name:{sv,ru,en},short:{sv:shortSv,ru:shortRu,en:shortEn}});
const ymd=(d:Date)=>d.toISOString().slice(0,10);
const utc=(y:number,m:number,d:number)=>new Date(Date.UTC(y,m-1,d));
const plus=(date:Date, days:number)=>{const copy=new Date(date);copy.setUTCDate(copy.getUTCDate()+days);return copy;};
// Gregorian computus (Meeus/Jones/Butcher). Valid in the calendar's supported modern years.
export function easterSunday(year:number):Date {
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
 const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),j=(19*a+b-d-g+15)%30;
 const k=Math.floor(c/4),l=c%4,n=(32+2*e+2*k-j-l+7)%7;
 const q=Math.floor((a+11*j+22*n)/451),month=Math.floor((j+n-7*q+114)/31);
 const day=((j+n-7*q+114)%31)+1;
 return utc(year,month,day);
}
function weekdayOnOrAfter(year:number,month:number,day:number,weekday:number) {
 const first=utc(year,month,day);return plus(first,(weekday-first.getUTCDay()+7)%7);
}
const cache=new Map<number,Map<string,SwedishHoliday[]>>();
export function swedishHolidaysForYear(year:number):Map<string,SwedishHoliday[]> {
 const previous=cache.get(year);if(previous)return previous;
 const result=new Map<string,SwedishHoliday[]>();
 const add=(date:Date,holiday:SwedishHoliday)=>{const key=ymd(date);result.set(key,[...(result.get(key)||[]),holiday]);};
 const fixed=(month:number,day:number,holiday:SwedishHoliday)=>add(utc(year,month,day),holiday);
 const easter=easterSunday(year);
 fixed(1,1,h('public','Nyårsdagen','Новый год','New Year’s Day','Nyår','Новый год','New Year'));
 fixed(1,6,h('public','Trettondedag jul','Богоявление','Epiphany','Trettondedag','Богоявление','Epiphany'));
 add(plus(easter,-2),h('public','Långfredagen','Страстная пятница','Good Friday','Långfredag','Страстная пт.','Good Friday'));
 add(easter,h('public','Påskdagen','Пасха','Easter Sunday','Påsk','Пасха','Easter'));
 add(plus(easter,1),h('public','Annandag påsk','Пасхальный понедельник','Easter Monday','Annandag påsk','Пасха, пн.','Easter Mon'));
 fixed(5,1,h('public','Första maj','Первое мая','May Day','1 maj','1 мая','May Day'));
 add(plus(easter,39),h('public','Kristi himmelsfärdsdag','Вознесение','Ascension Day','Kristi himmelsf.','Вознесение','Ascension'));
 add(plus(easter,49),h('public','Pingstdagen','Троица','Whit Sunday','Pingst','Троица','Pentecost'));
 fixed(6,6,h('public','Sveriges nationaldag','Национальный день Швеции','Sweden’s National Day','Nationaldag','День Швеции','National Day'));
 // Midsommardagen: Saturday between June 20 and 26; eve is preceding Friday.
 const midsummer=weekdayOnOrAfter(year,6,20,6);
 add(midsummer,h('public','Midsommardagen','День середины лета','Midsummer Day','Midsommar','Середина лета','Midsummer'));
 // Alla helgons dag: Saturday between Oct 31 and Nov 6.
 add(weekdayOnOrAfter(year,10,31,6),h('public','Alla helgons dag','День всех святых','All Saints’ Day','Alla helgons','Всех святых','All Saints'));
 fixed(12,25,h('public','Juldagen','Рождество','Christmas Day','Jul','Рождество','Christmas'));
 fixed(12,26,h('public','Annandag jul','Второй день Рождества','Boxing Day','Annandag jul','2-й день Рожд.','Boxing Day'));
 add(plus(easter,-1),h('eve','Påskafton','Пасхальная суббота','Easter Eve','Påskafton','Канун Пасхи','Easter Eve'));
 add(plus(midsummer,-1),h('eve','Midsommarafton','Канун Мидсоммара','Midsummer Eve','Midsommarafton','Канун Мидсоммара','Midsummer Eve'));
 fixed(12,24,h('eve','Julafton','Сочельник','Christmas Eve','Julafton','Сочельник','Christmas Eve'));
 fixed(12,31,h('eve','Nyårsafton','Канун Нового года','New Year’s Eve','Nyårsafton','Канун НГ','New Year’s Eve'));
 cache.set(year,result);return result;
}
export function getSwedishHolidays(date:string):SwedishHoliday[]{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return [];
 const year=Number(date.slice(0,4));if(year<1583||year>9999)return [];
 return swedishHolidaysForYear(year).get(date)||[];
}
