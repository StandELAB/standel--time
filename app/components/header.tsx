'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {browserClient} from '../../lib/supabase/browser';
import {useLanguage} from '../../lib/i18n';
export default function Header(){
 const [loggedIn,setLoggedIn]=useState(false);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const languageMenu=useRef<HTMLDetailsElement>(null);
 const router=useRouter();
 const {language,setLanguage,t}=useLanguage();
 useEffect(()=>{
  const db=browserClient();let live=true;
  void db.auth.getUser().then(({data})=>{if(live){setLoggedIn(!!data.user);setReady(true)}}).catch(()=>{if(live)setReady(true)});
  const {data:{subscription}}=db.auth.onAuthStateChange((_event,session)=>{if(live){setLoggedIn(!!session);setReady(true)}});
  return()=>{live=false;subscription.unsubscribe()};
 },[]);
 async function signOut(){
  setBusy(true);const {error}=await browserClient().auth.signOut();setBusy(false);
  if(error){window.alert('Ошибка выхода: '+error.message);return}
  setLoggedIn(false);router.replace('/login');router.refresh();
 }
 return <header><Link href="/" aria-label={t("Главная StandEL Time")}><img src="/standel-logo.png" alt="StandEL"/></Link><strong>StandEL Time · {t('онлайн')}</strong><nav><Link href="/">{t('Главная')}</Link><Link href="/install">{t('Установить')}</Link>{ready?(loggedIn?<button type="button" className="header-signout" disabled={busy} onClick={()=>void signOut()}>{t(busy?'Выход…':'Выход')}</button>:<Link href="/login">{t('Вход')}</Link>):<span aria-hidden="true">···</span>}<details ref={languageMenu} className="language-picker"><summary aria-label={t('Язык')+': '+({ru:'Русский',en:'English',sv:'Svenska'}[language])} title={t('Язык')}><span aria-hidden="true">{({ru:'🇷🇺',en:'🇬🇧',sv:'🇸🇪'} as const)[language]}</span><span className="language-caret" aria-hidden="true">▾</span></summary><div className="language-options" role="group" aria-label={t('Язык')}>{([{code:'ru',flag:'🇷🇺',name:'Русский'},{code:'en',flag:'🇬🇧',name:'English'},{code:'sv',flag:'🇸🇪',name:'Svenska'}] as const).map(item=><button type="button" key={item.code} aria-pressed={language===item.code} onClick={()=>{setLanguage(item.code);if(languageMenu.current)languageMenu.current.open=false}}><span aria-hidden="true">{item.flag}</span><span>{item.name}</span>{language===item.code&&<span aria-hidden="true">✓</span>}</button>)}</div></details></nav></header>;
}
