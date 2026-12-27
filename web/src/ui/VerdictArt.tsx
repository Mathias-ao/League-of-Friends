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

const MARKS={NOTABLE:1,EXCEPTIONAL:2,EXTRAORDINARY:3,SPECIAL:4};
/** The engraved emblem of a Commendation. Its metal and the marks below it both tell the tier. */
export const Decoration=({item}:{item:Pick<EventShowcaseItem,"tier"|"emblem">})=>
  <img className="decoration" data-emblem={item.emblem} src={`/court/commendations/${item.emblem}-${MARKS[item.tier]}.webp`} width={300} height={311} alt="" draggable={false}/>;
