import type {CSSProperties} from 'react';
import {ArrowRight} from 'lucide-react';
import {type EventRecord,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from '../domain/seasonPoints';
import {HeraldicShield} from './RetainerPortrait';
import {EmperorBanner,SeasonLadder} from './SeasonLadder';

/** What winning the next Main Battle pays, from the version the Event stores. A shared pool has no fixed share. */
export function victoryWorth(event:Pick<EventRecord,'scoringRules'|'competitionStyle'>|undefined):number|null{
  const points=seasonPointsFor(event?.scoringRules);
  if(!event||!points||event.competitionStyle==='FFA'&&event.scoringRules?.diplomacyEnabled)return null;
  return points.mainEvent.participation+mainVictoryPoints(points,event.competitionStyle??null,false);
}

/** The contest itself: the Emperor's banner, the viewer's own way up, and everyone by rank. */
export function SeasonStanding({snapshot:s,next,openPlayer,enter}:{snapshot:LeagueSnapshot;next:EventRecord|undefined;openPlayer:(id:string)=>void;enter:()=>void}){
  const rows=s.standings,viewerId=s.viewer?.playerId,rankOf=(row:PlayerRecord)=>row.rank??rows.indexOf(row)+1;
  const at=rows.findIndex(row=>row.playerId===viewerId),own=rows[at],points=own?.leaguePoints??0;
  const above=own&&rows.slice(0,at).reverse().find(row=>rankOf(row)<rankOf(own)),below=own&&rows.slice(at+1).find(row=>rankOf(row)>rankOf(own));
  const gap=above?(above.leaguePoints??0)-points:0,worth=victoryWorth(next);
  const pointsWord=(value:number)=>formatLeaguePoints(value)+(value===1?' point':' points');
  return <section className="season-standing" aria-label="Season standing">
    <header className="retainer-cornice"><h2>Season Standing</h2><p>First at the end is Champion of {s.season?.name}</p></header>
    <div className="standing-hall">
      {s.emperor&&<EmperorBanner emperor={s.emperor} mine={s.emperor.playerId===viewerId} openPlayer={openPlayer}/>}
      {!s.enteredSeason?<div className="standing-way"><button type="button" className="campaign-enter" onClick={enter}>Enter Season {numeral(s.seasonPlan?.number??1)}<ArrowRight size={16} aria-hidden="true"/></button></div>
        :own&&(above||below&&points>0)&&<div className="standing-way">
          {above?<><span><strong>{pointsWord(gap)}</strong> {gap===0?'apart: ':'to '}{above.steamName}</span>
            <span className="standing-pursuit" aria-hidden="true"><HeraldicShield player={own}/><i style={{'--way':((above.leaguePoints??0)>0?Math.min(100,Math.max(0,points/(above.leaguePoints??0)*100)):0)+'%'} as CSSProperties}/><HeraldicShield player={above}/></span></>
            :<span><strong>You lead</strong>, {pointsWord(points-(below!.leaguePoints??0))} ahead of {below!.steamName}</span>}
          {worth!==null&&<span>Victory in {next!.title} brings <strong>{pointsWord(worth)}</strong></span>}</div>}
      <SeasonLadder rows={rows} viewerId={viewerId} openPlayer={openPlayer}/>
    </div>
  </section>;
}
