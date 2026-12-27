import type {PlayerRecord} from '../domain/league';
import {HonourPicture} from './CourtArt';
import './WornHonours.css';

/** The epithet a Retainer wears: lettering under the name, never a medal (14 §17). */
export const WornTitle=({player}:{player:PlayerRecord})=>player.worn?.title?<span className="worn-title">{player.worn.title}</span>:null;

const wornBy=({worn}:PlayerRecord)=>[...(worn?.trophies??[]).map(name=>({name,rank:null})),...(worn?.medals??[]).slice(0,2)];
/** For a control that is named by a label of its own. */
export const wornWords=(player:PlayerRecord)=>[player.worn?.title,...wornBy(player).map(({name})=>name)].filter(Boolean).join(', ');

/** The trophies held right now and at most two High Distinctions, on the line of the name and as tall as its letters. The server decides which. */
export function WornHonours({player}:{player:PlayerRecord}){
  const honours=wornBy(player);
  if(!honours.length)return null;
  return <> <span className="worn">{honours.map(({name,rank})=><span key={name} title={name}><HonourPicture name={name} rank={rank}/><span className="visually-hidden">{name} </span></span>)}</span></>;
}
