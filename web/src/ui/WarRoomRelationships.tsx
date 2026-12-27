import {useId,useState} from 'react';
import {Shield,Skull,Swords} from 'lucide-react';
import {Player,type PlayerRecord} from '../domain/league';
import {relationshipStages} from '../domain/retainerStanding';
import {relationshipTracks,type RelationshipMark,type Track,type VisiblePair} from '../domain/warRoomPresentation';
import {WarArch} from './RetainerPortrait';

export {relationshipTracks as tracks};
export type {Milestone,RelationshipMark,Track,VisiblePair} from '../domain/warRoomPresentation';
const tracks=relationshipTracks;
export const trackName={bond:'Bond',rivalry:'Rivalry',hostility:'Hostility'};
const emblems={bond:Shield,rivalry:Swords,hostility:Skull};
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

export type SharedAccount={title:string;text:string};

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

export function TrackEmblem({track,size=18}:{track:Track;size?:number}){
  const Icon=emblems[track];
  return <Icon size={size} strokeWidth={1.5} aria-hidden="true"/>;
}

export function RelationshipMarks({marks}:{marks:RelationshipMark[]}){
  return <span className="ico-mark-list">{marks.map(mark=><span key={mark.track+':'+(mark.direction??'')} data-track={mark.track}>
    <TrackEmblem track={mark.track} size={14}/>{stageName(mark)}
    {mark.direction&&<span className="ico-direction">{mark.direction==='OUTGOING'?'· yours':'· theirs'}</span>}
  </span>)}</span>;
}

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
      <strong>{pair.ids.map(id=>playerName(byId.get(id)!)).join(' · ')}</strong><RelationshipMarks marks={pair.marks}/>
    </button>
  </li>)}</ul>;
}

export function RelationshipSlide({left,right,pair,initialTrack,sharedAccounts,viewerId,accountsPending,standingPending,hostilityPending}:{
  left:PlayerRecord;right:PlayerRecord;pair?:VisiblePair;initialTrack?:Track;
  sharedAccounts:SharedAccount[];viewerId:string;
  accountsPending?:boolean;standingPending?:boolean;hostilityPending?:boolean;
}){
  const titleId=useId();
  const [focus,setFocus]=useState<Track>(initialTrack??[...(pair?.marks??[])].sort((a,b)=>b.stage-a.stage)[0]?.track??'rivalry');
  const participant=left.playerId===viewerId||right.playerId===viewerId;
  return <section className="ico-relationship-slide" aria-labelledby={titleId}>
    <h3 id={titleId}>Relationship progression</h3>
    <div className="ico-pair-portraits">
      <figure><WarArch player={left} held={[focus]}/><figcaption>{playerName(left)}</figcaption></figure>
      <div className="ico-pair-emblem" data-track={focus}><TrackEmblem track={focus} size={44}/><span>{trackName[focus]}</span></div>
      <figure><WarArch player={right} held={[focus]}/><figcaption>{playerName(right)}</figcaption></figure>
    </div>
    <div className="ico-paths">{tracks.map(track=>{
      const marks=pair?.marks.filter(mark=>mark.track===track)??[];
      const current=marks.length?Math.max(...marks.map(mark=>mark.stage)):undefined;
      return <section key={track} data-track={track} className="ico-path">
        <h4><button type="button" onClick={()=>setFocus(track)} aria-pressed={focus===track}><TrackEmblem track={track}/>{trackName[track]}</button></h4>
        {track==='hostility'&&hostilityPending&&<p className="ico-source-state">Current standing pending.</p>}
        {marks.some(mark=>mark.direction)&&<RelationshipMarks marks={marks}/>}
        <ol>{stages[track].map(([name,meaning],idx)=><li key={name}
          data-earned={current!==undefined&&idx<current?'true':undefined}
          aria-current={current===idx+1?'step':undefined}>
          <div className="ico-milestone-art"><TrackEmblem track={track} size={24}/></div>
          <strong>{name}</strong><p>{meaning}</p>
        </li>)}{current===5&&track!=='hostility'&&<li data-earned="true" aria-current="step">
          <div className="ico-milestone-art"><TrackEmblem track={track} size={24}/></div>
          <strong>{stageName({track,stage:5})}</strong>
        </li>}</ol>
      </section>;
    })}</div>
    {standingPending&&<p className="ico-source-state">Some current standings are pending.</p>}
    <section className="ico-shared-account">
      <h4>Shared history</h4>
      {participant&&sharedAccounts.length?<ul>{sharedAccounts.map(account=><li key={account.title}><strong>{account.title}</strong><p>{account.text}</p></li>)}</ul>
        :<p>{participant?(accountsPending?'Qualifying shared history is pending.':'No qualifying shared history is shown for this pair.'):'Shared accounts are reserved for the Retainers involved.'}</p>}
    </section>
  </section>;
}
