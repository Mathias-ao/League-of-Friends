import {useState,type ReactNode} from 'react';
import type {ReliefTrack} from './ReputationRelief';

const base='/court/';
/** Honour pictures are filed under a key made from the honour's own name, so neither this code nor the file list names
 * one that the viewer has not been told of. */
export const honourKey=(name:string)=>{
  let hash=0x811c9dc5;
  for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),0x01000193);
  return (hash>>>0).toString(16).padStart(8,'0');
};
/** `children` is the drawn form, shown when there is no picture for this honour. A `medal` with a `rank` is a High Distinction that has grades. */
export function HonourPicture({name,rank,medal=false,children}:{name:string;rank?:number|null;medal?:boolean;children:ReactNode}){
  const [missing,setMissing]=useState('');
  const src=base+'honours/'+honourKey(name)+(rank?'-'+rank+(medal?'.webp':'.svg'):'.webp');
  return missing===src?<>{children}</>:<img className="honour-picture" src={src} alt="" loading="lazy" draggable={false} onError={()=>setMissing(src)}/>;
}
/** The approved insignia of a Reputation track: 0 is the plain carving, null is the same carving, dimmed, while the stage cannot be verified. */
export function ReputationInsignia({track,stage,label}:{track:ReliefTrack;stage:number|null;label:string}){
  const step=stage===null?0:Math.max(0,Math.min(5,Math.trunc(stage)));
  return <img className={'reputation-insignia'+(step?'':' plain')+(stage===null?' unverified':'')} src={`${base}${track}-${step}.${step?'webp':'svg'}`} alt={label} loading="lazy" draggable={false}/>;
}
/** An open glove: a challenge offered. The closed fist stays with Cruelty. */
export const InvitationGlove=()=><img className="ico-glove" src={base+'glove.webp'} alt="" draggable={false}/>;
export const TrophyCup=({castle}:{castle:boolean})=><img className="trophy-cup" src={`${base}cup-${castle?1:2}.webp`} alt="" draggable={false}/>;
