import type {CSSProperties} from 'react';
import {ArrowRight,Crown} from 'lucide-react';
import {Player,type EventRecord,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from '../domain/seasonPoints';
import {StoneArch} from './RetainerPortrait';
import {SeasonLadder,winLoss} from './SeasonLadder';

/** What winning the next Main Battle pays, from the version the Event stores. A shared pool has no fixed share. */
export function victoryWorth(event:Pick<EventRecord,'scoringRules'|'competitionStyle'>|undefined):number|null{
  const points=seasonPointsFor(event?.scoringRules);
  if(!event||!points||event.competitionStyle==='FFA'&&event.scoringRules?.diplomacyEnabled)return null;
  return points.mainEvent.participation+mainVictoryPoints(points,event.competitionStyle??null,false);
}

/** The contest itself: the leaders on their steps, everyone else below, and the viewer's own way up. */
export function SeasonStanding({snapshot:s,next,openPlayer,enter}:{snapshot:LeagueSnapshot;next:EventRecord|undefined;openPlayer:(id:string)=>void;enter:()=>void}){
  const rows=s.standings,viewerId=s.viewer?.playerId,leaders=rows.slice(0,3).filter(row=>(row.leaguePoints??0)>0);
  const rankOf=(row:PlayerRecord)=>row.rank??rows.indexOf(row)+1;
  const steps=[1,0,2].flatMap(place=>leaders[place]?[{row:leaders[place],place}]:[]);
  const at=rows.findIndex(row=>row.playerId===viewerId),own=rows[at],points=own?.leaguePoints??0;
  const above=own&&rows.slice(0,at).reverse().find(row=>rankOf(row)<rankOf(own)),below=own&&rows.slice(at+1).find(row=>rankOf(row)>rankOf(own));
  const gap=above?(above.leaguePoints??0)-points:0,worth=victoryWorth(next);
  const pointsWord=(value:number)=>formatLeaguePoints(value)+(value===1?' point':' points');
  return <section className="season-standing" aria-label="Season standing">
    <header className="retainer-cornice"><h2>Season Standing</h2><p>First at the end is Champion of {s.season?.name}</p></header>
    <div className="standing-hall">
      {s.emperor&&<button type="button" className={'standing-throne'+(s.emperor.playerId===viewerId?' mine':'')} onClick={()=>openPlayer(s.emperor!.playerId)}>
        <Crown size={24} aria-label="Emperor"/><strong>{s.emperor.steamName}</strong><small>{winLoss(s.emperor)} · {pointsWord(s.emperor.leaguePoints??0)}</small></button>}
      {steps.length>0?<ol className="standing-podium">{steps.map(({row,place})=>
        <li key={row.playerId} className={'step-'+(place+1)+(row.playerId===viewerId?' mine':'')}><button type="button" onClick={()=>openPlayer(row.playerId)}>
          <StoneArch mark={new Player(row).initials}/><strong>{row.steamName}{row.playerId===viewerId&&<span className="visually-hidden"> (you)</span>}</strong>
          <span className="standing-step"><b><span className="visually-hidden">Place </span>{numeral(rankOf(row))}</b><em>{formatLeaguePoints(row.leaguePoints??0)}<small> points</small></em><small>{winLoss(row)}</small></span></button></li>)}</ol>
        :<p className="campaign-quiet">The steps are empty. The first victory takes the lead.</p>}
      {!s.enteredSeason?<div className="standing-way"><button type="button" className="campaign-enter" onClick={enter}>Enter Season {numeral(s.seasonPlan?.number??1)}<ArrowRight size={16} aria-hidden="true"/></button></div>
        :own&&(above||below)&&<div className="standing-way">
          {above?<><span><strong>{pointsWord(gap)}</strong> {gap===0?'apart: ':'to '}{above.steamName}</span>
            <i role="presentation" style={{'--way':((above.leaguePoints??0)>0?Math.min(100,Math.max(0,points/(above.leaguePoints??0)*100)):0)+'%'} as CSSProperties}/></>
            :<span><strong>You lead</strong>, {pointsWord(points-(below!.leaguePoints??0))} ahead of {below!.steamName}</span>}
          {worth!==null&&<span>Victory in {next!.title} brings <strong>{pointsWord(worth)}</strong></span>}</div>}
      {rows.length>leaders.length&&<SeasonLadder rows={rows.slice(leaders.length)} all={rows} offset={leaders.length} emperor={null} viewerId={viewerId} openPlayer={openPlayer}/>}
    </div>
  </section>;
}
