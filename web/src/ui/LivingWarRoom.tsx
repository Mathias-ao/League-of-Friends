import {useEffect,useId,useRef,useState,type ReactNode,type RefObject} from 'react';
import {ArrowDown,ArrowDownLeft,ArrowRight,ArrowUpRight,Castle,Swords,Trophy,X} from 'lucide-react';
import {Player,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {relationshipStages,trackTitle,type RetainerStanding} from '../domain/retainerStanding';
import seal from '../assets/brand/seal/aof-seal-mark.png';
import {GrandOpening} from './GrandOpening';
import {standingText,Unread,useOwnerRead} from './RevealedRetainer';
import {RetainerPortrait} from './RetainerPortrait';
import {Modal} from './Primitives';
import {WarRoomView,type ChallengeCounterpart} from './WarRoom';

const nameOf=(player:PlayerRecord)=>new Player(player).name;
const seenKey=(id:string)=>'aof-grand-opening-seen:'+id;
// Whether the ceremony has been watched is a per-browser convenience, never authority.
const seen=(id:string)=>{try{return localStorage.getItem(seenKey(id))==='1';}catch{return false;}};
const trophyNames=['Fast Castle','Wonder'] as const;
const threadTracks=['RIVALRY','BOND'] as const;

type Relationship=NonNullable<RetainerStanding['relationships']>[number];

/** Optional composition used only by the isolated design review. */
export interface WarRoomFrontPage {
  startInRoom:boolean;
  board:ReactNode;
  invitations:ReactNode;
  invitationLink:ReactNode;
  showBoard:()=>void;
  renderPlayer:(player:PlayerRecord)=>ReactNode;
}

/** Optional display content has no effect on access, selection, or eligibility. */
export type CeremonialDisplay={
  trophies?:Partial<Record<typeof trophyNames[number],{holder:string;record:string}>>;
  deed?:{title:string;description:string};
};

function wingOf(id:string){
  // A fixed wing per identity, independent of arrivals, results and standing.
  let hash=0x811c9dc5;
  for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),0x01000193);
  return ((hash>>>8)^hash)&1;
}

type PortraitBounds={x:number;y:number;width:number;bottom:number};

function Connections({hall,viewerId,selectedId,rows,direct}:{
  hall:RefObject<HTMLDivElement|null>;viewerId:string;selectedId:string;rows:Relationship[];direct:boolean;
}){
  const marker=useId();
  const [points,setPoints]=useState<{from:PortraitBounds;to:PortraitBounds;emperor:PortraitBounds|null;width:number;height:number}|null>(null);
  useEffect(()=>{
    const room=hall.current;
    if(!room)return;
    const plate=(id:string)=>[...room.querySelectorAll<HTMLButtonElement>('[data-retainer]')]
      .find(button=>button.dataset.retainer===id)?.querySelector('.portrait-alcove');
    const from=plate(viewerId),to=plate(selectedId),emperor=room.querySelector('.war-emperor');
    if(!from||!to)return;
    const measure=()=>{
      const frame=room.getBoundingClientRect();
      const bounds=(element:Element)=>{
        const rect=element.getBoundingClientRect();
        return {x:rect.left+rect.width/2-frame.left,y:rect.top+rect.height/2-frame.top,
          width:rect.width,bottom:rect.bottom-frame.top};
      };
      setPoints({from:bounds(from),to:bounds(to),emperor:emperor?bounds(emperor):null,width:frame.width,height:frame.height});
    };
    measure();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
    observer?.observe(room);
    observer?.observe(from);
    observer?.observe(to);
    if(emperor)observer?.observe(emperor);
    window.addEventListener('resize',measure);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[hall,viewerId,selectedId]);
  if(!points||!points.width||!points.height)return null;
  const {from,to,emperor,width,height}=points;
  return <svg className="war-connections" viewBox={'0 0 '+width+' '+height} aria-hidden="true">
    <defs>{rows.map((row,index)=><marker key={index} id={marker+index} markerWidth="7" markerHeight="7"
      refX="5" refY="3" orient="auto" markerUnits="strokeWidth">
      <path d="M1 0L6 3L1 6Z" className={'war-connector-tip '+row.track.toLowerCase()}/>
    </marker>)}</defs>
    {rows.map((row,index)=>{
      const [start,end]=row.direction==='OUTGOING'?[from,to]:[to,from];
      const dx=end.x-start.x;
      const aligned=Math.abs(dx)<12;
      const side=aligned?(start.x<width/2?1:-1):Math.sign(dx);
      const spread=(index-(rows.length-1)/2)*16;
      const x1=start.x+side*(start.width/2+5);
      const x2=end.x+(aligned?side:-side)*(end.width/2+8);
      const y1=start.y+spread,y2=end.y+spread;
      const middleX=(x1+x2)/2;
      if(direct){
        const path=aligned
          ? 'M'+x1+' '+y1+' Q'+(middleX+side*22)+' '+((y1+y2)/2)+' '+x2+' '+y2
          : 'M'+x1+' '+y1+' L'+x2+' '+y2;
        return <path key={index} d={path} className={'war-connector '+row.track.toLowerCase()} markerEnd={'url(#'+marker+index+')'}/>;
      }
      const bridge=emperor?emperor.width/2+12:0;
      const bridgeY=emperor?emperor.bottom+18+spread*.45:0;
      const bridgeStart=emperor?emperor.x-side*bridge:0;
      const bridgeEnd=emperor?emperor.x+side*bridge:0;
      const curve=12;
      const crossesEmperor=emperor&&Math.min(start.x,end.x)<emperor.x-emperor.width/2
        &&Math.max(start.x,end.x)>emperor.x+emperor.width/2;
      // Route round the principal portrait. The arrow remains visible at its destination.
      const path=aligned
        ? 'M'+x1+' '+y1+' C'+(x1+side*54)+' '+y1+' '+(x2+side*54)+' '+y2+' '+x2+' '+y2
        : crossesEmperor
          ? 'M'+x1+' '+y1+' Q'+bridgeStart+' '+y1+' '+bridgeStart+' '+(bridgeY-Math.sign(bridgeY-y1)*curve)
            +' Q'+bridgeStart+' '+bridgeY+' '+(bridgeStart+side*curve)+' '+bridgeY
            +' H'+(bridgeEnd-side*curve)+' Q'+bridgeEnd+' '+bridgeY+' '+bridgeEnd+' '+(bridgeY+Math.sign(y2-bridgeY)*curve)
            +' Q'+bridgeEnd+' '+y2+' '+x2+' '+y2
          : 'M'+x1+' '+y1+' C'+middleX+' '+y1+' '+middleX+' '+y2+' '+x2+' '+y2;
      return <path key={index} d={path} className={'war-connector '+row.track.toLowerCase()} markerEnd={'url(#'+marker+index+')'}/>;
    })}
  </svg>;
}

/** Relationships shown here come from the same owner-bound read as the accepted chamber. */
export function LivingWarRoom({snapshot,repository,openPlayer,openMatch,ceremonial,frontPage}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;openPlayer:(id:string)=>void;openMatch:(id:string)=>void;
  ceremonial?:CeremonialDisplay;
  frontPage?:WarRoomFrontPage;
}){
  const viewerId=snapshot.viewer!.playerId;
  const standing=useOwnerRead<RetainerStanding>(repository,viewerId,repository.myRetainerStanding?.bind(repository));
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [ledger,setLedger]=useState<{counterpart?:ChallengeCounterpart}|null>(null);
  const [ceremony,setCeremony]=useState(()=>!frontPage?.startInRoom&&!seen(viewerId));
  const [threads,setThreads]=useState<ReadonlySet<Relationship['track']>>(()=>new Set(threadTracks));
  const hall=useRef<HTMLDivElement>(null);
  const panelTitle=useRef<HTMLHeadingElement>(null);
  const selectedButton=useRef<HTMLButtonElement|null>(null);
  const panelId=useId();
  const emperor=snapshot.players.find(player=>player.playerId===snapshot.emperor?.playerId);
  const others=snapshot.players.filter(player=>player!==emperor)
    .sort((a,b)=>nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const selected=snapshot.players.find(player=>player.playerId===selectedId);
  const rows=standing.value?.relationships?.filter(row=>row.otherPlayerId===selectedId)??[];
  const connections=rows.filter(row=>row.state==='ESTABLISHED'&&(!frontPage||threads.has(row.track)));
  const close=()=>{setCeremony(false);try{localStorage.setItem(seenKey(viewerId),'1');}catch{/* revisitable anyway */}};
  const dismiss=()=>{setSelectedId(null);selectedButton.current?.focus();};
  useEffect(()=>{if(selectedId)panelTitle.current?.focus({preventScroll:true});},[selectedId]);
  // The drawer mounts the existing ledger and its authorization predicates.
  const showLedger=()=>setLedger({});
  const closeLedger=()=>setLedger(null);
  const retainer=(player:PlayerRecord,central=false)=><button type="button" key={player.playerId}
    className={'war-retainer'+(central?' war-emperor':'')} aria-pressed={player.playerId===selectedId}
    aria-expanded={player.playerId===selectedId} aria-controls={player.playerId===selectedId?panelId:undefined}
    data-retainer={player.playerId} data-connection-origin={connections.length>0&&player.playerId===viewerId?'true':undefined}
    onClick={event=>{
      selectedButton.current=event.currentTarget;
      if(player.playerId===selectedId)dismiss();else setSelectedId(player.playerId);
    }}>
    <RetainerPortrait player={player}/>
    <span className="war-name">{nameOf(player)}</span>
    {player.playerId===viewerId&&<span className="war-you">You</span>}
    {central&&!/\bemperor\b/i.test(nameOf(player))&&<small>Emperor</small>}
  </button>;
  const wing=(side:number)=><div className="war-column">
    {others.filter(player=>wingOf(player.playerId)===side).map(player=>retainer(player))}
  </div>;
  return <>
    <section className={'living-war-room'+(frontPage?' war-front-page':'')} aria-label="Living War Room"
      data-threads-active={frontPage&&connections.length>0?'true':undefined}>
      <header className="war-cornice">
        <img src={seal} alt="" aria-hidden="true"/>
        <h1>The War Room</h1>
        <p id={panelId+'-guide'} className="war-guide">Select a player to read your relationship and see available challenges.</p>
        <button type="button" className="text-button" onClick={()=>setCeremony(true)}>Revisit the Grand Opening</button>
      </header>
      {frontPage&&<div className="war-front-controls">
        <div className="war-thread-filters" role="group" aria-label="Relationship threads">
          <span>Threads</span>
          {threadTracks.map(track=><button type="button" key={track} data-track={track.toLowerCase()}
            aria-pressed={threads.has(track)} onClick={()=>setThreads(active=>{
              const next=new Set(active);
              if(next.has(track))next.delete(track);else next.add(track);
              return next;
            })}>{trackTitle[track]}</button>)}
        </div>
        {frontPage.invitationLink}
      </div>}
      <div className="war-table" ref={hall} role="group" aria-label="Player portraits" aria-describedby={panelId+'-guide'}>
        {wing(0)}
        <div className="war-centre">
          {emperor&&retainer(emperor,true)}
          <div className="war-trophies" aria-label="Imperial trophies">{trophyNames.map((name,index)=>{
            const Icon=index===0?Castle:Trophy;
            const awarded=ceremonial?.trophies?.[name];
            return <div key={name} className={awarded?'war-trophy-awarded':undefined}>
              <Icon size={28} strokeWidth={1.35} aria-hidden="true"/>
              <h2>{name}</h2>
              {awarded?<><strong>{awarded.holder}</strong><small>{awarded.record}</small></>
                :<small>Awaiting a verified holder</small>}
            </div>;
          })}</div>
          {frontPage?.board}
          <section className="war-deeds" aria-labelledby={panelId+'-deeds'}>
            <h2 id={panelId+'-deeds'}>Deeds of Renown</h2>
            {ceremonial?.deed?<div className="war-deed"><strong>{ceremonial.deed.title}</strong><p>{ceremonial.deed.description}</p></div>
              :<p>Awaiting a verified deed</p>}
          </section>
        </div>
        {wing(1)}
        {selected&&connections.length>0&&<Connections key={viewerId+':'+selected.playerId+':'+emperor?.playerId}
          hall={hall} viewerId={viewerId} selectedId={selected.playerId} rows={connections} direct={!!frontPage}/>}
      </div>
      {frontPage?frontPage.invitations:<footer className="war-foot">
        <button type="button" className="text-button" aria-haspopup="dialog"
          onClick={showLedger}>Challenge ledger<ArrowDown size={14}/></button>
      </footer>}
      {selected&&<aside id={panelId} className="war-parchment" aria-labelledby={panelId+'-name'}
        role={frontPage?'dialog':undefined}
        data-side={selected!==emperor&&wingOf(selected.playerId)===1?'left':'right'}
        onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();dismiss();}}}>
        <header>{frontPage&&<RetainerPortrait player={selected}/>}
          <div><h2 id={panelId+'-name'} tabIndex={-1} ref={panelTitle}>{nameOf(selected)}</h2>
          {selected.playerId!==viewerId&&<p>Your relationship</p>}</div>
          <button type="button" className="war-parchment-close" aria-label={frontPage?'Close player window':'Close shared history'} onClick={dismiss}><X size={20}/></button></header>
        {selected.playerId===viewerId?<p>This is you.</p>
          :!standing.value?<Unread {...standing} label="your shared history"/>
          :!rows.length?<p>{standing.value.complete?'No rivalry or bond is yet established between you.':'Developing.'}</p>
          :<dl>{rows.map(row=>{
            const Direction=row.direction==='OUTGOING'?ArrowUpRight:ArrowDownLeft;
            return <div key={row.track+row.direction} className={'war-relationship '+row.track.toLowerCase()}>
              <dt><Direction size={16} aria-hidden="true"/>{trackTitle[row.track]} · {row.direction==='OUTGOING'?'yours toward them':'theirs toward you'}</dt>
              <dd>{standingText(row,relationshipStages[row.track])}</dd>
            </div>;
          })}</dl>}
        {frontPage?frontPage.renderPlayer(selected):<footer>
          {selected.playerId!==viewerId&&<button type="button" className="war-pair-action" aria-haspopup="dialog"
            onClick={()=>setLedger({counterpart:{playerId:selected.playerId,name:nameOf(selected)}})}>
            <Swords size={16} aria-hidden="true"/>View challenges<ArrowRight size={15} aria-hidden="true"/>
          </button>}
          <button type="button" className="text-button" onClick={()=>openPlayer(selected.playerId)}>Open record</button>
        </footer>}
      </aside>}
    </section>
    {ledger&&<Modal title={ledger.counterpart?'Challenges with '+ledger.counterpart.name:'Challenge ledger'}
      wide className="war-ledger-drawer" onClose={closeLedger}>
      <div id="war-challenges">
        <WarRoomView snapshot={snapshot} repository={repository} counterpart={ledger.counterpart}
          openPlayer={id=>{closeLedger();openPlayer(id);}} openMatch={id=>{closeLedger();openMatch(id);}}/>
      </div>
    </Modal>}
    {ceremony&&<GrandOpening emperor={viewerId===snapshot.emperor?.playerId} repository={repository} ownerId={viewerId} players={snapshot.players} standing={standing} onClose={close}
      onChallenges={()=>{close();if(frontPage)requestAnimationFrame(frontPage.showBoard);else showLedger();}}/>}
  </>;
}
