import test from 'node:test';
import assert from 'node:assert/strict';
import {readQualifiedEventEvidence} from '../lib/integration/eventEvidence.js';
import {quoteOrdinaryWarmup} from '../lib/engines/eventEconomy.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';

function fixture(){
  const time=number=>({toMillis:()=>number});
  const playerId=['a','b'];
  const result={revision:1,source:'PLAYER_CONFIRMED',type:'PLAYER_WIN',winningPlayerIds:['a']};
  const participants=playerId.map(playerId=>({playerId}));
  const match={status:'COMPLETED',format:'ONE_V_ONE',eventId:'event',seasonId:'season',participants,
    canonicalResult:{...result,sourceGameId:'G1'},warmupChallenge:{challengeId:'choice',chooserPlayerId:'a'}};
  const event={status:'PUBLISHED',seasonId:'season',warmupMatchIds:['battle']};
  const invitation={modelVersion:'AOF_PLAYER_WARMUPS_V1',status:'ACCEPTED',matchId:'battle',
    participantIds:playerId,acceptedPlayerIds:playerId,challengerPlayerId:'a',guestPlayerId:'b',
    option:{format:'ONE_V_ONE'},createdAt:time(100),acceptedAtByPlayer:{a:time(100),b:time(110)},resolvedAt:time(110)};
  const sourceHash='a'.repeat(64);
  const game={status:'COMPLETED',players:participants,replayStatisticsState:'READY',activeReplayStatisticsId:sourceHash,
    canonicalResult:result};
  const source={state:'READY',sourceHash,matchId:'battle',gameId:'G1',playerMapping:participants};
  const store=new Map([['matches/battle',match],['events/event',event],
    ['events/event/warmupChallenges/choice',invitation],
    ['matches/battle/games/G1',game],['matches/battle/games/G1/replaySources/'+sourceHash,source]]);
  const db={collection:name=>ref(name,true)};
  function ref(path,collection=false){
    return {path,id:path.split('/').at(-1),collectionRef:collection,firestore:db,
      collection:name=>ref(path+'/'+name,true),doc:id=>ref(path+'/'+id)};
  }
  const snapshot=ref=>({id:ref.id,ref,data:()=>store.get(ref.path)});
  const tx={get:async target=>target.collectionRef?
    {docs:[...store.keys()].filter(path=>path.startsWith(target.path+'/')&&
      path.split('/').length===target.path.split('/').length+1).map(path=>snapshot(ref(path)))}:snapshot(target)};
  const read=(owner='a',occurrenceEnabled=false)=>readQualifiedEventEvidence(tx,[snapshot(ref('matches/battle'))],
    owner,{occurrenceEnabled,reckoningEnabled:false});
  return {read,match,event,invitation,game,source};
}

test('current completed consent yields one directed initiative and one directed acceptance',async()=>{
  const f=fixture(),rows=await f.read();
  assert.deepEqual(rows.map(({kind,actorPlayerId,targetPlayerId,significance})=>
    [kind,actorPlayerId,targetPlayerId,significance]),[
    ['CHALLENGE_INITIATIVE','a','b',0.5],['VOLUNTARY_ACCEPTANCE','b','a',0.5],
  ]);
  assert.deepEqual(await f.read('outsider'),[]);
  assert.deepEqual(await f.read('b'),rows);
});

test('assignment, revoked consent, a replaced Battle or recording withdrawal yields no Event facts',async()=>{
  for(const change of [
    f=>delete f.match.warmupChallenge,
    f=>{f.invitation.status='WITHDRAWN';},
    f=>{f.invitation.acceptedPlayerIds=['a'];},
    f=>{f.match.replacementMatchId='different';},
    f=>{f.game.canonicalResult={...f.game.canonicalResult,revision:2};},
    f=>{f.source.state='WITHDRAWN';},
  ]){
    const f=fixture();change(f);
    assert.deepEqual(await f.read(),[]);
  }
});

test('completed voluntary Mercenary assistance gives only helper-to-beneficiary Bond evidence',async()=>{
  const f=fixture();
  const agreement={eventId:'event',matchId:'battle',pairingRevision:'choice',digest:'frozen-agreement'};
  const agreedAt=f.invitation.resolvedAt;
  f.match.mercenary={mercenaryPlayerId:'a',assistedPlayerId:'b',agreedAt};
  f.match.eventEconomyTerms={kind:'ORDINARY_WARMUP',agreement};
  Object.assign(f.invitation,{mercenary:true,agreedAt,economyTerms:{agreement}});
  const rows=await f.read();
  assert.deepEqual(rows.map(({kind,actorPlayerId,targetPlayerId,significance})=>
    [kind,actorPlayerId,targetPlayerId,significance]),[['MERCENARY_ASSISTANCE','a','b',1]]);
});

test('only the initiative rises to moderate on a valid pre-encounter stronger-opponent quote',async()=>{
  const f=fixture(),balance=loadEventEconomyBalance(),generation='b'.repeat(64);
  f.event.eventEconomyBalance=balance;
  const agreement=quoteOrdinaryWarmup({eventId:'event',matchId:'battle',pairingRevision:'choice',
    policy:balance.policy,ratingGeneration:generation,emperorPlayerId:null,players:[
      {playerId:'a',rating:{generation,value:1200,provisional:false}},
      {playerId:'b',rating:{generation,value:1200+balance.policy.cutoff,provisional:false}},
    ]});
  f.match.eventEconomyTerms={kind:'ORDINARY_WARMUP',policyFingerprint:balance.fingerprint,agreement};
  assert.deepEqual((await f.read('a',true)).map(row=>row.significance),[1,0.5]);
  f.match.eventEconomyTerms.agreement={...agreement,digest:'tampered'};
  assert.deepEqual((await f.read('a',true)).map(row=>row.significance),[0.5,0.5]);
});
