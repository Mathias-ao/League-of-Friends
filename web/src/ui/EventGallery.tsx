import {useEffect,useRef} from 'react';
import {Check,Crown,Gem,Moon,Mountain,Shield,Ship,Snowflake,Swords,type LucideIcon} from 'lucide-react';
import {eventArtwork,type EventRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {plannedEvents} from '../data/content';
import type {ViewProps} from './App';
import seal from '../assets/brand/seal/aof-seal-mark.png';

export interface EventFrame {
  id:string;title:string;caption:string;art:string|null;emblem:LucideIcon;
  state:'concluded'|'next'|'announced'|'planned'|'undisclosed';
}
const plannedEmblem:Record<string,LucideIcon>={E002:Ship,halloween:Moon,christmas:Snowflake,'new-year':Mountain};
const emblemOf=(style:string|null|undefined):LucideIcon=>style==='ONE_V_ONE'?Swords:style==='FFA'?Crown:/relic/i.test(style??'')?Gem:Shield;
const day=(value:string)=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});

/** The planned Events are those of Season I. One that has been announced since is no longer only planned. */
export const plannedAhead=(snapshot:ViewProps['snapshot'])=>snapshot.season&&(snapshot.seasonPlan?.number??1)===1?
  plannedEvents.filter(plan=>!snapshot.events.some(event=>event.eventId===plan.id||event.title.trim().toLowerCase()===plan.title.toLowerCase())):[];

/** One frame for each Event of the Season, up to the planned number. What has not been planned stays undisclosed:
 * nothing about it is known here, so nothing can leak. */
export function eventFrames(snapshot:ViewProps['snapshot'],nextId:string|undefined):EventFrame[]{
  const frames:EventFrame[]=snapshot.events.filter(event=>event.status!=='CANCELLED').map((event:EventRecord)=>({id:event.eventId,title:event.title,
    caption:event.startsAt?day(event.startsAt):'Date to be announced',art:eventArtwork(event),emblem:emblemOf(event.competitionStyle),
    state:event.eventId===nextId?'next':event.status==='COMPLETED'?'concluded':'announced'}));
  for(const plan of plannedAhead(snapshot))frames.push({id:'plan:'+plan.id,title:plan.title,caption:plan.format,art:plan.artwork??null,emblem:plannedEmblem[plan.id]??Shield,state:'planned'});
  while(frames.length<(snapshot.seasonPlan?.plannedMainEvents??0))frames.push({id:'undisclosed:'+frames.length,title:'',caption:'',art:null,emblem:Shield,state:'undisclosed'});
  return frames;
}

/** The Season's Events as paintings on a wall. The next one hangs largest and leads to what stands below. */
export function EventGallery({frames,open}:{frames:EventFrame[];open:(frame:EventFrame)=>void}){
  const row=useRef<HTMLElement>(null),next=useRef<HTMLButtonElement>(null);
  const nextId=frames.find(frame=>frame.state==='next')?.id;
  const reveal=(frame:HTMLElement|null)=>{
    if(!row.current||!frame)return;
    const wall=row.current.getBoundingClientRect(),own=frame.getBoundingClientRect();
    if(own.right>wall.right||own.left<wall.left)row.current.scrollLeft+=(own.left+own.right-wall.left-wall.right)/2;
  };
  useEffect(()=>reveal(next.current),[nextId,frames.length]);
  return <nav ref={row} className="event-gallery" aria-label="Events of the Season">{frames.map((frame,i)=>{
    const Emblem=frame.emblem,hidden=frame.state==='undisclosed';
    return <button type="button" key={frame.id} className={'event-frame-item '+frame.state} ref={frame.state==='next'?next:undefined} disabled={hidden}
      aria-current={frame.state==='next'||undefined} aria-label={hidden?`Event ${numeral(i+1)}, undisclosed`:frame.state==='next'?'Next Event: '+frame.title:undefined} onClick={()=>open(frame)} onFocus={event=>reveal(event.currentTarget)}>
      <span className="event-frame-picture" aria-hidden="true" style={frame.art?{backgroundImage:`url(${JSON.stringify(frame.art)})`}:undefined}>
        {hidden?<img src={seal} alt="" draggable={false}/>:!frame.art&&<Emblem strokeWidth={1.1}/>}
        {frame.state==='concluded'&&<i><Check size={15} strokeWidth={3}/></i>}
      </span>
      {/* The next one is named by what stands right below it. */}
      {!hidden&&frame.state!=='next'&&<span className="event-frame-plate"><strong>{frame.title}</strong><small>{frame.state==='concluded'&&<span className="visually-hidden">Concluded, </span>}{frame.caption}</small></span>}
    </button>;
  })}</nav>;
}
