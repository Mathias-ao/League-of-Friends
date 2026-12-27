import type {PlayerRecord} from '../domain/league';
import {ChallengeInsignia} from './ChallengeInsignia';
import {HeraldicShield} from './RetainerPortrait';
import {playerName} from './WarRoomRelationships';

/** The two Retainers face each other over the insignia of their challenge. */
export const ChallengeStage=({left,right,id,name,format}:{left:PlayerRecord;right:PlayerRecord;id:string;name:string;format:string})=><header className="ico-stage">
  <figure><HeraldicShield player={left}/><figcaption>{playerName(left)}</figcaption></figure>
  <div><ChallengeInsignia id={id} form="ceremonial" height={150}/><h3>{name}</h3><small>{format}</small></div>
  <figure><HeraldicShield player={right}/><figcaption>{playerName(right)}</figcaption></figure>
</header>;
