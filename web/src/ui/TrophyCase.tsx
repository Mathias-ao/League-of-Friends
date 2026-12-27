import {Castle,Trophy} from 'lucide-react';
import type {TrophyCaseData} from '../domain/league';
import {TrophyCup} from './CourtArt';
import '../loggia.css';

/** A trophy in a small stone niche. */
export const TrophyRelief=({name}:{name:string})=>{
  const Icon=name.startsWith('Fast Castle')?Castle:Trophy;
  return <i className="trophy-relief" aria-hidden="true"><Icon strokeWidth={1.5}/></i>;
};

/** The imperial trophies until the Grand Opening, from the first holder on (12 §15.1): a shelf that hangs into the garden.
 * The other one is a recess without a name. */
export function TrophyCase({trophies}:{trophies:TrophyCaseData}){
  return <section className="trophy-case" aria-label="Imperial trophies">
    {trophies.held.map(({name,holder,record})=><div className="trophy-niche" key={name}>
      <TrophyCup castle={name==='Fast Castle'}/><div><h2>{name} Trophy</h2><p><strong>{holder}</strong> <small>{record}</small></p></div></div>)}
    {trophies.unclaimed>0&&<div className="trophy-niche trophy-sealed">
      <Trophy size={50} strokeWidth={1} aria-hidden="true"/><div><h2>Unclaimed</h2><p><small>No Retainer has yet held it</small></p></div></div>}
  </section>;
}
