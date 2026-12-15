import type {CSSProperties} from 'react';
import {orderFor} from './BattleLedgerMuster';
import type {EventRoundoff} from '../domain/league';
import {Laurels} from './VerdictArt';

export type SurvivalEvidence=EventRoundoff['reckoning'];

// Never derive a player's survival from team rank. The current production
// projection covers FFA only, so ordinary team fixtures often have no row.
export function teamSurvival(evidence:SurvivalEvidence,matchId:string,roster:string[]){
  const battle=evidence?.find(b=>b.matchId===matchId&&(b.coverage==='COMPLETE'||b.coverage==='PARTIAL'));
  if(!battle||battle.participants.length!==roster.length||
    !roster.every(id=>battle.participants.some(p=>p.playerId===id)))return new Map<string,string>();
  return new Map(battle.participants.map(p=>[p.playerId,p.survival]));
}

export function TeamStandard({team,won}:{team:number;won?:boolean}){
  const {deep,Icon}=orderFor(team);
  return <span className="team-standard" style={{'--deep':deep} as CSSProperties}
    data-victor={won||undefined} data-defeated={won===false||undefined}>
    <span className="team-ensign" aria-hidden="true">
      <span className="team-cloth"><Icon size="56%"/></span>
      {won&&<Laurels/>}
    </span>
    <strong>Team {team}</strong>
    {won!=null&&<small>{won?'Victory':'Defeat'}</small>}
  </span>;
}
