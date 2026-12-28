import {useId,useState,type CSSProperties,type ReactNode} from 'react';
import {Swords,Castle} from 'lucide-react';
import {formatName,type MatchDetail,type PlayerRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {formatTime,type GameStatistics} from '../domain/statistics';
import {civilizationById,civilizationName} from '../data/civilizations';
import {Device} from './BattleLedgerMuster';
import {Sigil} from './BattleStatistics';
import {TeamStandard,teamSurvival,type SurvivalEvidence} from './TeamStandard';
import {Rules} from './EventField';
import {WornHonours,WornTitle,wornWords} from './WornHonours';
import './Procession.css';

function FieldNote({label,children,className}:{label:ReactNode;children:ReactNode;className?:string}){
  const [pinned,pin]=useState(false);
  const id=useId();
  return <div className={'field-note '+(className??'')} data-pinned={pinned||undefined}
    onKeyDown={e=>{if(e.key==='Escape'&&pinned){e.stopPropagation();e.preventDefault();pin(false);}}}>
    <button type="button" aria-describedby={id} aria-expanded={pinned} onClick={()=>pin(!pinned)} onBlur={()=>pin(false)}>{label}</button>
    <div id={id}>{children}</div>
  </div>;
}

export function BattleFront({data,game,record,openPlayer,preview,evidence,players=[],announced}:{/** The Event's rules, while the Game's own are not at hand. */ announced?:MatchDetail['games'][number]['gameConfig'];evidence?:SurvivalEvidence;
  /** The Battle itself does not say what its players wear; the league's own list does. */
  players?:readonly PlayerRecord[];
  data:MatchDetail;game:MatchDetail['games'][number];record?:GameStatistics;
  openPlayer:(id:string)=>void;preview:boolean
}){
  const {match}=data;
  const contested=game.resultDisputeOpen||match.status==='DISPUTED';
  const winners=!contested&&!['CANCELLED','VOID','SUPERSEDED'].includes(match.status)&&game.status==='COMPLETED'?
    game.officialWinningPlayerIds??(preview?game.result?.winningPlayerIds:undefined):undefined;
  const config=game.gameConfig??(game.result?null:announced),orders='Battle Orders · Game '+game.gameNumber+(game.gameConfig?'':' · as announced for the Event');
  const gold=!contested&&match.status==='COMPLETED'&&data.viewer.isParticipant?
    data.viewer.battleGold?.filter(entry=>entry.matchId===match.matchId):undefined;
  const sides=[...new Set(game.players.map(p=>p.team??p.playerId))];
  const knownOutcome=winners?.length&&winners.every(id=>game.players.some(row=>row.playerId===id));
  const teams=sides.length>=2&&game.players.length>sides.length&&game.players.every(p=>p.team!=null);
  const survival=teams&&knownOutcome&&data.games.length===1&&record?
    teamSurvival(evidence,match.matchId,game.players.map(p=>p.playerId)):undefined;
  const standard=<div className="front-standard"><Swords/><strong>{formatName(match.format)}</strong>
    {record&&record.durationMs>0&&<time>{formatTime(record.durationMs)}</time>}
    {match.seriesRule&&<small>Best of {match.seriesRule.maxGames}</small>}</div>;
  return <>
    <div className="battle-front" data-duel={sides.length===2}>
      {sides.length!==2&&standard}
      {sides.map((side,index)=><section className="battle-roster-side" key={side}
        style={{'--deep':index%2?'#702936':'#254769'} as CSSProperties}>
        {teams&&<TeamStandard team={Number(side)} won={knownOutcome?
          game.players.some(p=>p.team===side&&winners!.includes(p.playerId)):undefined}/>}
        {game.players.filter(p=>(p.team??p.playerId)===side).map(p=>{
          const reading=record?.players.find(r=>r.playerId===p.playerId);
          const eliminated=survival?.get(p.playerId)==='FALLEN';
          const outcome=knownOutcome&&!teams?
            winners!.includes(p.playerId)?'Victory':'Defeat':'';
          const chosen=p.playedCivilization??p.civilization,name=reading?.civilization||(chosen?civilizationName(chosen):null);
          const civ=name?civilizationById(name)??(!reading?.civilization&&chosen?civilizationById(chosen):null):null;
          const points=!contested&&match.status==='COMPLETED'&&match.scoringState!=='DISPUTED'?
            match.scoringBreakdown?.find(row=>row.playerId===p.playerId):null;
          const wearer=players.find(row=>row.playerId===p.playerId)??p;
          return <div key={p.playerId} className="front-player">
            <button type="button" onClick={()=>openPlayer(p.playerId)} aria-label={['Profile',p.steamName,wornWords(wearer)].filter(Boolean).join(' · ')}>
              <Device result={eliminated?'Defeat':outcome} style={{}}>{p.steamName.slice(0,1)}</Device>
              <strong>{p.steamName}<WornHonours player={wearer}/></strong></button>
            <WornTitle player={wearer}/>
            {eliminated&&<small>Eliminated</small>}
            {outcome&&<b data-result={eliminated?'Defeat':outcome}>{outcome}</b>}
            {name?<FieldNote label={<><Sigil name={name}/>{name}</>}>
              {civ?.identity||name}
              {!!civ?.bonuses?.length&&<ul>{civ.bonuses.map(text=><li key={text}>{text}</li>)}</ul>}
              {civ?.teamBonus&&<p>Team bonus · {civ.teamBonus}</p>}</FieldNote>:
              <small>{game.draftRequired?'Draft pending':game.status==='COMPLETED'?'Civilization unavailable':'Player choice'}</small>}
            {points&&<FieldNote className="front-points" label={<>{formatLeaguePoints(points.matchCompletion+points.matchWin+points.placement+points.emperor)} <small>Season pts</small></>}>
              Participation {points.matchCompletion} · Victory {points.matchWin} · Placement {points.placement} · Emperor {points.emperor}</FieldNote>}
            {p.playerId===data.viewer.playerId&&!!gold?.length&&<FieldNote label={<>{gold.reduce((sum,e)=>sum+e.amount,0)} Gold</>}>
              {gold.map(e=><div key={e.component}>{e.component.replaceAll('_',' ').toLowerCase()} · {e.amount}</div>)}</FieldNote>}
            {reading&&<div className="battle-player-reading">
              {reading.opening&&<FieldNote label={<><Castle size={14}/>{reading.opening}</>}>Opening classification from the recording</FieldNote>}
              {reading.mainUnit&&<FieldNote label={<><Swords size={14}/>{reading.mainUnit}</>}>Main unit · most queued</FieldNote>}
            </div>}
          </div>;
        })}
      </section>)}
      {sides.length===2&&standard}
      {match.opponentKind==='AI'&&<section>Age of Empires II AI · {match.aiOpponent?.difficulty}</section>}
    </div>
    {data.viewer.battleGold===null&&!contested&&<small>Gold breakdown unavailable</small>}
    {!config&&game.gameConfig===null&&!game.result&&<p>No rules are recorded for this Game.</p>}
    {config&&<section className="front-orders">{game.result?<details><summary>{orders}</summary><Rules config={config}/></details>:
      <><strong>{orders}</strong><Rules config={config}/></>}</section>}
  </>;
}
