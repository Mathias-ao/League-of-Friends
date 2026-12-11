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
