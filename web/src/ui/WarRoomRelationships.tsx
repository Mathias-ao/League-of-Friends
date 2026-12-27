import {useId,useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Player,type PlayerRecord} from '../domain/league';
import {relationshipStages} from '../domain/retainerStanding';
import {relationshipTracks,type Milestone,type RelationshipMark,type Track,type VisiblePair} from '../domain/warRoomPresentation';
import {RelationshipInsignia} from './RelationshipInsignia';
import {HeraldicShield,WarArch} from './RetainerPortrait';

export {relationshipTracks as tracks};
export type {Milestone,RelationshipMark,Track,VisiblePair} from '../domain/warRoomPresentation';
const tracks=relationshipTracks;
export const trackName={bond:'Bond',rivalry:'Rivalry',hostility:'Hostility'};
// Design 10 §3: the four public milestones can be read before attainment.
// A fifth milestone is only shown when its standing is already disclosed.
const stages={
  bond:[
    ['Goodwill','A Retainer has offered meaningful help.'],
    ['Fellowship','Assistance has become a recurring part of their shared history.'],
    ['Fealty','Substantial support has been answered with service in return.'],
    ['Shield Brother','A lasting fellowship proven by their service to one another.'],
  ],
  rivalry:[
    ['Friction','A particular opponent has begun to stand out.'],
    ['Competing','Repeated contests have given the opposition a history.'],
    ['Rivalry','Each has answered the other’s deliberate challenge and resistance.'],
    ['Nemesis','A defining opponent, recognised through sustained and distinctive competition.'],
  ],
  hostility:[
    ['Grudge','A distinctive act has left a directed grievance.'],
    ['Bad Blood','Further personal antagonism has deepened the grievance.'],
    ['Enmity','Distinctive antagonism has become an established part of their history.'],
    ['Blood Feud','An enduring and severe antagonism established through their shared history.'],
  ],
} as const;

/** `track` and `stage` are given only when the source names what the encounter contributed to. */
export type SharedAccount={title:string;text:string;track?:Track;stage?:Milestone};

const pairId=(a:string,b:string)=>[a,b].sort().join(':');
export const keyOf=(pair:VisiblePair)=>pairId(...pair.ids);
export const playerName=(player:PlayerRecord)=>new Player(player).name;
export const stageName=(mark:RelationshipMark)=>mark.stage===5&&mark.track!=='hostility'
  ?relationshipStages[mark.track==='bond'?'BOND':'RIVALRY'][5]
  :stages[mark.track][mark.stage-1]?.[0]??'Pending';
export const pairFor=(pairs:VisiblePair[],a:string,b:string)=>pairs.find(pair=>keyOf(pair)===pairId(a,b));
const highest=(pair:VisiblePair)=>Math.max(...pair.marks.map(mark=>Math.min(mark.stage,4)));
const developed=(pair:VisiblePair)=>pair.marks.flatMap(mark=>mark.developedAt?[mark.developedAt]:[]).sort().at(-1)??'';
export const rankPairs=(pairs:VisiblePair[])=>[...pairs].sort((a,b)=>
  highest(b)-highest(a)||developed(b).localeCompare(developed(a))||keyOf(a).localeCompare(keyOf(b)));

/** Which established tracks light a niche, the most developed first. */
export const lightOf=(marks:readonly RelationshipMark[])=>[...marks].filter(mark=>mark.stage>=3)
  .sort((a,b)=>Math.min(b.stage,4)-Math.min(a.stage,4)||tracks.indexOf(a.track)-tracks.indexOf(b.track)).map(mark=>mark.track);
export const TrackEmblem=({track,stage,size=26}:{track:Track;stage?:number;size?:number})=><RelationshipInsignia track={track} stage={stage} height={size}/>;

export function RelationshipMarks({marks}:{marks:RelationshipMark[]}){
  // The same standing in both directions is told once.
  const same=(mark:RelationshipMark)=>marks.find(other=>other!==mark&&other.track===mark.track&&other.stage===mark.stage&&!!other.direction&&!!mark.direction);
  return <span className="ico-mark-list">{marks.filter(mark=>mark.direction!=='INCOMING'||!same(mark)).map(mark=><span key={mark.track+':'+(mark.direction??'')} data-track={mark.track} data-stage={mark.stage}>
    <TrackEmblem track={mark.track} stage={mark.stage} size={30}/>{stageName(mark)}
    {mark.direction&&<span className="ico-direction">{same(mark)?'· both ways':mark.direction==='OUTGOING'?'· yours':'· theirs'}</span>}
  </span>)}</span>;
}

/** Two Retainers side by side, each by their own shield. */
export const Duo=({left,right}:{left:PlayerRecord;right:PlayerRecord})=><span className="ico-duo"><HeraldicShield player={left}/><HeraldicShield player={right}/></span>;

export function RelationshipRegister({players,pairs,viewerId,open,supportedTracks=tracks}:{players:PlayerRecord[];pairs:VisiblePair[];
  supportedTracks?:readonly Track[];
  viewerId:string;open:(pair:VisiblePair)=>void}){
  const [track,setTrack]=useState<Track|'all'>('all');
  const [retainer,setRetainer]=useState('');
  const [own,setOwn]=useState(false);
  const matches=rankPairs(pairs).filter(pair=>(track==='all'||pair.marks.some(mark=>mark.track===track))&&
    (!retainer||pair.ids.includes(retainer))&&(!own||pair.ids.includes(viewerId)));
  return <>
    <div className="ico-register-filters">
      <label>Relationship type<select aria-label="Relationship type" value={track} onChange={event=>setTrack(event.target.value as Track|'all')}>
        <option value="all">All types</option>{tracks.map(id=><option key={id} value={id} disabled={!supportedTracks.includes(id)}>{trackName[id]}{!supportedTracks.includes(id)&&' · Pending'}</option>)}
      </select></label>
      <label>Retainer<select aria-label="Retainer" value={retainer} onChange={event=>setRetainer(event.target.value)}>
        <option value="">All Retainers</option>{players.map(player=><option key={player.playerId} value={player.playerId}>{playerName(player)}</option>)}
      </select></label>
      <label className="ico-own-filter"><input type="checkbox" checked={own} onChange={event=>setOwn(event.target.checked)}/>My relationships</label>
    </div>
    {matches.length?<RelationshipList players={players} pairs={matches} open={open}/>:<p>No established relationships match this view.</p>}
  </>;
}

export function RelationshipList({players,pairs,open}:{players:PlayerRecord[];pairs:VisiblePair[];open:(pair:VisiblePair)=>void}){
  const byId=new Map(players.map(player=>[player.playerId,player]));
  return <ul className="ico-relationship-list">{pairs.map(pair=><li key={keyOf(pair)}>
    <button type="button" onClick={()=>open(pair)}>
      <Duo left={byId.get(pair.ids[0])!} right={byId.get(pair.ids[1])!}/>
      <span><strong>{pair.ids.map(id=>playerName(byId.get(id)!)).join(' & ')}</strong><RelationshipMarks marks={pair.marks}/></span><ArrowRight size={16} aria-hidden="true"/>
    </button>
  </li>)}</ul>;
}

/** One track as a heraldic path. Its four public milestones stand in a row; the one held is lit and named, and the words of a milestone
 * appear when it is chosen, focused or pointed at. A shield under a milestone tells whose standing reaches it, so neither side is taken for both. */
function HeraldicPath({track,marks,left,right,pending}:{track:Track;marks:RelationshipMark[];left:PlayerRecord;right:PlayerRecord;pending?:boolean}){
  const words=useId();
  const current=marks.length?Math.max(...marks.map(mark=>mark.stage)):0;
  const [chosen,setChosen]=useState(0);
  const steps:(readonly [string,string])[]=[...stages[track],...(current===5&&track!=='hostility'?[[stageName({track,stage:5}),''] as const]:[])];
  const shown=chosen||current||1;
  return <section className="ico-path" data-track={track} aria-label={trackName[track]}>
    <header><h4>{trackName[track]}</h4>{!current&&<span>{pending?'Current standing pending':'Unestablished'}</span>}</header>
    <ol>{steps.map(([name],index)=>{
      const step=index+1,holders=marks.filter(mark=>mark.stage===step&&mark.direction);
      return <li key={name} data-earned={step<=current?'true':undefined} aria-current={step===current?'step':undefined}>
        <button type="button" aria-pressed={step===shown} aria-describedby={step===shown?words:undefined} onClick={()=>setChosen(step)} onFocus={()=>setChosen(step)}
          onPointerEnter={event=>{if(event.pointerType==='mouse')setChosen(step);}}>
          <RelationshipInsignia track={track} stage={step} form="relief" height={[66,76,86,104,104][index]}/>
          <strong>{name}</strong>{step<=current&&<span className="visually-hidden">{step===current?' (current)':' (reached)'}</span>}</button>
        {holders.length>0&&<span className="ico-holders">{holders.map(mark=>{const holder=mark.direction==='OUTGOING'?left:right;
          return <span key={mark.direction}><HeraldicShield player={holder}/>{playerName(holder)}</span>;})}</span>}
      </li>;})}</ol>
    <p id={words}><strong>{steps[shown-1][0]}</strong> {steps[shown-1][1]}</p>
  </section>;
}

export function RelationshipSlide({left,right,pair,initialTrack,sharedAccounts,viewerId,accountsPending,standingPending,hostilityPending}:{
  left:PlayerRecord;right:PlayerRecord;pair?:VisiblePair;initialTrack?:Track;
  sharedAccounts:SharedAccount[];viewerId:string;
  accountsPending?:boolean;standingPending?:boolean;hostilityPending?:boolean;
}){
  const titleId=useId();
  const participant=left.playerId===viewerId||right.playerId===viewerId;
  const held=tracks.flatMap(track=>{const marks=pair?.marks.filter(mark=>mark.track===track)??[];
    return marks.length?[marks.reduce((high,mark)=>mark.stage>high.stage?mark:high)]:[];});
  const colours=lightOf(held);
  // The track that was asked for comes first; otherwise the most developed one.
  const first=initialTrack??[...held].sort((a,b)=>b.stage-a.stage)[0]?.track;
  return <section className="ico-relationship-slide" aria-labelledby={titleId}>
    <h3 id={titleId} className="visually-hidden">{playerName(left)} and {playerName(right)}</h3>
    <div className="ico-pair-portraits">
      <figure><WarArch player={left} held={colours}/><figcaption>{playerName(left)}</figcaption></figure>
      <div className="ico-pair-emblem">{held.length?held.map(mark=><span key={mark.track} data-track={mark.track}>
        <RelationshipInsignia track={mark.track} stage={mark.stage} form="relief" height={92}/>{stageName(mark)}</span>):<span>{standingPending?'Pending':'No established relationship'}</span>}</div>
      <figure><WarArch player={right} held={colours}/><figcaption>{playerName(right)}</figcaption></figure>
    </div>
    <div className="ico-paths">{[...tracks].sort((a,b)=>Number(b===first)-Number(a===first)).map(track=>
      <HeraldicPath key={track} track={track} left={left} right={right} pending={standingPending||track==='hostility'&&hostilityPending} marks={pair?.marks.filter(mark=>mark.track===track)??[]}/>)}</div>
    {standingPending&&<p className="ico-source-state">Some current standings are pending.</p>}
    <section className="ico-shared-account">
      <h4>Their shared history</h4>
      {participant&&sharedAccounts.length?<ol>{sharedAccounts.map(account=><li key={account.title}>
          {account.track&&<RelationshipInsignia track={account.track} stage={account.stage} height={38}/>}<div><strong>{account.title}</strong><p>{account.text}</p></div></li>)}</ol>
        :<p>{participant?(accountsPending?'Qualifying shared history is pending.':'No qualifying shared history is shown for this pair.'):'Shared accounts are reserved for the Retainers involved.'}</p>}
    </section>
  </section>;
}
