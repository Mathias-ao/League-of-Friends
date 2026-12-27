import type {PlayerRecord} from '../domain/league';
import type {CSSProperties} from 'react';
import {pigment,shieldDivision} from '../domain/bannerColour';
import {Player} from '../domain/league';
import type {Track} from '../domain/warRoomPresentation';
import seal from '../assets/brand/seal/aof-seal-mark.png';

/** A neutral plate for the architectural study, shared by the Gallery and the hall. */
export function RetainerPortrait({player}:{player:PlayerRecord}){
  return <span className="portrait-alcove" aria-hidden="true">
    <i className="portrait-alcove-inset">
      <img className="portrait-alcove-seal" src={seal} alt="" draggable={false}/>
      <b className="portrait-monogram">{new Player(player).initials}</b>
    </i>
  </span>;
}

const heater='M4 4h52v28c0 18-12 28-26 34C16 60 4 50 4 32z';
/** Chief, per pale, per fess, per bend, per chevron, quarterly, pale and fess. */
const divisions=['M4 4h52v15H4z','M30 4h26v28c0 18-12 28-26 34z','M4 32h52c0 18-12 28-26 34C16 60 4 50 4 32z','M4 4h52v28C56 41 53 48 48.2 53.5z',
  'M30 27 53.9 44.1C49.9 54.8 40.5 61.5 30 66 19.5 61.5 10.1 54.8 6.1 44.1z','M30 4h26v28H30zM4 32h26v34C16 60 4 50 4 32z',
  'M21 4h18v58q-4.4 2.3-9 4-4.6-1.7-9-4z','M4 21h52v11q0 5-1 10H5q-1-5-1-10z'];

/** A Retainer's shield: the banner colour of the Round Table, a division of their own and their initials. */
export function HeraldicShield({player}:{player:PlayerRecord}){
  const [field,light]=pigment(player.playerId);
  return <span className="retainer-shield" aria-hidden="true" data-mark={new Player(player).initials} style={{'--field':field,'--light':light} as CSSProperties}>
    <svg viewBox="0 0 60 70" focusable="false">
      <path className="shield-field" d={heater}/><path className="shield-division" d={divisions[shieldDivision(player.playerId,divisions.length)]}/>
      <path className="shield-shade" d={divisions[1]}/><path className="shield-edge" d={heater}/><path className="shield-rim" d={heater}/>
    </svg>
  </span>;
}

const ray=(radius:number,degrees:number)=>{
  const angle=degrees*Math.PI/180;
  return `${(60-radius*Math.cos(angle)).toFixed(1)} ${(60-radius*Math.sin(angle)).toFixed(1)}`;
};
const joints=[0,18,36,54,72,108,126,144,162,180];

/** A stone arch with voussoirs, keystone, piers and sill around initials or a numeral. */
export function StoneArch({mark}:{mark:string}){
  return <span className="retainer-arch" aria-hidden="true">
    <svg viewBox="0 0 120 148" focusable="false">
      <path className="arch-recess" d="M15 136V60a45 45 0 0 1 90 0v76z"/>
      <path className="arch-stone" d="M4 136V60a56 56 0 0 1 112 0v76h-12V60a44 44 0 0 0-88 0v76z"/>
      <path className="arch-joint" d={joints.map(angle=>`M${ray(44,angle)}L${ray(56,angle)}`).join('')+'M4 84h12M4 110h12M104 84h12M104 110h12'}/>
      <path className="arch-lip" d="M16 136V60a44 44 0 0 1 88 0v76"/>
      <path className="arch-stone arch-key" d="M51 1h18l-4 20H55z"/>
      <path className="arch-stone arch-impost" d="M1 56h17v7H1zM102 56h17v7h-17z"/>
      <path className="arch-stone arch-sill" d="M0 135h120v11H0z"/>
    </svg>
    <b className="portrait-monogram">{mark}</b>
  </span>;
}

// The niche of each arch in its picture: left, top, right, bottom and the height of its curve.
const niches={obsidian:'M94 583V263a163 164 0 0 1 326 0V583Z',imperial:'M108 583V287a150.5 150 0 0 1 301 0V583Z'};
/** A Retainer's arch of black stone with their own shield in the niche. The light in the niche and the inlay round it carry the established
 * relationships the viewer may see; the shield keeps its own colours. */
export function WarArch({player,imperial=false,held}:{player:PlayerRecord;imperial?:boolean;held:readonly Track[]}){
  const path=niches[imperial?'imperial':'obsidian'],part=300/Math.max(1,held.length);
  return <span className="ico-stone" aria-hidden="true" data-light={held[0]} data-second={held[1]}>
    <HeraldicShield player={player}/>
    <img src={'/court/'+(imperial?'imperial':'obsidian')+'.webp'} alt="" draggable={false}/>
    <svg viewBox="0 0 511 602">{held.length?held.map((track,index)=>
      <g key={track} data-track={track}>{(track==='hostility'?['ivory','black']:['']).map(edge=><path key={edge} className={'ico-inlay '+edge} d={path} pathLength={300}
        strokeDasharray={part+' '+(300-part)} strokeDashoffset={-part*index}/>)}</g>):<path className="ico-inlay" d={path}/>}</svg>
  </span>;
}
