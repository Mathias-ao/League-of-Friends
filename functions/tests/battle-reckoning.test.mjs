import test from 'node:test';
import assert from 'node:assert/strict';
import {projectReckoning,readReckoningTestimony,acceptedReckoningEliminations} from '../lib/engines/battleReckoning.js';

const roster = ['a','b','c','d'];
const sealed = [
  {playerId:'a',testimony:{kind:'ELIMINATED_BY',eliminatorPlayerId:'b'}},
  {playerId:'c',testimony:{kind:'STANDING_DEFEAT'}},
  {playerId:'d',testimony:{kind:'ELIMINATED_BY',eliminatorPlayerId:'b'}},
];
const authority = {revision:'source-r1',winners:['a','b'],standingPlayerIds:['b','c'],fallenPlayerIds:['a','d']};
const input={matchId:'battle',roster,viewerPlayerId:'b',opened:true,revealed:false,cutoffMs:null,nowMs:100};

test('seals testimony until authorized reveal and preserves distinct coalition outcome and survival',()=>{
  const collecting=projectReckoning({...input,authority:null,sealed});
  assert.equal(collecting.phase,'COLLECTING');
  assert.equal(collecting.participants[0].submitted,true);
  assert.equal(collecting.participants[0].testimony,undefined);
  assert.equal(collecting.participants[0].officialWinner,null);
  const reveal=projectReckoning({...input,authority,sealed});
  assert.equal(reveal.phase,'REVEALED');
  assert.equal(reveal.participants[1].readiness,'VERIFIED_SURVIVOR');
  assert.equal(reveal.participants[0].officialWinner,true);
  assert.equal(reveal.participants[0].survival,'FALLEN');
  assert.equal(reveal.participants[2].officialWinner,false);
  assert.equal(reveal.participants[2].survival,'STANDING');
  assert.equal(reveal.participants[3].attribution,'REVIEW');
  assert.equal(reveal.canSubmit,false);
});

test('missing testimony reaches cutoff without inventing evidence and withdrawn result hides the reveal',()=>{
  const before=projectReckoning({...input,authority,sealed:[],cutoffMs:101});
  assert.equal(before.phase,'COLLECTING');
  const revealed=projectReckoning({...input,authority,sealed:[],cutoffMs:100});
  assert.equal(revealed.phase,'REVEALED');
  assert.equal(revealed.participants[3].attribution,'PENDING');
  const withdrawn=projectReckoning({...input,authority:null,sealed,revealed:true});
  assert.equal(withdrawn.phase,'PENDING');
  assert.equal(withdrawn.participants[0].testimony,undefined);
  assert.equal(withdrawn.canSubmit,false);
});

test('one credit per fallen Retainer, multiple credits for one eliminator, and contradictory evidence holds the affected claim',()=>{
  const view=projectReckoning({...input,authority,sealed});
  const proof=sealed.filter(row=>row.testimony.kind==='ELIMINATED_BY').map(row=>({
    authorityRevision:'source-r1',fallenPlayerId:row.playerId,eliminatorPlayerId:'b',evidenceId:'a'.repeat(64),
  }));
  assert.deepEqual(acceptedReckoningEliminations(view,[...proof,...proof]).map(x=>[x.fallenPlayerId,x.eliminatorPlayerId]),[['a','b'],['d','b']]);
  assert.deepEqual(acceptedReckoningEliminations(view,[...proof,{...proof[0],eliminatorPlayerId:'c'}]).map(x=>x.fallenPlayerId),['d']);
  const revised=projectReckoning({...input,authority:{...authority,revision:'source-r2'},sealed});
  assert.deepEqual(acceptedReckoningEliminations(revised,proof),[]);
  assert.deepEqual(acceptedReckoningEliminations(view,[]),[]);
  const disputed=projectReckoning({...input,authority,sealed,disputedPlayerIds:['a']});
  assert.deepEqual(acceptedReckoningEliminations(disputed,proof).map(x=>x.fallenPlayerId),['d']);
});

test('self attribution and extra targets on an uncredited testimony are refused',()=>{
  assert.equal(readReckoningTestimony({kind:'ELIMINATED_BY',eliminatorPlayerId:'a'},'a',roster),null);
  assert.equal(readReckoningTestimony({kind:'ELIMINATED_BY',eliminatorPlayerId:'x'},'a',roster),null);
  assert.equal(readReckoningTestimony({kind:'DISCONNECTED',eliminatorPlayerId:'b'},'a',roster),null);
  assert.deepEqual(readReckoningTestimony({kind:'UNATTRIBUTED',playerId:'b'},'a',roster),{kind:'UNATTRIBUTED'});
});
