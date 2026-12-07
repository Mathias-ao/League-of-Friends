import test from 'node:test';
import assert from 'node:assert/strict';
import {readQualifiedEventEvidence} from '../lib/integration/eventEvidence.js';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {BATTLE_OCCURRENCE_VERSION,occurrenceSourceBinding} from '../lib/integration/battleOccurrence.js';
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
  return {read,match,event,invitation,game,source,store};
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
  const hash='b'.repeat(64);
  f.event.warmupMatchIds.push('formal');
  f.store.set('matches/formal',{...f.match,warmupChallenge:undefined,scoringSnapshot:{rules:{act:'WARMUP'}}});
  f.store.set('matches/formal/games/G1',{...f.game,activeReplayStatisticsId:hash});
  f.store.set('matches/formal/games/G1/replaySources/'+hash,{...f.source,matchId:'formal',sourceHash:hash});
  f.match.mercenary={mercenaryPlayerId:'a',assistedPlayerId:'b',agreedAt,
    formalMatchId:'formal',formalRevision:1,formalSourceHash:hash};
  f.match.eventEconomyTerms={kind:'ORDINARY_WARMUP',agreement};
  Object.assign(f.invitation,{mercenary:true,agreedAt,formalMatchId:'formal',economyTerms:{agreement}});
  const rows=await f.read();
  assert.deepEqual(rows.map(({kind,actorPlayerId,targetPlayerId,significance})=>
    [kind,actorPlayerId,targetPlayerId,significance]),[['MERCENARY_ASSISTANCE','a','b',1]]);
  f.store.get('matches/formal/games/G1/replaySources/'+hash).state='WITHDRAWN';
  assert.deepEqual(await f.read(),[]);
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
  assert.deepEqual((await f.read('a',true)).map(row=>row.gallantry??null),[2,null]);
  f.match.eventEconomyTerms.agreement={...agreement,digest:'tampered'};
  assert.deepEqual((await f.read('a',true)).map(row=>row.significance),[0.5,0.5]);
});

test('admitted Event deeds require all canonical Games and remain Pending without order',async()=>{
  const f=fixture(),deeds=await f.read();
  const source={battleId:'battle',gameId:'G1',eventId:'event',seasonId:'season',gameGuid:'original',
    authorityRevision:f.source.sourceHash,statisticsRevision:1,outcome:{qualification:'OFFICIAL'}};
  const game={gameNumber:1,gameId:'G1'};
  const current={battles:[{battleId:'battle',gameIds:['G1','G2'],gameManifestComplete:true,sources:[{source,game}]}],
    occurrenceBattles:[{battleId:'battle',match:f.match,event:f.event,planId:null,plan:null,games:[{game,gameId:'G1'}]}]};
  assert.deepEqual(projectSocialEventProgression('a',current,deeds,true)[0].missingBattles,['battle']);
  current.battles[0].gameIds=['G1'];
  const history=projectSocialEventProgression('a',current,deeds,true)[0].history;
  assert.equal(history.projections.length,2);
  assert.ok(history.projections.every(row=>row.currentStage===null&&row.pendingReasons.includes('ORDER_UNAVAILABLE')));
  assert.deepEqual(history.receipts,[]);
});

test('Mercenary Reputation is owner-private and approved occurrence cannot bypass its runtime gate',()=>{
  const f=fixture(),hash=f.source.sourceHash;
  const game={...f.game,gameNumber:1};
  const match={...f.match,seriesRule:{maxGames:1,gamesRequiredToWin:1},scoringSnapshot:{rules:{act:'WARMUP'}}};
  const battle={battleId:'battle',match,event:f.event,planId:null,plan:null,games:[{game,gameId:'G1',
    source:{sourceHash:hash,gameGuid:'original',mappingDigest:'exact',provenanceDigest:hash,publicationAtMs:1000}}]};
  const binding=occurrenceSourceBinding(battle);
  assert.ok(binding);
  battle.occurrence={version:BATTLE_OCCURRENCE_VERSION,status:'APPROVED',battleId:'battle',sourceBinding:binding,
    revision:1,proof:{kind:'ADMIN_REVIEWED'},precedes:[],bounds:[{gameId:'G1',notBeforeMs:200,notAfterMs:500}]};
  const source={battleId:'battle',gameId:'G1',eventId:'event',seasonId:'season',gameGuid:'original',
    authorityRevision:hash,statisticsRevision:1,outcome:{qualification:'OFFICIAL'}};
  const current={battles:[{battleId:'battle',gameIds:['G1'],gameManifestComplete:true,sources:[{source,game}]}],
    occurrenceBattles:[battle]};
  const deeds=[{kind:'MERCENARY_ASSISTANCE',battleId:'battle',eventId:'event',actorPlayerId:'a',
    targetPlayerId:'b',sourceRevision:hash,significance:1,repeatedChallenge:false}];
  const read=(owner,enabled)=>projectSocialEventProgression(owner,current,deeds,enabled)
    .flatMap(row=>row.history.projections);
  assert.deepEqual(read('b',true).map(row=>[row.subject.track,row.currentStage]),[['BOND',1]]);
  assert.equal(read('a',true).find(row=>row.subject.track==='CHIVALRY').careerUnits,1);
  assert.deepEqual(read('c',true),[]);
  assert.equal(read('b',false)[0].currentStage,null);
});
