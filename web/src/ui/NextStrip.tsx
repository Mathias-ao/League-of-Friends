import {forwardRef,useEffect,useState} from 'react';
import {ArrowRight,Check} from 'lucide-react';
import './NextStrip.css';
import {stepWhen,type NextStep} from '../domain/nextStep';

/** Where the viewer stands, by when, and at most one thing to do. */
export const NextStrip=forwardRef<HTMLDivElement,{step:NextStep;now:number;timezone?:string;busy:boolean;label?:string;/** What the open tab offers itself is not offered twice. */ quiet?:boolean;run:(act:NonNullable<NextStep['act']>)=>void}>(
  function NextStrip({step,now,timezone,busy,label,quiet,run},ref){
    const when=stepWhen(step,now,timezone),act=quiet?undefined:step.act;
    const [sent,setSent]=useState(false);
    useEffect(()=>{if(!busy)setSent(false);},[busy]);
    return <div className="next-strip" data-state={step.state} data-act={act?.kind} role="group" aria-label="Your next step" ref={ref} tabIndex={-1}>
      <p role="status"><strong className={step.done?'done':undefined}>{step.done&&<Check size={17} aria-hidden="true"/>}{step.text}</strong>
        {when&&<b>{when}</b>}{step.detail&&<span>{step.detail}</span>}</p>
      {act&&<button type="button" className={['REGISTER','CHECK_IN','BATTLE','VERDICT'].includes(act.kind)&&!/^View/.test(act.label)?'primary':'strip-quiet'} disabled={busy} aria-busy={sent&&busy||undefined}
        onClick={()=>{setSent(true);run(act);}}>{sent&&busy?'One moment…':label??act.label}<ArrowRight size={16} aria-hidden="true"/></button>}
    </div>;
  });
