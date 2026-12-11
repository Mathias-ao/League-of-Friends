/** One Formal Duel lifecycle over the REAL social evaluator, run against whichever Firestore it is given
 * (the in-memory test double or the Firestore emulator).
 *
 * The standing p1 holds over p2 comes from a purpose-built multi-Event history (seven Events of p1's
 * Rivalry conduct toward p2 and three of p2's toward p1) bound by the real binder, evaluated by the real
 * evaluator and projected by the real owner view. Only the post-binding source envelopes are synthetic, so
 * this proves eligibility, economics and lifecycle semantics, NOT genuine-source admission. */
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {projectSocialEventProgression} from '../../lib/integration/socialEventProgression.js';
import {projectLivingHistoryView} from '../../lib/integration/livingHistoryView.js';
import {answerFormalDuel,invalidateFormalDuel,issueFormalDuel,reconcileFormalDuel,readMyFormalDuels}
  from '../../lib/services/formalDuel.js';
import {bound,bind,world} from './recording-history-fixture.mjs';

export const env={AOF_WAR_ROOM_DUEL_V1:'v1',GCLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1'};
const approvalPath='privatePilotApprovals/AOF_WAR_ROOM_FORMAL_DUEL_V1';
const approval={version:'AOF_WAR_ROOM_FORMAL_DUEL_V1',status:'APPROVED',projectId:env.GCLOUD_PROJECT,kind:'FORMAL_DUEL',
  decisionRef:'owner-duel-lifecycle',socialPolicyRevision:'social-1'};
const league={activeSeasonId:'S1',personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',
  revision:1,authorizationRef:'emperor-1',openedAt:Timestamp.fromMillis(500)}};
const member=(gold,role='PLAYER')=>({membershipStatus:'ACTIVE',role,goldBalance:gold});
export const seeds=()=>[['leagueState/singleton',league],[approvalPath,approval],
  ['players/p1',member(100)],['players/p2',member(0)],['players/p3',member(0)],['players/admin',member(0,'ADMIN')],
  ...['p1','p2','p3','admin'].map(p=>['authLinks/uid-'+p,{playerId:p}])];
export const actor=p=>({authUid:'uid-'+p,playerId:p});

/** The real evaluator's owner view over `forward` Events of p1->p2 and `reverse` Events of p2->p1. */
export function realRivalryView(forward,reverse,owner='p1'){
  const inputs=[];
  for(let i=1;i<=forward;i++)inputs.push(bound(i,{event:'e'+i,battle:'b'+i}));
  for(let i=1;i<=reverse;i++)inputs.push(bound(forward+i,{event:'e'+(forward+i),battle:'b'+(forward+i),reverse:true}));
  const groups=projectSocialEventProgression(owner,world(inputs,{official:true}),[],true,bind(inputs,()=>true,owner));
  return projectLivingHistoryView({owner,groups,pendingSources:[],
    coverage:{ownBattles:inputs.length,ownGames:inputs.length,currentSources:inputs.length}});
}

/** `io`: {db, seed(path,data), get(path), merge(path,patch)}; the world is already seeded. */
export async function runDuelLifecycle(io){
  const {db}=io;
  const historyOf=(forward,reverse)=>async input=>{
    const view=realRivalryView(forward,reverse,input.actor.playerId);
    await db.runTransaction(tx=>input.admit(tx,view));
    return view;
  };
  const context=history=>({db,bucket:{},env,history,socialAuthority:async()=>({names:{socialPolicyRevision:'social-1'}})});
  const later=days=>Date.now()+days*86_400_000;
  const offer=(requestId,opponentPlayerId,times)=>({opponentPlayerId,requestId,times,
    terms:{map:'Arabia',civilizations:'Any',victory:'CONQUEST'}});
  const wallet=async()=>{const p=await io.get('players/p1');return [p.goldBalance,p.goldReserved??0];};
  const refuses=(promise,code)=>assert.rejects(promise,e=>e.code===code);

  // The evaluator's own verdicts: stage III needs the reciprocal Events, and nothing less qualifies.
  const full=realRivalryView(7,3).rows.find(r=>r.track==='RIVALRY'&&r.direction==='OUTGOING'&&r.otherPlayerId==='p2');
  assert.deepEqual([full.progression,full.stage],['PRIVATE_PREVIEW',3]);
  const oneWay=realRivalryView(7,0).rows.find(r=>r.track==='RIVALRY'&&r.direction==='OUTGOING');
  assert.equal(oneWay.stage,2,'without reciprocity the evaluator stops at stage II');

  // Rejections of invalid authority leave nothing reserved.
  const times=[later(2)];
  await refuses(issueFormalDuel(context(historyOf(7,0)),actor('p1'),offer('r-low','p2',times)),'failed-precondition');
  await refuses(issueFormalDuel(context(historyOf(7,3)),actor('p1'),offer('r-other','p3',times)),'failed-precondition');
  await refuses(issueFormalDuel(context(historyOf(7,3)),actor('p2'),offer('r-wrong-owner','p1',times)),'failed-precondition');
  assert.deepEqual(await wallet(),[100,0]);

  // Reservation, then activation by the opponent's consent.
  const ctx=context(historyOf(7,3));
  const issued=await issueFormalDuel(ctx,actor('p1'),offer('r-ok','p2',times));
  assert.deepEqual(await wallet(),[100,60]);
  await refuses(answerFormalDuel(ctx,actor('p3'),{contractId:issued.contractId,revision:1,action:'ACCEPT',time:times[0]}),
    'not-found');
  const accepted=await answerFormalDuel(ctx,actor('p2'),{contractId:issued.contractId,revision:1,action:'ACCEPT',time:times[0]});
  const matchId=accepted.matchId,id=issued.contractId;
  assert.equal((await io.get('matches/'+matchId)).status,'READY');
  assert.equal((await io.get('matches/'+matchId)).warRoomContractId,id,'a standalone War Room Battle bound to its contract');

  // Commencement needs a genuine recording of this Battle between these two, not an upload alone.
  const gamePath='matches/'+matchId+'/games/G1';
  await io.merge(gamePath,{activeReplayStatisticsId:'hash1'});
  await io.seed(gamePath+'/replaySources/hash1',{state:'READY',matchId,gameId:'G1',sourceHash:'hash1',
    matchFacts:{game:{bodyParseComplete:false,observedDurationMs:0}},playerMapping:[{playerId:'p1'},{playerId:'p2'}]});
  assert.equal(await reconcileFormalDuel(ctx,id),null);
  assert.deepEqual(await wallet(),[100,60],'an accepted upload with no elapsed game is not play');
  await io.merge(gamePath+'/replaySources/hash1',{matchFacts:{game:{bodyParseComplete:true,observedDurationMs:900000}}});
  assert.equal(await reconcileFormalDuel(ctx,id),'IN_PLAY');
  assert.deepEqual(await wallet(),[40,0],'the fee is spent once, on genuine commencement');

  // Settlement follows the official result; a correction follows the corrected result and charges nothing more.
  await io.merge('matches/'+matchId,{status:'COMPLETED',canonicalResult:{winningPlayerIds:['p2'],revision:1,source:'PLAYER_CONFIRMED'}});
  assert.equal(await reconcileFormalDuel(ctx,id),'RESOLVED');
  assert.equal((await io.get('warRoomContracts/'+id)).outcome.winningPlayerIds[0],'p2');
  await io.merge('matches/'+matchId,{canonicalResult:{winningPlayerIds:['p1'],revision:2,source:'ADMIN_CORRECTED'}});
  await reconcileFormalDuel(ctx,id);
  assert.equal((await io.get('warRoomContracts/'+id)).outcome.winningPlayerIds[0],'p1');
  assert.deepEqual(await wallet(),[40,0]);
  assert.equal((await readMyFormalDuels({db},actor('p3'))).contracts?.length??0,0,'a bystander reads nothing');

  // Audited invalidation: never by a party, never without the evidence reviewed; it reverses the fee only.
  const ruling={contractId:id,reason:'Reviewed the retained activation evidence in full',evidenceRefs:['issue-218-evidence-ref']};
  await refuses(invalidateFormalDuel({db},actor('p1'),ruling),'permission-denied');
  await refuses(invalidateFormalDuel({db},actor('admin'),{contractId:id,reason:'no'}),'invalid-argument');
  await invalidateFormalDuel({db},actor('admin'),ruling);
  assert.deepEqual(await wallet(),[100,0]);
  assert.equal((await io.get('matches/'+matchId)).canonicalResult.revision,2,'the genuine Battle and its result stay');
}
