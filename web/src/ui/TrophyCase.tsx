import {Castle,Trophy} from 'lucide-react';
import type {TrophyCaseData} from '../domain/league';
import './TrophyCase.css';

/** A trophy in a small stone niche. */
export const TrophyRelief=({name}:{name:string})=>{
  const Icon=name.startsWith('Fast Castle')?Castle:Trophy;
  return <i className="trophy-relief" aria-hidden="true"><Icon strokeWidth={1.5}/></i>;
};

/** The imperial trophies until the Grand Opening, from the first holder on (12 §15.1). The other one is an outline
 * without a name. The owner's final design is still to come, so everything about it is in these two files. */
export function TrophyCase({trophies}:{trophies:TrophyCaseData}){
  const castle=trophies.held.some(row=>row.name==='Fast Castle');
  const Sealed=castle?Trophy:Castle;
  return <section className="trophy-case" aria-label="Imperial trophies">
    {trophies.held.map(({name,holder,record})=>{
      const Icon=name==='Fast Castle'?Castle:Trophy;
      return <div className="trophy-niche" key={name}>
        <span className="trophy-object" aria-hidden="true"><Icon size={54} strokeWidth={1.2}/></span>
        <h2>{name} Trophy</h2><strong>{holder}</strong><small>{record}</small>
      </div>;
    })}
    {trophies.unclaimed>0&&<div className="trophy-niche trophy-sealed">
      <span className="trophy-object" aria-hidden="true"><Sealed size={54} strokeWidth={1}/></span>
      <h2>Unclaimed</h2><small>A trophy no Retainer has yet held</small>
    </div>}
  </section>;
}
