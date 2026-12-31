import {useState} from 'react';
import type {LeagueRepository,PlayerRecord} from '../domain/league';
import {Modal} from './Primitives';
import {RevealedRetainer,type StandingRead} from './RevealedRetainer';

const ACTS=['The Opening of the Doors','The Nature of the Retainer','The Company They Keep','Unfinished Business'];

/** The four-act revelation (design 12 §3.1). It only presents what is already authorized and may be
 * revisited at any time; closing it changes nothing. */
export function GrandOpening({repository,ownerId,emperor=false,players,standing,onClose,onChallenges}:{
  repository:LeagueRepository;ownerId:string;emperor?:boolean;players:PlayerRecord[];standing:StandingRead;onClose:()=>void;onChallenges:()=>void;
}){
  const [act,setAct]=useState(0);
  return <Modal title={act===1&&emperor?'The Nature of the Emperor':ACTS[act]} onClose={onClose} wide className="grand-opening">
    <p className="grand-opening-act">Act {['I','II','III','IV'][act]} of IV</p>
    <div className="grand-opening-body" key={act}>
      {act===0&&<div className="grand-opening-doors">
        <p>The doors of the War Room stand open.</p>
        <p>What your Battles have made of you may now be seen. It was always yours; it is only newly spoken.</p></div>}
      {(act===1||act===2)&&<RevealedRetainer repository={repository} ownerId={ownerId} players={players}
        part={act===1?'nature':'company'} shared={standing}/>}
      {act===3&&<div className="grand-opening-doors">
        <p>Some matters are not yet settled.</p>
        <p>Challenges open to you, and those already issued, wait in the War Room. Your Chronicle keeps what came before.</p>
        <button type="button" className="primary" onClick={onChallenges}>See the challenges</button></div>}
    </div>
    <div className="grand-opening-steps">
      <button type="button" className="text-button" disabled={act===0} onClick={()=>setAct(act-1)}>Back</button>
      {act<3?<button type="button" className="primary" onClick={()=>setAct(act+1)}>Continue</button>
        :<button type="button" className="primary" onClick={onClose}>Enter the War Room</button>}
    </div>
  </Modal>;
}
