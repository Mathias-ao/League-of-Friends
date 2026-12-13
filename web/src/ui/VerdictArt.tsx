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

export function Decoration({item}:{item:EventShowcaseItem}){
  const id=useId().replace(/[^a-zA-Z0-9]/g,'');
  const rich=item.tier!=='NOTABLE',gilt=rich&&item.tier!=='EXCEPTIONAL';
  const metal='url(#metal'+id+')';
  return <svg viewBox="0 0 180 190" aria-hidden="true" className="decoration" data-emblem={item.emblem}>
    <defs>
      <linearGradient id={'metal'+id} x2=".8" y2="1">
        {['var(--shadow-metal)','var(--metal)','#fff2ce','var(--metal)','var(--shadow-metal)','var(--metal)'].map((stopColor,i)=>
          <stop key={i} offset={i/5} stopColor={stopColor}/>)}
      </linearGradient>
      <radialGradient id={'enamel'+id}><stop stopColor="var(--enamel)"/><stop offset="1" stopColor="#160f0c"/></radialGradient>
    </defs>
    <path d="M56 2H124V37L90 63 56 37Z" fill="var(--enamel)" stroke={metal}/>
    {[64,70,110,116].map(x=><path key={x} d={`M${x} 3v38`} stroke={metal} strokeWidth="2"/>)}
    <circle cx="90" cy="48" r="10" stroke={metal} strokeWidth="5" fill="none"/>
    <g transform="translate(90 108)" fill={metal}>
      {rich&&Array.from({length:gilt?16:8},(_,i)=>
        <g key={i} transform={`rotate(${i*(gilt?22.5:45)})`}>
          <path d="M-14-50L-9-67 0-81 9-67 14-50Z" stroke="#432912"/>
          <path d="M0-78V-51H10Z" fill="#28190e" opacity=".45"/>
          {gilt&&<circle cy="-69" r="2" fill="#fff0b0"/>}
        </g>)}
      <circle r="63" stroke="#221611" strokeWidth="2"/>
      <circle r="58" fill={'url(#enamel'+id+')'}/>
      <circle r="47" stroke={metal} strokeWidth="2" fill="none"/>
      {Array.from({length:40},(_,i)=><path key={i} transform={`rotate(${i*9})`} d={rich?'M0-56l3 4-3 3-3-3Z':'M-1-55h2v5h-2Z'}/>)}
      <path className="event-accomplishment-emblem" data-emblem={item.emblem} d={ACCOMPLISHMENT_EMBLEMS[item.emblem]??ACCOMPLISHMENT_EMBLEMS.laurel}
        transform="translate(-32 -32) scale(2)" fillRule="evenodd" stroke="var(--metal)" strokeWidth=".32"/>
    </g>
  </svg>;
}
