import {useEffect,useRef,useState} from 'react';
import {Castle,Check,ChevronLeft,ChevronRight,Crown,Flame,Gem,Moon,Mountain,Shield,Ship,Skull,Snowflake,Sun,Swords,Tent,Trees,Trophy,Wheat,type LucideIcon} from 'lucide-react';
import type {EventTileIcon} from '../../../functions/src/domain/eventTile';
import {eventArtwork,type EventRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {plannedEvents} from '../data/content';
import type {ViewProps} from './App';

export const tileIcons:Record<EventTileIcon,LucideIcon>={swords:Swords,shield:Shield,castle:Castle,ship:Ship,crown:Crown,moon:Moon,snowflake:Snowflake,gem:Gem,mountain:Mountain,
  flame:Flame,skull:Skull,sun:Sun,trees:Trees,tent:Tent,wheat:Wheat,trophy:Trophy};
export interface EventTile {
  id:string;title:string;caption:string;art:string|null;icon:string|null;
  state:'concluded'|'next'|'announced'|'draft'|'teased'|'planned'|'undisclosed';
}
const formatIcon=(style:string|null|undefined)=>style==='ONE_V_ONE'?'swords':style==='FFA'?'crown':'shield';
const day=(value:string)=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const same=(a:string|null|undefined,b:string)=>a?.trim().toLowerCase()===b.toLowerCase();

/** The planned Events are those of Season I. One that has been announced or teased since stands in its own right. */
export const plannedAhead=(snapshot:ViewProps['snapshot'])=>snapshot.season&&(snapshot.seasonPlan?.number??1)===1?
  plannedEvents.filter(plan=>!snapshot.events.some(event=>event.eventId===plan.id||same(event.title,plan.title))&&!snapshot.teasers?.some(tease=>same(tease.title,plan.title))):[];

/** One tile for each Event of the Season, up to the planned number. What has not been planned is a question mark:
 * nothing about it is known here, so nothing can leak. */
export function eventTiles(snapshot:ViewProps['snapshot'],nextId:string|undefined):EventTile[]{
  const tiles:EventTile[]=snapshot.events.filter(event=>event.status!=='CANCELLED').map((event:EventRecord)=>({id:event.eventId,title:event.title,
    caption:event.status==='DRAFT'?'Draft':event.startsAt?day(event.startsAt):'Date to be announced',art:event.status==='DRAFT'?null:eventArtwork(event),icon:event.tileIcon??formatIcon(event.competitionStyle),
    state:event.eventId===nextId?'next':event.status==='COMPLETED'?'concluded':event.status==='DRAFT'?'draft':'announced'}));
  snapshot.teasers?.forEach((tease,i)=>tiles.push({id:'tease:'+i,title:tease.title??'',caption:'',art:null,icon:tease.icon??'swords',state:'teased'}));
  for(const plan of plannedAhead(snapshot))tiles.push({id:'plan:'+plan.id,title:plan.title,caption:'',art:plan.artwork??null,icon:plan.icon,state:'planned'});
  while(tiles.length<(snapshot.seasonPlan?.plannedMainEvents??0))tiles.push({id:'undisclosed:'+tiles.length,title:'',caption:'',art:null,icon:null,state:'undisclosed'});
  return tiles;
}

/** The face of a tile, also shown in the editor. */
export function TileFace({art,icon}:{art:string|null;icon:string|null}){
  const Icon=icon?tileIcons[icon as EventTileIcon]??Swords:null;
  return <span className={'event-tile-face'+(art?' has-art':'')} aria-hidden="true" style={art?{backgroundImage:`url(${JSON.stringify(art)})`}:undefined}>
    {!art&&(Icon?<Icon strokeWidth={1.25}/>:<b>?</b>)}</span>;
}

/** The Season's timeline. The next Event is the largest and stands on what is told about it below. */
export function EventGallery({tiles,open}:{tiles:EventTile[];open:(tile:EventTile)=>void}){
  const row=useRef<HTMLElement>(null),next=useRef<HTMLButtonElement>(null),[wide,setWide]=useState(false);
  const nextId=tiles.find(tile=>tile.state==='next')?.id;
  const reveal=(tile:HTMLElement|null)=>{
    if(!row.current||!tile)return;
    const wall=row.current.getBoundingClientRect(),own=tile.getBoundingClientRect();
    if(own.right>wall.right||own.left<wall.left)row.current.scrollLeft+=(own.left+own.right-wall.left-wall.right)/2;
  };
  useEffect(()=>reveal(next.current),[nextId,tiles.length]);
  useEffect(()=>{
    const measure=()=>setWide(!!row.current&&row.current.scrollWidth>row.current.clientWidth+1);
    measure();window.addEventListener('resize',measure);
    return()=>window.removeEventListener('resize',measure);
  },[tiles.length]);
  const turn=(direction:-1|1)=>row.current?.scrollBy({left:direction*row.current.clientWidth*.7,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  return <div className="event-timeline">
    <button type="button" className="timeline-turn" hidden={!wide} aria-label="Earlier Events" onClick={()=>turn(-1)}><ChevronLeft size={18} aria-hidden="true"/></button>
    <nav ref={row} className="event-tiles" aria-label="Events of the Season">{tiles.map((tile,i)=>
      <button type="button" key={tile.id} className={'event-tile '+tile.state} ref={tile.state==='next'?next:undefined} disabled={tile.state==='undisclosed'||tile.state==='teased'}
        aria-current={tile.state==='next'||undefined} aria-label={tile.title?tile.state==='next'?'Next Event: '+tile.title:undefined:`Event ${numeral(i+1)}, not yet announced`}
        onClick={()=>open(tile)} onFocus={event=>reveal(event.currentTarget)}>
        <span className="event-tile-frame"><TileFace art={tile.art} icon={tile.icon}/>{tile.state==='concluded'&&<i aria-hidden="true"><Check size={14} strokeWidth={3}/></i>}</span>
        {/* The next one is named by what stands right below it. */}
        {tile.title&&tile.state!=='next'&&<span className="event-tile-name"><strong>{tile.title}</strong>{tile.caption&&<small>{tile.state==='concluded'&&<span className="visually-hidden">Concluded, </span>}{tile.caption}</small>}</span>}
      </button>)}</nav>
    <button type="button" className="timeline-turn" hidden={!wide} aria-label="Later Events" onClick={()=>turn(1)}><ChevronRight size={18} aria-hidden="true"/></button>
  </div>;
}
