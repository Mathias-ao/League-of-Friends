import type {PlayerRecord} from '../domain/league';
import {Player} from '../domain/league';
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

const ray=(radius:number,degrees:number)=>{
  const angle=degrees*Math.PI/180;
  return `${(60-radius*Math.cos(angle)).toFixed(1)} ${(60-radius*Math.sin(angle)).toFixed(1)}`;
};
const joints=[0,18,36,54,72,108,126,144,162,180];

/** A stone arch with voussoirs, keystone, piers and sill around the same plate. */
export function RetainerArch({player}:{player:PlayerRecord}){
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
    <b className="portrait-monogram">{new Player(player).initials}</b>
  </span>;
}
