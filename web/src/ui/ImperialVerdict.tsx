import {useState} from 'react';
import {ArrowRight,Coins,Crown,ScrollText} from 'lucide-react';
import {isWarmupMatch,officialWinners,type EventRoundoff,type EventTreasury as Rewards,type MatchRecord,type PlayerRecord} from '../domain/league';
import {battleState} from '../domain/battleRegister';

import {formatLeaguePoints} from '../domain/seasonPoints';
import {BattleOverlay} from './BattleOverlay';
import {RoundTableBanner} from './RoundTableSeats';
import {EventRoundoffShowcase} from './EventRoundoffShowcase';
import {EventTreasury} from './EventTreasury';
import {VerdictHonours} from './VerdictHonours';

import {Laurels} from './VerdictArt';
import './ImperialVerdict.css';

type Row=EventRoundoff['points'][number];
export const total=(row:Row)=>row.warmup+row.main+row.placement+row.emperor;
type Standing={rank:number;points:number};
type Development={art:'seal';recipient:string}|{art:'standard'|'mercy';recipient:string;title:string;proclamation:string};
// Illustration slots for the isolated visual fixture only. No fallback to profiles or hidden history.
export interface VerdictIllustration {
  viewerPunchUpMatchId?:string;
  campaign?:{before:Standing;after:Standing};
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
  const [open,setOpen]=useState(false);
  const [hover,setHover]=useState<{left:number;top:number;bottom:number}|null>(null);
  const panel=<EventTreasury illustratedPunchUp={illustratedPunchUp} treasury={treasury} ready openMatch={openMatch}/>;
  return <div className="verdict-gold" onPointerLeave={()=>setHover(null)}>
    <button aria-haspopup="dialog" onClick={()=>{setHover(null);setOpen(true);}}
      onPointerEnter={e=>{
        if(e.pointerType!=='mouse'||open)return;
        const rect=e.currentTarget.getBoundingClientRect();
        setHover({left:Math.max(8,Math.min(window.innerWidth-328,rect.left+rect.width/2-160)),top:rect.bottom,bottom:window.innerHeight-rect.top});
      }} onKeyDown={e=>{if(e.key==='Escape'&&hover){e.preventDefault();e.stopPropagation();setHover(null);}}}>
      <Coins size={13}/>{treasury.total.toLocaleString()} Gold
    </button>
    {hover&&<div className="gold-hover" style={{left:hover.left,...(hover.top>window.innerHeight/2?{bottom:hover.bottom}:{top:hover.top})}}>{panel}</div>}
    {open&&<BattleOverlay title="Event Gold" onClose={()=>setOpen(false)}>{panel}</BattleOverlay>}
  </div>;
}

function Movement({campaign}:{campaign:NonNullable<VerdictIllustration['campaign']>}){
  const gain=campaign.before.rank-campaign.after.rank;
  return <div className="movement">
    {([campaign.before,campaign.after]).map((standing,i)=><div key={i}>
      <small>{i?'After':'Before'}</small><b>#{standing.rank}</b><span>{formatLeaguePoints(standing.points)} pts</span>
    </div>)}
    <span><ArrowRight size={18}/>{gain===0?'Unchanged':(gain>0?'Up ':'Down ')+Math.abs(gain)}</span>
  </div>;
}

export function ImperialVerdict({roundoff,rows,viewer,players,final,status,leaders,battles,openMatch,illustration,pending,suspended}:{
  roundoff?:EventRoundoff;rows:Row[];viewer:string;players:Map<string,PlayerRecord>;final:boolean;status:string;
  leaders:string[];battles:MatchRecord[];openMatch:(id:string)=>void;
  illustration?:VerdictIllustration;pending?:React.ReactNode;suspended:boolean;
}){
  const [panel,setPanel]=useState<'points'>();
  const me=rows.find(row=>row.playerId===viewer);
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
        const treasury=own?reward:illustration?.rewards?.get(row.playerId);
        const victor=rank===1&&final;
        return <li key={row.playerId} data-rank={rank} className={rank<=3?'medallist':'runner'}>
          <div className="crest">
            {victor&&<><Laurels/><Crown size={24}/></>}
            {player&&<RoundTableBanner player={player}/>}
          </div>
          <div className="plinth">
            <b>#{rank}</b><strong>{name(row.playerId)}{own?' · You':''}</strong>
            <span>{formatLeaguePoints(total(row))} <small>pts</small></span>
            {treasury&&<Reward illustratedPunchUp={own?illustration?.viewerPunchUpMatchId:undefined} treasury={treasury} openMatch={openMatch}/>}
          </div>
        </li>;
      })}</ol>
      {leaders.length>0&&<p className="victory-line">{leaders.length===1?leaders[0]+' wins the Event':leaders.join(' and ')+' finish level on points'}</p>}
      {!me&&reward&&<Reward treasury={reward} openMatch={openMatch}/>}
    </section>
    <section className="season-gain" data-available={!!roundoff}>
      <h3>The Season Campaign</h3>
      {pending??(roundoff?<><div className="season-totals">
        {me&&<div><strong>{total(me)>0?'+':''}{formatLeaguePoints(total(me))}</strong>Season Points{!final?' · provisional':''}</div>}
        {illustration?.campaign?<Movement campaign={illustration.campaign}/>:me&&<small>Season standings history unavailable</small>}
      </div>
      {rows.length?<button className="text-button" onClick={()=>setPanel('points')} aria-haspopup="dialog"><ScrollText size={16}/>Points breakdown</button>:<p>No points have settled yet.</p>}
      </>:<p>{suspended?'The Imperial Verdict is unavailable.':'Points appear here as Battle results settle.'}</p>)}
      {!reward&&<small className="reward-status">{roundoff||suspended?'Event Gold unavailable':'Event Gold pending'}</small>}
      {roundoff&&panel==='points'&&<BattleOverlay title="Points breakdown" wide onClose={()=>setPanel(undefined)}>
        <div className="event-points-scroll"><table className="event-points"><caption>Points earned in this Event</caption>
          <thead><tr>{['Player','Warmup','Main','Placement','Emperor','Total'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.playerId} className={row.playerId===viewer?'is-yours':''}>
            <th scope="row">{name(row.playerId)}</th>{[row.warmup,row.main,row.placement,row.emperor,total(row)].map((value,i)=><td key={i}>{formatLeaguePoints(value)}</td>)}
          </tr>)}</tbody>
        </table></div>
      </BattleOverlay>}
    </section>
    {pending==null&&<><VerdictHonours honours={roundoff?.honours} name={name}/><Gallery entries={roundoff?illustration?.gallery:undefined}/></>}
    <EventRoundoffShowcase items={roundoff?.showcase} matches={battles} players={[...players.values()]} openMatch={openMatch}/>
  </section>;
}
