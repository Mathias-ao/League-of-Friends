import {useEffect,useId,useRef,useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Player,type PlayerRecord} from '../domain/league';
import {relationshipStages} from '../domain/retainerStanding';
import {relationshipTracks,type Milestone,type RelationshipMark,type Track,type VisiblePair} from '../domain/warRoomPresentation';
import '../retainer-profile.css';
import {RelationshipInsignia} from './RelationshipInsignia';
import {HeraldicShield} from './RetainerPortrait';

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

/** One cord for each track between two Retainers, whatever both directions say. `holder` is the one side that holds it alone (0 or 1); without it
 * both do, or the source does not tell sides apart. `stage` is what the cord may claim for both; `top` is the highest standing, held by `higher`
 * alone where the two differ. */
export function cordsOf(pair:VisiblePair){
  return tracks.flatMap(track=>{
    const marks=pair.marks.filter(mark=>mark.track===track);
    if(!marks.length)return [];
    const mine=marks.find(mark=>mark.direction==='OUTGOING')?.stage??0,theirs=marks.find(mark=>mark.direction==='INCOMING')?.stage??0;
    const open=marks.find(mark=>!mark.direction)?.stage;
    if(open)return [{track,stage:open as number,top:open as number,holder:undefined,higher:undefined}];
    const top=Math.max(mine,theirs),higher=mine===theirs?undefined:mine>theirs?0:1;
    return [{track,stage:Math.min(mine,theirs)||top,top:top as number,holder:mine&&theirs?undefined:higher,higher}];
  });
}
export const TrackEmblem=({track,stage,size=26}:{track:Track;stage?:number;size?:number})=><RelationshipInsignia track={track} stage={stage} height={size}/>;

/** `names` are the two Retainers, the one whose view the directions take first. */
export function RelationshipMarks({marks,names}:{marks:RelationshipMark[];names:readonly [string,string]}){
  // The same standing in both directions is told once.
  const same=(mark:RelationshipMark)=>marks.find(other=>other!==mark&&other.track===mark.track&&other.stage===mark.stage&&!!other.direction&&!!mark.direction);
  return <span className="ico-mark-list">{marks.filter(mark=>mark.direction!=='INCOMING'||!same(mark)).map(mark=><span key={mark.track+':'+(mark.direction??'')} data-track={mark.track} data-stage={mark.stage}>
    <TrackEmblem track={mark.track} stage={mark.stage} size={30}/>{stageName(mark)}
    {mark.direction&&<span className="ico-direction">{same(mark)?'· mutual':'· '+names[mark.direction==='OUTGOING'?0:1]}</span>}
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
      <span><strong>{pair.ids.map(id=>playerName(byId.get(id)!)).join(' & ')}</strong><RelationshipMarks marks={pair.marks} names={[playerName(byId.get(pair.ids[0])!),playerName(byId.get(pair.ids[1])!)]}/></span><ArrowRight size={16} aria-hidden="true"/>
    </button>
  </li>)}</ul>;
}

/** What one track is between the two. The large insignia is the milestone they stand at; the four small ones are the way there, and choosing one
 * shows it in its place. */
function Standing({track,marks,left,right,pending}:{track:Track;marks:RelationshipMark[];left:PlayerRecord;right:PlayerRecord;pending?:boolean}){
  const current=marks.length?Math.max(...marks.map(mark=>mark.stage)):0;
  const [chosen,setChosen]=useState(0);
  const steps:(readonly [string,string])[]=[...stages[track],...(current===5&&track!=='hostility'?[[stageName({track,stage:5}),''] as const]:[])];
  const step=chosen||current,reached=step>0&&step<=current;
  const side=(direction:RelationshipMark['direction'])=>marks.find(mark=>mark.direction===direction);
  const mine=side('OUTGOING'),theirs=side('INCOMING');
  return <section className="ico-standing" data-track={track} aria-label={trackName[track]}>
    <h4>{trackName[track]}</h4>
    <div className="ico-standing-art" data-reached={reached?'true':undefined}><RelationshipInsignia track={track} stage={step||1} form="relief" height={150}/></div>
    <strong>{step?steps[step-1][0]:pending?'Pending':'Unestablished'}</strong>
    <p>{step?steps[step-1][1]:pending?'Current standing pending.':'Nothing has grown between them yet.'}</p>
    <ol>{steps.map(([name],index)=>{const at=index+1;return <li key={name} data-reached={at<=current?'true':undefined} aria-current={at===current?'step':undefined}>
      <button type="button" aria-label={name+(at===current?', where they stand':at<current?', reached':'')} title={name} aria-pressed={at===step} onClick={()=>setChosen(at===chosen?0:at)}>
        <RelationshipInsignia track={track} stage={at} form="relief" height={46}/></button></li>;})}</ol>
    {(mine||theirs)&&<dl>{[[left,mine] as const,[right,theirs] as const].map(([player,mark])=><div key={player.playerId}>
      <dt><HeraldicShield player={player}/>{playerName(player)}</dt><dd>{mark?stageName(mark):'Unestablished'}</dd></div>)}</dl>}
  </section>;
}

export function RelationshipSlide({left,right,pair,initialTrack,sharedAccounts,viewerId,accountsPending,standingPending,hostilityPending}:{
  left:PlayerRecord;right:PlayerRecord;pair?:VisiblePair;initialTrack?:Track;
  sharedAccounts:SharedAccount[];viewerId:string;
  accountsPending?:boolean;standingPending?:boolean;hostilityPending?:boolean;
}){
  const titleId=useId(),asked=useRef<HTMLDivElement>(null);
  const participant=left.playerId===viewerId||right.playerId===viewerId;
  // On a small screen the tracks stand below one another; the one that was asked for comes into view.
  useEffect(()=>{if(initialTrack)asked.current?.querySelector(`[data-track="${initialTrack}"]`)?.scrollIntoView?.({block:'nearest'});},[initialTrack]);
  return <div className="retainer-page-frame"><section className="retainer-page ico-relationship-slide" aria-labelledby={titleId}>
    <header className="ico-pair"><h3 id={titleId} className="visually-hidden">{playerName(left)} and {playerName(right)}</h3>
      <div><span>{playerName(left)}</span><HeraldicShield player={left}/></div><div><HeraldicShield player={right}/><span>{playerName(right)}</span></div></header>
    <div className="ico-standings" ref={asked}>{tracks.map(track=>
      <Standing key={track} track={track} left={left} right={right} pending={standingPending||track==='hostility'&&hostilityPending} marks={pair?.marks.filter(mark=>mark.track===track)??[]}/>)}</div>
    {standingPending&&<p className="ico-source-state">Some current standings are pending.</p>}
    <section className="ico-shared-account">
      <header className="profile-rule"><h3>Shared history</h3></header>
      {participant&&sharedAccounts.length?<ol>{sharedAccounts.map(account=><li key={account.title}>
          {account.track&&<RelationshipInsignia track={account.track} stage={account.stage} form="relief" height={58}/>}<div><strong>{account.title}</strong><p>{account.text}</p></div></li>)}</ol>
        :<p>{participant?(accountsPending?'Qualifying shared history is pending.':'No qualifying shared history is shown for this pair.'):'Shared accounts are reserved for the Retainers involved.'}</p>}
    </section>
  </section></div>;
}
