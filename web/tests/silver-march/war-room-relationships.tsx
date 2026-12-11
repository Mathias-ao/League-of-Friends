import {useId,useState} from 'react';
import {Shield,Skull,Swords} from 'lucide-react';
import {Player,type PlayerRecord} from '../../src/domain/league';
import {RetainerPortrait} from '../../src/ui/RetainerPortrait';

export const tracks=['bond','rivalry','hostility'] as const;
export type Track=typeof tracks[number];
export const trackName={bond:'Bond',rivalry:'Rivalry',hostility:'Hostility'};
const emblems={bond:Shield,rivalry:Swords,hostility:Skull};
// Design 10 §3: the four public milestones can be read before attainment.
// The preview has no disclosed legendary milestone records.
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

export type Milestone=1|2|3|4;
export type RelationshipMark={track:Track;stage:Milestone;developedAt:string};
export type PublicPair={ids:readonly [string,string];marks:RelationshipMark[]};
export type SharedAccount={title:string;text:string};

const pairId=(a:string,b:string)=>[a,b].sort().join(':');
export const keyOf=(pair:PublicPair)=>pairId(...pair.ids);
export const playerName=(player:PlayerRecord)=>new Player(player).name;
export const stageName=(mark:RelationshipMark)=>stages[mark.track][mark.stage-1][0];
export const pairFor=(pairs:PublicPair[],a:string,b:string)=>pairs.find(pair=>keyOf(pair)===pairId(a,b));
const highest=(pair:PublicPair)=>Math.max(...pair.marks.map(mark=>mark.stage));
const developed=(pair:PublicPair)=>pair.marks.map(mark=>mark.developedAt).sort().at(-1)??'';
export const rankPairs=(pairs:PublicPair[])=>[...pairs].sort((a,b)=>
  highest(b)-highest(a)||developed(b).localeCompare(developed(a))||keyOf(a).localeCompare(keyOf(b)));

// Separate, explicitly fictional public projection for the visual review. Never sourced from private directions.
const specimen=(a:string,b:string,values:readonly [Track,Milestone,string][]):PublicPair=>({
  ids:['silver-'+a,'silver-'+b],marks:values.map(([track,stage,developedAt])=>({track,stage,developedAt})),
});
const silverMarchPairs=[
  specimen('duncan','baldwin',[['rivalry',3,'2026-11-21'],['bond',3,'2026-09-05']]),
  specimen('aldric','duncan',[['rivalry',4,'2026-11-19'],['bond',2,'2026-11-02']]),
  specimen('duncan','edmund',[['hostility',3,'2026-11-14'],['rivalry',2,'2026-09-02']]),
  specimen('baldwin','geoffrey',[['hostility',4,'2026-11-12'],['rivalry',3,'2026-11-04']]),
  specimen('edmund','frederic',[['bond',4,'2026-11-17']]),
  specimen('aldric','cedric',[['bond',3,'2026-11-20']]),
  specimen('baldwin','frederic',[['rivalry',3,'2026-10-19']]),
  specimen('cedric','geoffrey',[['hostility',2,'2026-10-10']]),
];

export function fictionalPairs(players:PlayerRecord[],occupied:boolean){
  const roster=new Set(players.map(player=>player.playerId));
  return occupied?silverMarchPairs.filter(pair=>pair.ids.every(id=>roster.has(id))):[];
}

export function TrackEmblem({track,size=18}:{track:Track;size?:number}){
  const Icon=emblems[track];
  return <Icon size={size} strokeWidth={1.5} aria-hidden="true"/>;
}

export function RelationshipMarks({marks}:{marks:RelationshipMark[]}){
  return <span className="ico-mark-list">{marks.map(mark=><span key={mark.track} data-track={mark.track}>
    <TrackEmblem track={mark.track} size={14}/>{stageName(mark)}
  </span>)}</span>;
}

export function RelationshipRegister({players,pairs,viewerId,open}:{players:PlayerRecord[];pairs:PublicPair[];
  viewerId:string;open:(pair:PublicPair)=>void}){
  const [track,setTrack]=useState<Track|'all'>('all');
  const [retainer,setRetainer]=useState('');
  const [own,setOwn]=useState(false);
  const matches=rankPairs(pairs).filter(pair=>(track==='all'||pair.marks.some(mark=>mark.track===track))&&
    (!retainer||pair.ids.includes(retainer))&&(!own||pair.ids.includes(viewerId)));
  return <>
    <div className="ico-register-filters">
      <label>Relationship type<select aria-label="Relationship type" value={track} onChange={event=>setTrack(event.target.value as Track|'all')}>
        <option value="all">All types</option>{tracks.map(id=><option key={id} value={id}>{trackName[id]}</option>)}
      </select></label>
      <label>Retainer<select aria-label="Retainer" value={retainer} onChange={event=>setRetainer(event.target.value)}>
        <option value="">All Retainers</option>{players.map(player=><option key={player.playerId} value={player.playerId}>{playerName(player)}</option>)}
      </select></label>
      <label className="ico-own-filter"><input type="checkbox" checked={own} onChange={event=>setOwn(event.target.checked)}/>My relationships</label>
    </div>
    {matches.length?<RelationshipList players={players} pairs={matches} open={open}/>:<p>No established relationships match this view.</p>}
  </>;
}

export function RelationshipList({players,pairs,open}:{players:PlayerRecord[];pairs:PublicPair[];open:(pair:PublicPair)=>void}){
  const byId=new Map(players.map(player=>[player.playerId,player]));
  return <ul className="ico-relationship-list">{pairs.map(pair=><li key={keyOf(pair)}>
    <button type="button" onClick={()=>open(pair)}>
      <strong>{pair.ids.map(id=>playerName(byId.get(id)!)).join(' · ')}</strong><RelationshipMarks marks={pair.marks}/>
    </button>
  </li>)}</ul>;
}

export function RelationshipSlide({left,right,pair,initialTrack,sharedAccounts,viewerId}:{
  left:PlayerRecord;right:PlayerRecord;pair?:PublicPair;initialTrack?:Track;
  sharedAccounts:SharedAccount[];viewerId:string;
}){
  const titleId=useId();
  const [focus,setFocus]=useState<Track>(initialTrack??[...(pair?.marks??[])].sort((a,b)=>b.stage-a.stage)[0]?.track??'rivalry');
  const participant=left.playerId===viewerId||right.playerId===viewerId;
  return <section className="ico-relationship-slide" aria-labelledby={titleId}>
    <h3 id={titleId}>Relationship progression</h3>
    <div className="ico-pair-portraits">
      <figure><RetainerPortrait player={left}/><figcaption>{playerName(left)}</figcaption></figure>
      <div className="ico-pair-emblem" data-track={focus}><TrackEmblem track={focus} size={44}/><span>{trackName[focus]}</span></div>
      <figure><RetainerPortrait player={right}/><figcaption>{playerName(right)}</figcaption></figure>
    </div>
    <div className="ico-paths">{tracks.map(track=>{
      const current=pair?.marks.find(mark=>mark.track===track)?.stage;
      return <section key={track} data-track={track} className="ico-path">
        <h4><button type="button" onClick={()=>setFocus(track)} aria-pressed={focus===track}><TrackEmblem track={track}/>{trackName[track]}</button></h4>
        <ol>{stages[track].map(([name,meaning],idx)=><li key={name}
          data-earned={current!==undefined&&idx<current?'true':undefined}
          aria-current={current===idx+1?'step':undefined}>
          <div className="ico-milestone-art"><TrackEmblem track={track} size={24}/></div>
          <strong>{name}</strong><p>{meaning}</p>
        </li>)}</ol>
      </section>;
    })}</div>
    <section className="ico-shared-account">
      <h4>Shared history</h4>
      {participant&&sharedAccounts.length?<ul>{sharedAccounts.map(account=><li key={account.title}><strong>{account.title}</strong><p>{account.text}</p></li>)}</ul>
        :<p>{participant?'No qualifying shared history is shown for this pair.':'Shared accounts are reserved for the Retainers involved.'}</p>}
    </section>
  </section>;
}
