'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {browserClient} from './supabase/browser';
export type Language='ru'|'en'|'sv';
const labels:Record<Language,Record<string,string>>={
 ru:{'Главная':'Главная','Установить':'Установить','Выход':'Выход','Выход…':'Выход…','Вход':'Вход','Язык':'Язык','Личные данные':'Личные данные','Мои часы':'Мои часы','Календарь':'Календарь','Моя бригада':'Моя бригада','Скачать Excel (.xlsx)':'Скачать Excel (.xlsx)','Доступные объекты':'Доступные объекты','Сотрудники':'Сотрудники','Объекты':'Объекты','Часы работников':'Часы работников','Контроль табелей':'Контроль табелей','Графики':'Графики','Отсутствия':'Отсутствия','Приглашения':'Приглашения','История изменений':'История изменений','Мои записи':'Мои записи','Учёт рабочего времени':'Учёт рабочего времени','Не работал':'Не работал','Часы приняты и сохранены.':'Часы приняты и сохранены.','Отметка «Не работал» принята и сохранена.':'Отметка «Не работал» принята и сохранена.','Выберите раздел':'Выберите раздел','Пн':'Пн','Вт':'Вт','Ср':'Ср','Чт':'Чт','Пт':'Пт','Сб':'Сб','Вс':'Вс'},
 en:{'Главная':'Home','Установить':'Install','Выход':'Sign out','Выход…':'Signing out…','Вход':'Sign in','Язык':'Language','Личные данные':'Personal details','Мои часы':'My hours','Календарь':'Calendar','Моя бригада':'My team','Скачать Excel (.xlsx)':'Download Excel (.xlsx)','Доступные объекты':'Available projects','Сотрудники':'Employees','Объекты':'Projects','Часы работников':'Employee hours','Контроль табелей':'Timesheet review','Графики':'Schedules','Отсутствия':'Absences','Приглашения':'Invitations','История изменений':'Change history','Мои записи':'My entries','Учёт рабочего времени':'Time registration','Не работал':'Did not work','Часы приняты и сохранены.':'Hours received and saved.','Отметка «Не работал» принята и сохранена.':'Non-working day saved.','Выберите раздел':'Select section','Пн':'Mon','Вт':'Tue','Ср':'Wed','Чт':'Thu','Пт':'Fri','Сб':'Sat','Вс':'Sun','Dagbok':'Work diary','Arbetsorder':'Work orders','Material':'Materials'},
 sv:{'Главная':'Startsida','Установить':'Installera','Выход':'Logga ut','Выход…':'Loggar ut…','Вход':'Logga in','Язык':'Språk','Личные данные':'Personuppgifter','Мои часы':'Mina timmar','Календарь':'Kalender','Моя бригада':'Mitt arbetslag','Скачать Excel (.xlsx)':'Ladda ner Excel (.xlsx)','Доступные объекты':'Tillgängliga projekt','Сотрудники':'Medarbetare','Объекты':'Projekt','Часы работников':'Medarbetarnas timmar','Контроль табелей':'Tidrapportkontroll','Графики':'Scheman','Отсутствия':'Frånvaro','Приглашения':'Inbjudningar','История изменений':'Ändringshistorik','Мои записи':'Mina registreringar','Учёт рабочего времени':'Tidrapportering','Не работал':'Arbetade inte','Часы приняты и сохранены.':'Timmarna har registrerats och sparats.','Отметка «Не работал» принята и сохранена.':'Markeringen ”Arbetade inte” har sparats.','Выберите раздел':'Välj avsnitt','Пн':'Mån','Вт':'Tis','Ср':'Ons','Чт':'Tor','Пт':'Fre','Сб':'Lör','Вс':'Sön','Dagbok':'Dagbok','Arbetsorder':'Arbetsorder','Material':'Material'}
};
const context=createContext<{language:Language;setLanguage:(l:Language)=>void;t:(key:string)=>string}>({language:'ru',setLanguage:()=>{},t:(s)=>s});
export const useLanguage=()=>useContext(context);
const valid=(v:string|null):v is Language=>v==='ru'||v==='en'||v==='sv';
export function LanguageProvider({children}:{children:ReactNode}){
 const [language,setLang]=useState<Language>('ru');
 const [userId,setUserId]=useState<string|null>(null);
 useEffect(()=>{
   let active=true;
   const db=browserClient();
   const load=(id:string|null)=>{if(!active)return;setUserId(id);const saved=window.localStorage.getItem(id?'standel-language-user-'+id:'standel-language-guest');setLang(valid(saved)?saved:'ru');};
   void db.auth.getUser().then(({data})=>load(data.user?.id||null)).catch(()=>load(null));
   const {data:{subscription}}=db.auth.onAuthStateChange((_event,session)=>load(session?.user?.id||null));
   return()=>{active=false;subscription.unsubscribe()};
 },[]);
 const setLanguage=(next:Language)=>{setLang(next);window.localStorage.setItem(userId?'standel-language-user-'+userId:'standel-language-guest',next);};
 useEffect(()=>{document.documentElement.lang=language},[language]);
 return <context.Provider value={{language,setLanguage,t:(key)=>labels[language][key]||key}}>{children}</context.Provider>;
}
