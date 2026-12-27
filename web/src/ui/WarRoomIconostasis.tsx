import {useEffect,useId,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Swords} from 'lucide-react';
import type {PlayerRecord} from '../domain/league';
import seal from '../assets/brand/seal/aof-seal-mark.png';
import '../imperial-war-room.css';
import type {CeremonialDisplay} from './LivingWarRoom';
import {HonourPicture,TrophyCup} from './CourtArt';
import {RelationshipInsignia} from './RelationshipInsignia';
import {WarArch} from './RetainerPortrait';
import {keyOf,lightOf,pairFor,playerName,stageName,TrackEmblem,trackName,tracks,type VisiblePair,type Track} from './WarRoomRelationships';

type Point={x:number;y:number};
type PortraitBounds=Point&{width:number;height:number};
type Scene={width:number;height:number;points:Record<string,PortraitBounds>};
const trophies=['Fast Castle','Wonder'] as const;

function HallThreads({hall,players,pairs,shown,focused,open}:{hall:RefObject<HTMLDivElement|null>;players:PlayerRecord[];
  pairs:VisiblePair[];shown:ReadonlySet<Track>;focused:string|null;open:boolean}){
  const [scene,setScene]=useState<Scene|null>(null);
  useEffect(()=>{
    const surface=hall.current;
    if(!surface)return;
    const anchors=[...surface.querySelectorAll<HTMLElement>('[data-ico-anchor]')];
    function measure(){
      const base=surface!.getBoundingClientRect();
      const points:Record<string,PortraitBounds>={};
      for(const anchor of anchors){
        const bounds=anchor.getBoundingClientRect();
        points[anchor.dataset.icoAnchor!]={x:bounds.left-base.left+bounds.width/2,y:bounds.top-base.top+bounds.height/2,
          width:bounds.width,height:bounds.height};
      }
      setScene({width:base.width,height:base.height,points});
    }
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(surface);
    anchors.forEach(anchor=>observer.observe(anchor));
    // Font metrics can move a row without changing individual portrait sizes.
    const resize=()=>measure();
    window.addEventListener('resize',resize);
    let active=true;
    // The arches draw back when the threads appear; their places are read again once they stand still.
    const settled=setTimeout(measure,340);
    void document.fonts.ready.then(()=>{if(active)measure();});
    return ()=>{active=false;clearTimeout(settled);observer.disconnect();window.removeEventListener('resize',resize);};
  },[hall,players,open]);
  if(!scene?.width||!shown.size)return null;
  const pins:{key:string;x:number;y:number;track:Track;stage:number;emphasis:string}[]=[];
  const drawing=<svg className="ico-threads" viewBox={'0 0 '+scene.width+' '+scene.height} aria-hidden="true">
    {pairs.flatMap(pair=>{
      const from=scene.points[pair.ids[0]],to=scene.points[pair.ids[1]];
      if(!from||!to)return [];
      const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
      if(!length)return [];
      const marks=pair.marks.filter(mark=>shown.has(mark.track));
      const normal={x:-dy/length,y:dx/length};
      const emphasis=focused?pair.ids.includes(focused)?'strong':'faint':'ordinary';
      return marks.map((mark,index)=>{
        const offset=(index-(marks.length-1)/2)*41;
        const bend=(Math.abs(dx)<38?-24:Math.min(74,length*.17))+offset;
        const control={x:(from.x+to.x)/2+normal.x*bend,y:(from.y+to.y)/2+normal.y*bend};
        const at=(t:number):Point=>({
          x:(1-t)**2*from.x+2*t*(1-t)*control.x+t*t*to.x,
          y:(1-t)**2*from.y+2*t*(1-t)*control.y+t*t*to.y,
        });
        const path='M'+from.x+' '+from.y+' Q'+control.x+' '+control.y+' '+to.x+' '+to.y;
        const offsets=Array.from({length:mark.stage},(_,i)=>(i-(mark.stage-1)/2)*Math.min(.075,15/length));
        const clear=(point:Point)=>Object.values(scene.points).every(portrait=>
          Math.abs(point.x-portrait.x)>portrait.width/2+6||Math.abs(point.y-portrait.y)>portrait.height/2+6);
        // An insignia on a thread also keeps clear of the name under a portrait and of the other insignias.
        const free=(point:Point)=>clear(point)&&pins.every(pin=>Math.hypot(pin.x-point.x,pin.y-point.y)>40)&&Object.values(scene.points).every(portrait=>{
          const below=point.y-portrait.y-portrait.height/2;return below<-20||below>72||Math.abs(point.x-portrait.x)>portrait.width*.45+18;});
        const spot=mark.stage<3?undefined:[.5,.45,.55,.4,.6,.35,.65,.3,.7,.25,.75,.2,.8].map(at).find(free);
        const knotCentre=[.5,.4,.6,.32,.68,.25,.75,.19,.81]
          .find(centre=>offsets.every(distance=>clear(at(centre+distance))))??.5;
        const direction=mark.direction==='INCOMING'?-1:mark.direction==='OUTGOING'?1:0;
        const guide=at(knotCentre+direction*.10);
        const tangent=at(knotCentre+direction*.101);
        if(spot)pins.push({key:keyOf(pair)+mark.track+(mark.direction??''),...spot,track:mark.track,stage:mark.stage,emphasis});
        const angle=Math.atan2(tangent.y-guide.y,tangent.x-guide.x)*180/Math.PI;
        return <g key={keyOf(pair)+mark.track+(mark.direction??'')} className="ico-thread" data-track={mark.track}
          data-stage={mark.stage} data-emphasis={emphasis} data-pair={keyOf(pair)}>
          <path className="ico-thread-shadow" d={path}/><path className="ico-thread-strand" d={path}/>
          {!spot&&offsets.map((distance,i)=>{
            const point=at(knotCentre+distance);
            const size=mark.stage===4?3.5:2.7;
            return <rect key={i} x={point.x-size} y={point.y-size} width={size*2} height={size*2}
              transform={'rotate(45 '+point.x+' '+point.y+')'} className="ico-thread-knot"/>;
          })}
          {direction!==0&&<path className="ico-thread-knot" d="M-5 -3L3 0L-5 3Z"
            transform={'translate('+guide.x+' '+guide.y+') rotate('+angle+')'}/>}
        </g>;
      });
    })}
  </svg>;
  return <>{drawing}{pins.map(({key,x,y,track,stage,emphasis})=><span key={key} className="ico-pin" aria-hidden="true" data-track={track} data-emphasis={emphasis} style={{left:x,top:y}}>
    <RelationshipInsignia track={track} stage={stage} height={24}/></span>)}</>;
}

export function ImperialIconostasis({players,emperorId,viewerId,pairs,ceremonial,selected,invitationGauntlets,leadingControl,supportedTracks=tracks,sourcesPending=false,
  openProfile,openChallenge,openDeeds,children}:{
  players:PlayerRecord[];emperorId?:string;viewerId:string;pairs:VisiblePair[];ceremonial?:CeremonialDisplay;
  selected:string|null;invitationGauntlets:ReactNode;openProfile:(id:string,track?:Track)=>void;
  openChallenge:(id:string)=>void;openDeeds:()=>void;children:ReactNode;
  supportedTracks?:readonly Track[];leadingControl?:ReactNode;sourcesPending?:boolean;
}){
  const hall=useRef<HTMLDivElement>(null);
  const title=useId();
  const [shown,setShown]=useState<ReadonlySet<Track>>(()=>new Set());
  const [hover,setHover]=useState<string|null>(null);
  const [keyboard,setKeyboard]=useState<string|null>(null);
  const [pinned,setPinned]=useState('');
  const focused=hover??keyboard??(pinned||selected);
  const open=shown.size>0;
  const emperor=players.find(player=>player.playerId===emperorId);
  const retainers=players.filter(player=>player!==emperor).sort((a,b)=>playerName(a).localeCompare(playerName(b)));
  const split=Math.ceil(retainers.length/2);
  const wings=[retainers.slice(0,split),retainers.slice(split)];
  const all=supportedTracks.every(track=>shown.has(track));
  const activePairs=pairs.filter(pair=>pair.marks.some(mark=>shown.has(mark.track)));

  function seat(player:PlayerRecord,imperial=false){
    const own=player.playerId===viewerId;
    const marks=[...new Map((pairFor(pairs,viewerId,player.playerId)?.marks??[])
      .filter(mark=>mark.stage>=3).sort((a,b)=>a.stage-b.stage).map(mark=>[mark.track,mark])).values()];
    const neighbour=activePairs.some(pair=>pair.ids.includes(player.playerId)&&(!focused||pair.ids.includes(focused)));
    return <article className={'ico-seat'+(imperial?' ico-emperor':'')} key={player.playerId}
      data-related={neighbour?'true':undefined} data-selected={selected===player.playerId?'true':undefined}
      onPointerEnter={()=>setHover(player.playerId)} onPointerLeave={()=>setHover(null)}
      onFocus={event=>{if((event.target as HTMLElement).matches(':focus-visible'))setKeyboard(player.playerId);}}
      onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setKeyboard(null);}}>
      <div className="ico-plate">
        <button type="button" className="ico-profile-target" aria-haspopup="dialog"
          aria-label={'Open profile for '+playerName(player)} onClick={()=>openProfile(player.playerId)}>
          <span className="ico-portrait-anchor" data-ico-anchor={player.playerId}><WarArch player={player} imperial={imperial} held={lightOf(marks)}/></span>
          <span className="ico-retainer-name">{playerName(player)}</span>{own&&<small>You</small>}
        </button>
        {marks.length>0&&<div className="ico-seals" aria-label={'Established relationships with '+playerName(player)}>
          {marks.map(mark=><button type="button" key={mark.track} className="ico-seal" data-track={mark.track}
            aria-haspopup="dialog" aria-label={stageName(mark)+' with '+playerName(player)}
            title={stageName(mark)} onClick={()=>openProfile(player.playerId,mark.track)}><TrackEmblem track={mark.track} stage={mark.stage} size={30}/></button>)}
        </div>}
      </div>
      {!own&&<button type="button" className="ico-challenge-target" aria-haspopup="dialog"
        aria-label={'Challenge '+playerName(player)} onClick={()=>openChallenge(player.playerId)}>
        <Swords size={13} aria-hidden="true"/>Challenge
      </button>}
    </article>;
  }

  return <section className="living-war-room ico-room" aria-label="Living War Room">
    <header className="ico-cornice">
      {leadingControl&&<div className="ico-leading-control">{leadingControl}</div>}
      <div className="ico-title">
        <img src={seal} alt="" aria-hidden="true"/>
        <h1 id={title}>The War Room</h1>
      </div>
      {invitationGauntlets}
    </header>
    <div className="ico-toolbar" role="group" aria-label="Relationship threads">
      <span>Relationship threads</span>
      <button type="button" aria-pressed={all} onClick={()=>setShown(new Set(all?[]:supportedTracks))}><i className="ico-lamp" aria-hidden="true"/>All</button>
      {tracks.map(track=><button type="button" key={track} data-track={track} aria-pressed={shown.has(track)}
        disabled={!supportedTracks.includes(track)}
        onClick={()=>setShown(current=>{
          const next=new Set(current);
          if(next.has(track))next.delete(track);else next.add(track);
          return next;
        })}><i className="ico-lamp" aria-hidden="true"/><TrackEmblem track={track} size={24}/>{trackName[track]}{!supportedTracks.includes(track)&&' · Pending'}</button>)}
      {open?<label className="ico-focus">Focus on <select value={pinned} onChange={event=>setPinned(event.target.value)}>
        <option value="">Everyone</option>{players.map(player=><option key={player.playerId} value={player.playerId}>{playerName(player)}</option>)}</select></label>:
        <small className="ico-knot-key">Choose a thread to see who is bound to whom</small>}
    </div>
    <div className="ico-screen" ref={hall} aria-label="Retainer portraits"
      data-network={open?'true':undefined} data-emphasis={activePairs.length&&focused?'true':undefined}>
      <div className="ico-wing ico-wing-left">{wings[0].map(player=>seat(player))}</div>
      <div className="ico-sanctuary">
        {emperor&&seat(emperor,true)}
        <section className="ico-trophies" aria-label="Imperial trophies">
          {trophies.map((name,index)=>{
            const award=ceremonial?.trophies?.[name];
            return <div key={name} data-awarded={award?'true':undefined}>
              <TrophyCup castle={index===0}/><h2>{name}</h2>
              {award?<><strong>{award.holder}</strong><small>{award.record}</small></>:<small>{sourcesPending?'Verified holders pending':'Awaiting a holder'}</small>}
            </div>;
          })}
        </section>
        <section className="ico-deeds" aria-label="Deeds of Renown">
          <h2>Deeds of Renown</h2>
          {ceremonial?.deed?<><HonourPicture name={ceremonial.deed.title}>{null}</HonourPicture><button type="button" onClick={openDeeds} aria-haspopup="dialog">{ceremonial.deed.title}</button>
            <p>{ceremonial.deed.description}</p></>:<><p>{sourcesPending?'Verified deeds pending.':'Awaiting a verified deed.'}</p>
            <button type="button" onClick={openDeeds} aria-haspopup="dialog">Open your Chronicle</button></>}
        </section>
      </div>
      <div className="ico-wing ico-wing-right">{wings[1].map(player=>seat(player))}</div>
      <HallThreads hall={hall} players={players} pairs={pairs} shown={shown} focused={focused} open={open}/>
    </div>
    <div className="ico-plinth">{children}</div>
  </section>;
}
