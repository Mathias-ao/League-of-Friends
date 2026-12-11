import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {answerFormalDuel,invalidateFormalDuel,issueFormalDuel,readMyFormalDuels,reconcileFormalDuel}
  from '../lib/services/formalDuel.js';

const env={AOF_WAR_ROOM_DUEL_V1:'v1',GCLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1'};
const approvalPath='privatePilotApprovals/AOF_WAR_ROOM_FORMAL_DUEL_V1';
const approval={version:'AOF_WAR_ROOM_FORMAL_DUEL_V1',status:'APPROVED',projectId:env.GCLOUD_PROJECT,kind:'FORMAL_DUEL',
  decisionRef:'owner-duel-1',socialPolicyRevision:'social-1'};
const league={activeSeasonId:'S1',personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',
  revision:1,authorizationRef:'emperor-1',openedAt:Timestamp.fromMillis(500)}};
const member=(gold,role='PLAYER')=>({membershipStatus:'ACTIVE',role,goldBalance:gold});
const world=(gold=100,extra=[])=>memoryFirestore([['leagueState/singleton',league],[approvalPath,approval],
  ['players/a',member(gold)],['players/b',member(0)],['players/c',member(0)],['players/e',member(0,'ADMIN')],
  ...['a','b','c','e'].map(p=>['authLinks/uid-'+p,{playerId:p}]),...extra]);
const actor=p=>({authUid:'uid-'+p,playerId:p});
const rows=(stage,progression='PRIVATE_PREVIEW')=>[{track:'RIVALRY',direction:'OUTGOING',otherPlayerId:'b',progression,stage}];
const history=(list=rows(3))=>async input=>{
  const view={ownerPlayerId:input.actor.playerId,rows:list};
  await db.runTransaction(tx=>input.admit(tx,view));
  return view;
};
const context=(over={})=>({db,bucket:{},env,history:history(),
  socialAuthority:async()=>({names:{socialPolicyRevision:'social-1'}}),...over});
const later=days=>Date.now()+days*86_400_000;
const offer=(requestId='request-1',opponentPlayerId='b',times=[later(2),later(3)])=>
  ({opponentPlayerId,requestId,times,terms:{map:'Arabia',civilizations:'Any',victory:'CONQUEST'}});
const closed=e=>e.code==='failed-precondition';
const wallet=store=>[store.get('players/a').goldBalance,store.get('players/a').goldReserved??0];
const contract=(store,id)=>store.get('warRoomContracts/'+id);

async function arranged(gold=100){
  const store=world(gold),times=[later(2)];
  const issued=await issueFormalDuel(context(),actor('a'),offer('request-1','b',times));
  const accepted=await answerFormalDuel(context(),actor('b'),
    {contractId:issued.contractId,revision:1,action:'ACCEPT',time:times[0]});
  return {store,id:issued.contractId,accepted};
}
const play=(store,matchId,winner='b',revision=1)=>store.set('matches/'+matchId,{...store.get('matches/'+matchId),
  status:'COMPLETED',canonicalResult:{winningPlayerIds:[winner],revision}});

test('only a current verified directed Rivalry III under a named approval may issue; nothing else is reserved',async()=>{
  for(const [name,over,data] of [
    ['switched off',{env:{...env,AOF_WAR_ROOM_DUEL_V1:undefined}}],
    ['stage II',{history:history(rows(2))}],
    ['pending',{history:history(rows(null,'PENDING'))}],
    ['wrong direction',{history:history([{...rows(5)[0],direction:'INCOMING'}])}],
    ['wrong track',{history:history([{...rows(5)[0],track:'HOSTILITY'}])}],
    ['another policy',{socialAuthority:async()=>({names:{socialPolicyRevision:'social-2'}})}],
    ['other opponent',{},offer('request-1','c')]]){
    const store=world();
    await assert.rejects(issueFormalDuel(context(over),actor('a'),data??offer()),closed,name);
    assert.deepEqual(wallet(store),[100,0],name);
  }
  for(const override of [[approvalPath,{...approval,status:'REVOKED'}],['leagueState/singleton',{activeSeasonId:'S1'}]]){
    world(100,[override]);
    await assert.rejects(issueFormalDuel(context(),actor('a'),offer()),closed,override[0]);
  }
});

test('issue reserves exactly 60 once; reserved Gold cannot be promised twice and decline returns it',async()=>{
  const store=world(100),first=offer();
  const one=await issueFormalDuel(context(),actor('a'),first);
  assert.deepEqual(await issueFormalDuel(context(),actor('a'),first),one);
  assert.deepEqual(wallet(store),[100,60]);
  const second=context({history:history([{...rows(3)[0],otherPlayerId:'c'}])});
  await assert.rejects(issueFormalDuel(second,actor('a'),offer('request-2','c')),closed);
  await assert.rejects(issueFormalDuel(context(),actor('a'),offer('request-3')),e=>e.code==='already-exists');
  await assert.rejects(answerFormalDuel(context(),actor('c'),{contractId:one.contractId,revision:1,action:'DECLINE'}),
    e=>e.code==='not-found');
  await assert.rejects(answerFormalDuel(context(),actor('a'),{contractId:one.contractId,revision:1,action:'DECLINE'}),closed);
  await answerFormalDuel(context(),actor('b'),{contractId:one.contractId,revision:1,action:'DECLINE'});
  assert.deepEqual(wallet(store),[100,0]);
  assert.equal((await issueFormalDuel(second,actor('a'),offer('request-2','c'))).status,'INVITED');
});

test('counter-proposal needs renewed consent, standing is rechecked at activation, and the Battle pays nothing',async()=>{
  const store=world(),times=[later(4)];
  const {contractId}=await issueFormalDuel(context(),actor('a'),offer());
  await answerFormalDuel(context(),actor('b'),{contractId,revision:1,action:'COUNTER',times});
  const accept={contractId,revision:2,action:'ACCEPT',time:times[0]};
  await assert.rejects(answerFormalDuel(context(),actor('a'),{...accept,revision:1}),e=>e.code==='aborted');
  await assert.rejects(answerFormalDuel(context(),actor('b'),accept),closed);
  await assert.rejects(answerFormalDuel(context({history:history(rows(2))}),actor('a'),accept),closed);
  assert.equal(contract(store,contractId).matchId,null);
  const {matchId}=await answerFormalDuel(context(),actor('a'),accept);
  const match=store.get('matches/'+matchId);
  assert.deepEqual([match.eventId,match.format,match.context.affectsLeaguePoints,match.context.affectsGold,
    match.context.affectsWarRoomPoints,match.context.affectsPowerRating,match.goldRewardSnapshot.matchWin],
    [null,'ONE_V_ONE',false,false,false,true,0]);
  assert.deepEqual(wallet(store),[100,60]);
  assert.equal([...store.keys()].some(k=>k.startsWith('activity/')),false);
});

test('the fee is spent once on genuine commencement, survives disputes and follows result corrections',async()=>{
  const {store,id,accepted:{matchId}}=await arranged();
  assert.equal(await reconcileFormalDuel({db},id),null,'a date proves nothing');
  store.set('matches/'+matchId+'/games/G1',{...store.get('matches/'+matchId+'/games/G1'),activeReplayStatisticsId:'hash1'});
  store.set('matches/'+matchId+'/games/G1/replaySources/hash1',{state:'READY',matchId,gameId:'G1',sourceHash:'hash1'});
  assert.equal(await reconcileFormalDuel({db},id),'IN_PLAY');
  assert.equal(await reconcileFormalDuel({db},id),'IN_PLAY');
  assert.deepEqual(wallet(store),[40,0]);
  play(store,matchId);
  assert.equal(await reconcileFormalDuel({db},id),'RESOLVED');
  store.set('matches/'+matchId,{...store.get('matches/'+matchId),status:'DISPUTED',activeResultDisputeId:'d1'});
  assert.equal(await reconcileFormalDuel({db},id),'RESOLVED');
  assert.deepEqual(contract(store,id).outcome.winningPlayerIds,['b']);
  store.set('matches/'+matchId,{...store.get('matches/'+matchId),activeResultDisputeId:null});
  play(store,matchId,'a',2);
  await reconcileFormalDuel({db},id);
  assert.deepEqual(contract(store,id).outcome,{winningPlayerIds:['a'],resultRevision:2});
  assert.deepEqual(wallet(store),[40,0]);
});

test('cancellation needs both Retainers and no sign of play; invalidation reverses the fee but keeps the Battle',async()=>{
  const {store,id,accepted}=await arranged();
  const step=(p,revision)=>answerFormalDuel(context(),actor(p),{contractId:id,revision,action:'CANCEL'});
  await step('a',2);
  await assert.rejects(step('a',3),closed);
  store.set('matches/'+accepted.matchId+'/games/G1/recordingIngress/u1',{state:'RECEIVED'});
  await assert.rejects(step('b',3),closed);
  assert.deepEqual(wallet(store),[100,60]);
  store.delete('matches/'+accepted.matchId+'/games/G1/recordingIngress/u1');
  assert.equal((await step('b',3)).status,'CANCELLED');
  assert.deepEqual(wallet(store),[100,0]);

  const played=await arranged();
  play(played.store,played.accepted.matchId);
  await reconcileFormalDuel({db},played.id);
  const proof={contractId:played.id,reason:'Activation source was withdrawn as invalid'};
  await assert.rejects(invalidateFormalDuel({db},actor('a'),proof),e=>e.code==='permission-denied');
  await invalidateFormalDuel({db},actor('e'),proof);
  await invalidateFormalDuel({db},actor('e'),proof);
  assert.deepEqual(wallet(played.store),[100,0]);
  assert.equal(played.store.get('matches/'+played.accepted.matchId).status,'COMPLETED');
  assert.equal(await reconcileFormalDuel({db},played.id),null);
});

test('an unanswered invitation expires and releases; only its two parties can read it',async()=>{
  const store=world();
  const {contractId}=await issueFormalDuel(context(),actor('a'),offer());
  store.set('warRoomContracts/'+contractId,{...contract(store,contractId),expiresAtMs:Date.now()-1});
  assert.equal((await answerFormalDuel(context(),actor('b'),
    {contractId,revision:1,action:'ACCEPT',time:later(2)})).status,'EXPIRED');
  assert.deepEqual(wallet(store),[100,0]);
  assert.equal((await readMyFormalDuels({db},actor('b'))).duels.length,1);
  assert.equal((await readMyFormalDuels({db},actor('c'))).duels.length,0);
  assert.doesNotMatch(JSON.stringify(await readMyFormalDuels({db},actor('b'))),/Qualification|social-1/);
});

test('the active cap counts both Retainers',async()=>{
  const times=[later(2)];
  const busy=n=>['warRoomContracts/x'+n,{issuerPlayerId:'c',opponentPlayerId:'b',status:'ARRANGED'}];
  world(100,[busy(1),busy(2)]);
  const {contractId}=await issueFormalDuel(context(),actor('a'),offer('request-1','b',times));
  await assert.rejects(answerFormalDuel(context(),actor('b'),{contractId,revision:1,action:'ACCEPT',time:times[0]}),closed);
});

test('a lapsed invitation frees its Gold and pair when either Retainer returns',async()=>{
  const store=world();
  const {contractId}=await issueFormalDuel(context(),actor('a'),offer());
  store.set('warRoomContracts/'+contractId,{...contract(store,contractId),expiresAtMs:Date.now()-1});
  assert.equal((await issueFormalDuel(context(),actor('a'),offer('request-2'))).status,'INVITED');
  assert.equal(contract(store,contractId).status,'EXPIRED');
  assert.deepEqual(wallet(store),[100,60]);
});

test('a no-contest releases an unplayed Duel, and a final correction to no winner clears the old one',async()=>{
  const unplayed=await arranged(),game='matches/'+unplayed.accepted.matchId+'/games/G1';
  unplayed.store.set(game,{...unplayed.store.get(game),status:'NO_CONTEST'});
  assert.equal(await reconcileFormalDuel({db},unplayed.id),'CANCELLED');
  assert.deepEqual(wallet(unplayed.store),[100,0]);

  const {store,id,accepted:{matchId}}=await arranged();
  play(store,matchId);
  await reconcileFormalDuel({db},id);
  store.set('matches/'+matchId,{...store.get('matches/'+matchId),canonicalResult:{winningPlayerIds:[],revision:2}});
  assert.equal(await reconcileFormalDuel({db},id),'RESOLVED');
  assert.equal(contract(store,id).outcome,null);
  assert.deepEqual(wallet(store),[40,0]);
});

test('invalidating an unplayed Duel cancels its Battle',async()=>{
  const {store,id,accepted}=await arranged();
  await invalidateFormalDuel({db},actor('e'),{contractId:id,reason:'Activation source was withdrawn'});
  assert.equal(store.get('matches/'+accepted.matchId).status,'CANCELLED');
  assert.deepEqual(wallet(store),[100,0]);
});
