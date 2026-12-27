import type {PlayerRecord} from '../domain/league';
import {ChallengeInsignia} from './ChallengeInsignia';
import {HeraldicShield} from './RetainerPortrait';
import {playerName} from './WarRoomRelationships';

/** The two Retainers face each other over the insignia of their challenge; the window itself bears its name. */
export const ChallengeStage=({left,right,id}:{left:PlayerRecord;right:PlayerRecord;id:string})=><header className="ico-stage">
  <figure><HeraldicShield player={left}/><figcaption>{playerName(left)}</figcaption></figure>
  <ChallengeInsignia id={id} form="ceremonial" height={132}/>
  <figure><HeraldicShield player={right}/><figcaption>{playerName(right)}</figcaption></figure>
</header>;
