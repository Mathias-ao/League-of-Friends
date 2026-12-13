import {useState} from 'react';
import {ArrowRight,BarChart3,Coins,Crown,ScrollText,Swords} from 'lucide-react';
import type {EventRoundoff,EventTreasury as Rewards,MatchRecord,PlayerRecord} from '../domain/league';
import {isMainEventMatch} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {BattleOverlay} from './BattleOverlay';
import {RoundTableBanner} from './RoundTableSeats';
import {EventRoundoffShowcase} from './EventRoundoffShowcase';
import {EventTreasury} from './EventTreasury';
import {ReckoningStatistics} from './ReckoningStatistics';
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
  if(entries?.length===0)return null;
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

export function ImperialVerdict({roundoff,rows,viewer,players,final,status,leaders,battles,winners,openMatch,illustration,pending,suspended}:{
  roundoff?:EventRoundoff;rows:Row[];viewer:string;players:Map<string,PlayerRecord>;final:boolean;status:string;
  leaders:string[];battles:MatchRecord[];winners:(m:MatchRecord)=>string[];openMatch:(id:string)=>void;
  illustration?:VerdictIllustration;pending?:React.ReactNode;suspended:boolean;
}){
  const [panel,setPanel]=useState<'points'|'reckoning'>();
  const me=rows.find(row=>row.playerId===viewer);
  const reward=roundoff?.viewerTreasury;
  const name=(id:string)=>players.get(id)?.steamName??'Player';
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
    <section className="evening">
      <h3>Battles of the Evening</h3>
      {battles.length?<ul className="event-official-results" aria-label="Official Battle results">
        {battles.map(match=>{
          const points=roundoff?.officialBattles?.find(row=>row.matchId===match.matchId)?.pointsState;
          const victors=winners(match);
          return <li key={match.matchId}><button title="Open Battle Statistics" onClick={()=>openMatch(match.matchId)}>
            <Swords size={16}/><span><b>{isMainEventMatch(match)?'Main Event':'Warmup'}</b>
            {match.participants.map(p=>p.steamName).join(' · ')}{match.aiOpponent&&' · AI'}</span>
            <span>{victors.length?victors.join(' & ')+' won':match.status==='DISPUTED'?'Under review':'Result pending'}
              {points==='PENDING'&&<small>Points pending</small>}{points==='PLACEMENTS_PENDING'&&<small>Placement points pending</small>}</span>
            <BarChart3 size={17} aria-label="Battle Statistics"/>
          </button></li>;
        })}</ul>:<p>No official Battle result is available yet.</p>}
      {!!roundoff?.reckoning?.length&&<button className="text-button" onClick={()=>setPanel('reckoning')}>Reckoning Statistics</button>}
      {panel==='reckoning'&&roundoff?.reckoning&&<BattleOverlay title="Reckoning Statistics" wide onClose={()=>setPanel(undefined)}>
        <ReckoningStatistics battles={roundoff.reckoning} openBattle={openMatch} names={new Map([...players].map(([id,p])=>[id,p.steamName]))}/>
      </BattleOverlay>}
    </section>
    <EventRoundoffShowcase items={roundoff?.showcase} matches={battles} players={[...players.values()]} openMatch={openMatch}/>
    {pending==null&&<Gallery entries={roundoff?illustration?.gallery:undefined}/>}
  </section>;
}
