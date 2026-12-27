import {useEffect,useId,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Swords} from 'lucide-react';
import type {PlayerRecord} from '../domain/league';
import seal from '../assets/brand/seal/aof-seal-mark.png';
import '../imperial-war-room.css';
import type {CeremonialDisplay} from './LivingWarRoom';
import {HonourPicture,TrophyCup} from './CourtArt';
import {RelationshipInsignia} from './RelationshipInsignia';
import {WarArch} from './RetainerPortrait';
import {Cord,type Point} from './WarRoomCords';
import {cordsOf,keyOf,pairFor,playerName,stageName,TrackEmblem,trackName,tracks,type VisiblePair,type Track} from './WarRoomRelationships';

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
      const cords=cordsOf(pair).filter(cord=>shown.has(cord.track));
      const normal={x:-dy/length,y:dx/length};
      const emphasis=focused?pair.ids.includes(focused)?'strong':'faint':'ordinary';
      return cords.map((cord,index)=>{
        const offset=(index-(cords.length-1)/2)*46;
        // Between two in the same row with others in between, the cord hangs below them, so nobody else seems tied by it.
        const between=Math.abs(dy)<from.height*.6&&Object.values(scene.points).some(other=>other!==from&&other!==to&&
          (other.x-from.x)*(other.x-to.x)<0&&Math.abs(other.y-(from.y+to.y)/2)<other.height*.6);
        const bend=(Math.abs(dx)<38?-24:Math.min(74,length*.17))+offset;
        const control=between?{x:(from.x+to.x)/2,y:Math.max(from.y,to.y)+from.height*1.75+length*.12+offset}:
          {x:(from.x+to.x)/2+normal.x*bend,y:(from.y+to.y)/2+normal.y*bend};
        // A cord that only one side holds runs from that side.
        const [start,end]=cord.holder===1?[to,from]:[from,to];
        const at=(t:number):Point=>({
          x:(1-t)**2*start.x+2*t*(1-t)*control.x+t*t*end.x,
          y:(1-t)**2*start.y+2*t*(1-t)*control.y+t*t*end.y,
        });
        // An insignia on a cord also keeps clear of the name under a portrait and of the other insignias.
        const free=(point:Point)=>Object.values(scene.points).every(portrait=>Math.abs(point.x-portrait.x)>portrait.width/2+23||Math.abs(point.y-portrait.y)>portrait.height/2+23)&&pins.every(pin=>Math.hypot(pin.x-point.x,pin.y-point.y)>46)&&Object.values(scene.points).every(portrait=>{
          const below=point.y-portrait.y-portrait.height/2;return below<-20||below>72||Math.abs(point.x-portrait.x)>portrait.width*.45+18;});
        // Where one side stands higher, its insignia hangs near that side.
        const places=cord.higher===undefined?[.5,.45,.55,.4,.6,.35,.65,.3,.7,.25,.75,.2,.8]:cord.higher===0?[.25,.3,.35,.2,.4,.45,.5]:[.75,.7,.65,.8,.6,.55,.5];
        const spot=cord.top<3?undefined:places.map(at).find(free);
        const key=keyOf(pair)+cord.track;
        if(spot)pins.push({key,...spot,track:cord.track,stage:cord.top,emphasis});
        const tip=Array.from({length:60},(_,i)=>1-i/80).find(t=>{const point=at(t);
          return Math.abs(point.x-end.x)>end.width/2+9||Math.abs(point.y-end.y)>end.height/2+9;})??.7;
        return <g key={key} className="ico-cord" data-track={cord.track} data-stage={cord.stage} data-mutual={cord.holder===undefined?'true':undefined} data-emphasis={emphasis} data-pair={keyOf(pair)}>
          <Cord track={cord.track} curve={at} stage={cord.stage} mutual={cord.holder===undefined} tip={tip}/></g>;
      });
    })}
  </svg>;
  return <>{drawing}{pins.map(({key,x,y,track,stage,emphasis})=><span key={key} className="ico-pin" aria-hidden="true" data-emphasis={emphasis} style={{left:x,top:y}}>
    <RelationshipInsignia track={track} stage={stage} height={27}/></span>)}</>;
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
          <span className="ico-portrait-anchor" data-ico-anchor={player.playerId}><WarArch player={player} imperial={imperial}/></span>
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
      <span>Relationships</span>
      <button type="button" aria-pressed={all} onClick={()=>setShown(new Set(all?[]:supportedTracks))}>All</button>
      {tracks.map(track=><button type="button" key={track} data-track={track} aria-pressed={shown.has(track)}
        disabled={!supportedTracks.includes(track)}
        onClick={()=>setShown(current=>{
          const next=new Set(current);
          if(next.has(track))next.delete(track);else next.add(track);
          return next;
        })}><TrackEmblem track={track} size={27}/>{trackName[track]}{!supportedTracks.includes(track)&&' · Pending'}</button>)}
      {open&&<small className="ico-knot-key">Plaited: both hold it · Single: only one does</small>}
      {open?<label className="ico-focus">Focus on <select value={pinned} onChange={event=>setPinned(event.target.value)}>
        <option value="">Everyone</option>{players.map(player=><option key={player.playerId} value={player.playerId}>{playerName(player)}</option>)}</select></label>:
        <small className="ico-knot-key">Lay out the cords to see who is bound to whom</small>}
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
