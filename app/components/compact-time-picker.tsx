'use client';

import {useId} from 'react';

type CompactTimePickerProps = {
  label:string;
  value:string;
  onChange:(value:string)=>void;
  disabled?:boolean;
};

const hours = Array.from({length:24},(_,n)=>String(n).padStart(2,'0'));
const minutes = Array.from({length:60},(_,n)=>String(n).padStart(2,'0'));

/** Selects deliberately avoid input[type=time], which opens a large native Android clock. */
export default function CompactTimePicker({label,value,onChange,disabled=false}:CompactTimePickerProps){
  const id=useId();
  const [hour='00',minute='00']=value.split(':');
  return <div className="standel-compact-time">
    <label id={`${id}-label`}>{label}</label>
    <div className="standel-compact-time-fields" role="group" aria-labelledby={`${id}-label`}>
      <select aria-label={`${label} — часы`} value={hour} disabled={disabled}
        onChange={event=>onChange(`${event.target.value}:${minute}`)}>
        {hours.map(h=><option key={h} value={h}>{h}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select aria-label={`${label} — минуты`} value={minute} disabled={disabled}
        onChange={event=>onChange(`${hour}:${event.target.value}`)}>
        {minutes.map(m=><option key={m} value={m}>{m}</option>)}
      </select>
    </div>
  </div>;
}
