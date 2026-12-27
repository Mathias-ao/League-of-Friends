import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,Crown} from 'lucide-react';
import type {PlayerRecord} from '../domain/league';
import {pigment} from '../domain/bannerColour';
import {StoneArch} from './RetainerPortrait';

/** With a `player`, the niche is an arch of the loggia with that Retainer's banner colour in its shade; without one it is a stone arch. */
export interface Niche {id:string;mark:string;name:string;caption:string;player?:PlayerRecord;emperor?:boolean}
const calm=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** One tier of stone arches. The chosen one is lit and points to what stands below. */
export function ArchRow({niches,chosenId,onChoose,label,before}:{
  niches:Niche[];chosenId:string;onChoose:(id:string)=>void;label:string;before?:ReactNode;
}){
  const arcade=useRef<HTMLDivElement>(null),row=useRef<HTMLElement>(null),active=useRef<HTMLButtonElement>(null);
  // The browser is content when a part of the focused arch shows; the row brings all of it into view.
  const reveal=(arch:HTMLElement|null)=>{
    if(!row.current||!arch)return;
    const frame=row.current.getBoundingClientRect(),own=arch.getBoundingClientRect();
    // To the middle, where the row comes to rest.
    if(own.right>frame.right||own.left<frame.left)row.current.scrollLeft+=(own.left+own.right-frame.left-frame.right)/2;
  };
  useEffect(()=>reveal(active.current),[chosenId,niches.length]);
  // The arrows appear only when the row is wider than the page.
  const [wide,setWide]=useState(false);
  useEffect(()=>{
    const measure=()=>setWide(!!row.current&&row.current.scrollWidth>row.current.clientWidth+1);
    measure();window.addEventListener('resize',measure);
    return()=>window.removeEventListener('resize',measure);
  },[niches.length]);
  const choose=(id:string)=>{
    onChoose(id);
    // On a low screen the page below would change out of sight; the row stays visible above it.
    if(arcade.current&&row.current&&row.current.getBoundingClientRect().bottom>window.innerHeight*.7)
      arcade.current.scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'});
  };
  const turn=(direction:-1|1)=>row.current?.scrollBy({left:direction*row.current.clientWidth*.8,behavior:calm()?'auto':'smooth'});
  return <div className="retainer-screen">{before}
    <div ref={arcade} className="retainer-arcade">
      <button type="button" className="retainer-turn" hidden={!wide} aria-label={'Earlier '+label} onClick={()=>turn(-1)}><ChevronLeft aria-hidden="true"/></button>
      <nav ref={row} className="retainer-row" aria-label={label}>{niches.map(niche=>
        <button type="button" className={'retainer-niche'+(niche.id===chosenId?' chosen':'')} key={niche.id} aria-pressed={niche.id===chosenId}
          ref={niche.id===chosenId?active:undefined} onClick={()=>choose(niche.id)} onFocus={event=>reveal(event.currentTarget)}>
          {niche.player?<span className="loggia-arch" aria-hidden="true" style={{'--field':pigment(niche.player.playerId)[0]} as CSSProperties}>
            <b className="portrait-monogram">{niche.mark}</b><img src="/court/loggia.webp" alt="" draggable={false}/></span>:<StoneArch mark={niche.mark}/>}
          <span className="retainer-niche-name">{niche.emperor&&<Crown size={17} strokeWidth={1.6} aria-hidden="true"/>}{niche.name}</span>
          <small className={niche.player&&'visually-hidden'}>{niche.caption}</small>
        </button>)}</nav>
      <button type="button" className="retainer-turn" hidden={!wide} aria-label={'Later '+label} onClick={()=>turn(1)}><ChevronRight aria-hidden="true"/></button>
    </div>
  </div>;
}
