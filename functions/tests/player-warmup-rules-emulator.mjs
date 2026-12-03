import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {EXCLUSIVE_ORDINARY_WARMUP,resolvePlayerWarmupPolicy} from '../lib/engines/eventWarmupChallenge.js';
import {createEventWarmupChallenge,respondToEventWarmupChallenge} from '../lib/commands/events/playerWarmupChallenges.js';

const project='demo-aof-native-player';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.match(host,/^(127\.0\.0\.1|localhost):[0-9]+$/,'Use an isolated local Firestore emulator.');
const eventId='ordinary-warmup-rules';
const seasonId=eventId;
const eventRef=db.collection('events').doc(eventId);
const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
const now=Date.now();
await eventRef.set({seasonId,status:'ACTIVE',startsAt:Timestamp.fromMillis(now-1000),
  warmupOpensAt:Timestamp.fromMillis(now-1000),warmupClosesAt:Timestamp.fromMillis(now+600000),
  warmupPolicy:resolvePlayerWarmupPolicy({mode:'RIGID',gameConfig:config}),
  warmupPairingPolicy:EXCLUSIVE_ORDINARY_WARMUP,
  goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}}});
const id=role=>eventId+'-'+role;
for(const role of ['a','b','c','admin']){
  await db.collection('players').doc(id(role)).set({membershipStatus:'ACTIVE',role:role==='admin'?'ADMIN':'PLAYER'});
  await db.collection('authLinks').doc(id(role)).set({playerId:id(role)});
  await db.collection('seasons').doc(seasonId).collection('participants').doc(id(role)).set({status:'ENTERED'});
  await eventRef.collection('participants').doc(id(role)).set({rsvp:'YES',signupState:'CONFIRMED'});
}

const create=(name,opponent)=>createEventWarmupChallenge.run({auth:{uid:id('a')},data:{eventId,requestId:name,opponentPlayerId:id(opponent)}});
const respond=(invite,viewer,response='ACCEPT')=>respondToEventWarmupChallenge.run({auth:{uid:id(viewer)},data:{eventId,challengeId:invite.challengeId,response}});
const refused=await create('private-refusal','b');
assert.equal((await respond(refused,'b','DECLINE')).status,'DECLINED');
const first=await create('first','b'),second=await create('second','c');
const outcomes=await Promise.all([respond(first,'b'),respond(second,'c')]);
assert.deepEqual(outcomes.map(row=>row.status).sort(),['ACCEPTED','WITHDRAWN']);
assert.equal((await eventRef.collection('ordinaryWarmupReservations').get()).size,2);
assert.equal((await db.collection('matches').where('eventId','==',eventId).get()).size,1);

const endpoint='http://'+host+'/v1/projects/'+project+'/databases/(default)/documents/';
const base64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function read(path,role){
  const uid=role&&id(role), epoch=Math.floor(Date.now()/1000);
  const claims={sub:uid,user_id:uid,iat:epoch,exp:epoch+3600,aud:project,
    iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'custom'}};
  const token=base64({alg:'none',typ:'JWT'})+'.'+base64(claims)+'.';
  return fetch(endpoint+path,uid?{headers:{authorization:'Bearer '+token}}:undefined);
}
const eventPath='events/'+eventId;
for(const role of ['a','b','admin',null]){
  assert.equal((await read(eventPath+'/warmupChallenges/'+refused.challengeId,role)).status,403);
  assert.equal((await read(eventPath+'/warmupChallenges',role)).status,403);
  assert.equal((await read(eventPath+'/ordinaryWarmupReservations/'+id('a'),role)).status,403);
}
assert.equal((await read(eventPath,'admin')).status,200);
assert.equal((await read(eventPath+'/participants/'+id('a'),'admin')).status,200);
assert.equal((await read(eventPath+'/participants/'+id('a'),'a')).status,403);
assert.equal((await read('authLinks/'+id('admin'),'admin')).status,403);
const played=outcomes.find(row=>row.status==='ACCEPTED');
const opponent=outcomes[0].status==='ACCEPTED'?'b':'c';
const award={eventId,matchId:played.matchId,transactionType:'MATCH_REWARD',component:'MATCH_COMPLETION'};
await db.collection('goldLedger').doc(eventId+'-owner').set({...award,playerId:id('a'),amount:5});
await db.collection('goldLedger').doc(eventId+'-owner-correction').set({...award,playerId:id('a'),amount:-2,correction:true});
await db.collection('goldLedger').doc(eventId+'-opponent').set({...award,playerId:id(opponent),amount:11});
const roundoff=role=>getEventDetail.run({auth:{uid:id(role)},data:{eventId,section:'roundoff'}});
const [owner,peer,emperor]=await Promise.all([roundoff('a'),roundoff(opponent),roundoff('admin')]);
assert.deepEqual(owner.roundoff.viewerTreasury,{total:3,entries:[{matchId:played.matchId,component:'MATCH_COMPLETION',amount:3}]});
assert.equal(peer.roundoff.viewerTreasury.total,11);
assert.deepEqual(emperor.roundoff.viewerTreasury,{total:0,entries:[]});
await assert.rejects(getEventDetail.run({data:{eventId,section:'roundoff'}}),error=>error.code==='unauthenticated');
console.log('Concurrent invitations, private correspondence and owner Treasury passed.');
