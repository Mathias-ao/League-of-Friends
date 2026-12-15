import {useId} from 'react';
import {ACCOMPLISHMENT_EMBLEMS} from './AccomplishmentEmblem';
import type {EventShowcaseItem} from '../domain/eventRoundoffShowcase';

/** Two branches curved around the winning shield. */
export function Laurels(){
  return <svg className="victor-laurel" viewBox="0 0 160 130" aria-hidden="true">
    {[1,-1].map(side=><g key={side} transform={side===1?'':'translate(160) scale(-1 1)'} fill="currentColor">
      <path d="M92 124Q-8 100 39 15" stroke="currentColor" strokeWidth="2" fill="none"/>
      {Array.from({length:10},(_,i)=><g key={i} transform={`rotate(${i*12-36} 82 59) translate(24 59)`}>
        <path d="M0 5Q-13 0-10-14Q0-8 0 5M1 4Q12-3 10-13Q0-8 1 4"/>
      </g>)}
    </g>)}
  </svg>;
}

export function Decoration({item}:{item:Pick<EventShowcaseItem,"tier"|"emblem">}){
  const id=useId().replace(/[^a-zA-Z0-9]/g,'');
  const marks={NOTABLE:1,EXCEPTIONAL:2,EXTRAORDINARY:3,SPECIAL:4}[item.tier];
  const metal='url(#metal'+id+')';
  return <svg viewBox="0 0 180 190" aria-hidden="true" className="decoration" data-emblem={item.emblem}>
    <defs>
      <linearGradient id={'metal'+id} x2=".8" y2="1">
        {['var(--shadow-metal)','var(--metal)','#fff2ce','var(--metal)','var(--shadow-metal)','var(--metal)'].map((stopColor,i)=>
          <stop key={i} offset={i/5} stopColor={stopColor}/>)}
      </linearGradient>
    </defs>
    <g fill={metal}>
      <path className="event-accomplishment-emblem" data-emblem={item.emblem}
        d={ACCOMPLISHMENT_EMBLEMS[item.emblem]??ACCOMPLISHMENT_EMBLEMS.laurel}
        transform="translate(18 9) scale(4.5)" fillRule="evenodd" stroke="var(--metal)" strokeWidth=".2"/>
      <path d="M12 169H51M129 169H168" stroke={metal} strokeWidth="2"/>
      {Array.from({length:marks},(_,i)=><path key={i} transform={'translate('+(90+(i-(marks-1)/2)*17)+' 169)'} d="M0-9L6 0 0 9-6 0Z"/>)}
    </g>
  </svg>;
}
