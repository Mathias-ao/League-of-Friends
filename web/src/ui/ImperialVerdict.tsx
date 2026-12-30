import {VerdictDetail} from './VerdictDetail';
import {Coins,Crown} from 'lucide-react';
import {isWarmupMatch,officialWinners,type EventRoundoff,type ViewerStanding,type EventTreasury as Rewards,type MatchRecord,type PlayerRecord} from '../domain/league';
import {battleState} from '../domain/battleRegister';

import {formatLeaguePoints} from '../domain/seasonPoints';
import {RoundTableBanner} from './RoundTableSeats';
import {EventRoundoffShowcase} from './EventRoundoffShowcase';
import {EventTreasury} from './EventTreasury';
import {VerdictHonours} from './VerdictHonours';

import {Laurels} from './VerdictArt';
import './ImperialVerdict.css';

type Row=EventRoundoff['points'][number];
export const total=(row:Row)=>row.warmup+row.main+row.placement+row.emperor;

type Development={art:'seal';recipient:string}|{art:'standard'|'mercy';recipient:string;title:string;proclamation:string};
// Illustration slots for the isolated visual fixture only. No fallback to profiles or hidden history.
export interface VerdictIllustration {
  viewerPunchUpMatchId?:string;
  gallery?:readonly Development[];
  rewards?:ReadonlyMap<string,Rewards>;
}
export function Gallery({entries}:{entries?:readonly Development[]}){
  if(!entries?.length)return null;
  return <section className="illuminations">
    <h3>Glory and Infamy</h3>
    {entries?<div>{entries.map((entry,i)=><figure key={i}>
      <div className={'miniature '+entry.art} aria-hidden="true"/>
      <figcaption>{entry.art==='seal'?<><strong>A sealed chapter</strong><p>The deeds of {entry.recipient} have set something greater in motion.</p></>:
        <><strong>{entry.title}</strong><b>{entry.recipient}</b><p>{entry.proclamation}</p></>}</figcaption>
    </figure>)}</div>:<p>Event honours are unavailable.</p>}
  </section>;
}

function Reward({treasury,openMatch,illustratedPunchUp}:{illustratedPunchUp?:string;treasury:Rewards;openMatch:(id:string)=>void}){
  const amount=treasury.total.toLocaleString()+' Gold';
  return <VerdictDetail className="verdict-gold" label={amount+' · Gold breakdown'} button={<><Coins size={18}/>{amount}</>}>
    <EventTreasury illustratedPunchUp={illustratedPunchUp} treasury={treasury} ready openMatch={openMatch}/>
  </VerdictDetail>;
}

const signed=(value:number)=>(value>0?'+':'')+formatLeaguePoints(value);

function movement(standing?:ViewerStanding){
  if(standing?.state!=='RANKED'||![standing.before,standing.after].every(n=>Number.isSafeInteger(n)&&n>0))return;
  const gain=standing.before-standing.after;
  const count=Math.abs(gain);
  return {gain,label:(gain>0?'Up ':'Down ')+count+(count===1?' place':' places')+' in the Season'};
}

function Earnings({me,battles,viewer,campaign,final,official}:{official:EventRoundoff['officialBattles'];me:Row;battles:MatchRecord[];viewer:string;
  campaign?:ReturnType<typeof movement>;final:boolean}){
  const played=new Set(battles.filter(m=>officialWinners(m)?.length&&m.participants.some(p=>p.playerId===viewer))
    .map(m=>official?.find(row=>row.matchId===m.matchId))
    .filter(row=>row?.pointsState==='COMPLETE').map(row=>row?.act));
  const lines:[string,number][]=[];
  if(me.warmup!==0||played.has('WARMUP'))lines.push(['Warmup',me.warmup]);
  if(me.main!==0||played.has('MAIN'))lines.push(['Main Battle',me.main]);
  if(me.placement!==0)lines.push(['Placement',me.placement]);
  if(me.emperor!==0)lines.push(['Emperor adjustment',me.emperor]);
  return <VerdictDetail className="verdict-points" label={signed(total(me))+' Season Points'+(campaign?.gain?' · '+campaign.label:'')+' · Points breakdown'+(final?'':' · provisional')}
    button={<><strong>{signed(total(me))}{!!campaign?.gain&&<sup aria-hidden="true">{campaign.gain>0?'↑':'↓'}{Math.abs(campaign.gain)}</sup>}</strong>Season Points{!final?' · provisional':''}</>}>
    <dl className="points-lines">{lines.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{signed(value)}</dd></div>)}
      <div><dt>Total</dt><dd>{signed(total(me))}</dd></div>
    </dl>
  </VerdictDetail>;
}

export function ImperialVerdict({roundoff,rows,viewer,players,final,status,leaders,battles,openMatch,illustration,pending,suspended,unranked,retryStanding,checking}:{
  unranked?:boolean;retryStanding?:()=>void;checking?:boolean;
  roundoff?:EventRoundoff;rows:Row[];viewer:string;players:Map<string,PlayerRecord>;final:boolean;status:string;
  leaders:string[];battles:MatchRecord[];openMatch:(id:string)=>void;
  illustration?:VerdictIllustration;pending?:React.ReactNode;suspended:boolean;
}){
  const me=rows.find(row=>row.playerId===viewer);
  const standing=roundoff?.viewerStanding;
  const campaign=final&&!unranked?movement(standing):undefined;
  const missing=final&&!unranked&&!campaign&&standing?.state!=='UNRANKED'&&standing?.state!=='BASELINE';
  const reward=roundoff?.viewerTreasury;
  const name=(id:string)=>players.get(id)?.steamName??'Player';
  // No main Battle, so no verdict on one: a sober line and the Warmups, without podium, laurels or a winner.
  if(roundoff?.mainNotPlayed){
    const bouts=battles.filter(isWarmupMatch);
    return <section className="event-roundoff verdict verdict-unplayed"><p className="unplayed-line">The main Battle of this Event did not take place.</p>
      {bouts.length>0&&<><h3>Warmups</h3><ul>{bouts.map(match=>{const won=officialWinners(match);return <li key={match.matchId}><button type="button" className="text-button" onClick={()=>openMatch(match.matchId)}>{match.participants.map(player=>player.steamName).join(' vs ')}<span>{won?match.participants.filter(player=>won.includes(player.playerId)).map(player=>player.steamName).join(' & ')+' won':battleState(match,Date.now()).label}</span></button></li>;})}</ul></>}
      {me&&total(me)>0&&<p>You earned {formatLeaguePoints(total(me))} Season {total(me)===1?'Point':'Points'} in the Warmups.</p>}
      {reward&&reward.total>0&&<Reward treasury={reward} openMatch={openMatch}/>}</section>;
  }
  return <section className="event-roundoff verdict">
    <section className="victory">
      <h3>Event standings</h3><p>{status}</p>
      <ol className="podium">{rows.map(row=>{
        const player=players.get(row.playerId);
        const rank=1+rows.findIndex(other=>Math.abs(total(other)-total(row))<1e-9);
        const own=row.playerId===viewer;
        const victor=rank===1&&final;
        return <li key={row.playerId} data-rank={rank} className={rank<=3?'medallist':'runner'}>
          <div className="crest">
            {victor&&<><Laurels/><Crown size={24}/></>}
            {player&&<RoundTableBanner player={player}/>}
          </div>
          <div className="plinth">
            <b>#{rank}</b><strong>{name(row.playerId)}{own?' · You':''}</strong>
            <span>{formatLeaguePoints(total(row))} <small>pts</small></span>
          </div>
        </li>;
      })}</ol>
      {leaders.length>0&&<p className="victory-line">{leaders.length===1?leaders[0]+' wins the Event':leaders.join(' and ')+' finish level on points'}</p>}
    </section>
    <section className="season-gain" data-available={!!roundoff}>
      <h3>Your Campaign</h3>
      {pending??(roundoff?<div className="campaign-earnings">
        {me?<Earnings official={roundoff.officialBattles} me={me} battles={battles} viewer={viewer} campaign={campaign} final={final}/>:<p>No points have settled for you yet.</p>}
        {reward&&<Reward treasury={reward} openMatch={openMatch} illustratedPunchUp={illustration?.viewerPunchUpMatchId}/>}
      </div>:<p>{suspended?'The Imperial Verdict is unavailable.':'Points appear here as Battle results settle.'}</p>)}
      {!reward&&<small className="reward-status">{roundoff||suspended?'Event Gold unavailable':'Event Gold pending'}</small>}
      {me&&missing&&<small role="status">Season rank comparison unavailable. {retryStanding&&
        <button type="button" className="text-button" disabled={checking} onClick={retryStanding}>{checking?'Checking…':'Retry standings'}</button>}</small>}
    </section>
    {pending==null&&<><VerdictHonours honours={roundoff?.honours} name={name}/><Gallery entries={roundoff?illustration?.gallery:undefined}/></>}
    <EventRoundoffShowcase order={rows.map(row=>row.playerId)} items={roundoff?.showcase} matches={battles} players={[...players.values()]} openMatch={openMatch}/>
  </section>;
}
