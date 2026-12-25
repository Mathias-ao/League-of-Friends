/** Mature-career historical reading: complete, source-current careers beyond the former eight-Game
 * pilot budget through the one accepted evaluator and the shared derivation seam. Synthetic post-binding
 * fixtures prove history/coverage/resource semantics only; genuine admission is the Python authentic suite
 * and the genuine-source emulator phase. No hosted proof or runtime approval is implied. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {projectLivingHistoryView} from '../lib/integration/livingHistoryView.js';
import {deriveHostedSources} from '../lib/integration/hostedSourceDerivation.js';
import {COMMON_SOCIAL_HISTORY_MAX_OWN_GAMES,COMMON_SOCIAL_HISTORY_DERIVATION} from '../lib/queries/getMyCommonSocialHistory.js';
import {INT_B_LIMITS} from '../lib/queries/getMyPersonalityHistory.js';
import {digest} from '../lib/engines/nativeRecordingIntegration.js';
import {bound,bind,world} from './support/recording-history-fixture.mjs';

/** n Games, one per Battle, three Battles per Event, ids ascending in chronological order. */
const career=n=>Array.from({length:n},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e'+Math.ceil((i+1)/3),protective:true}));
function view(inputs,{pending=[],owner='p1'}={}){
  const groups=projectSocialEventProgression(owner,world(inputs,{official:true}),[],true,bind(inputs,()=>true,owner));
  return projectLivingHistoryView({owner,groups,pendingSources:pending,
    coverage:{ownBattles:inputs.length,ownGames:inputs.length,currentSources:inputs.length-pending.length}});
}
const row=(v,track,direction=null)=>v.rows.find(r=>r.track===track&&r.direction===direction);
const shuffled=(list,seed)=>{const a=[...list];let s=seed;for(let i=a.length-1;i>0;i--){s=(s*1103515245+12345)&0x7fffffff;const j=s%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};

test('the common reader budget is the collector ceiling, not the former eight-Game pilot limit',()=>{
  assert.equal(COMMON_SOCIAL_HISTORY_MAX_OWN_GAMES,INT_B_LIMITS.maxOwnGames);
  assert.ok(COMMON_SOCIAL_HISTORY_MAX_OWN_GAMES>8);
  assert.ok(COMMON_SOCIAL_HISTORY_DERIVATION.deadlineMs<100_000,'derivation leaves budget for evaluation and the final fence');
});

test('a 30-Battle career is complete: no omitted or duplicated contribution, and input order is irrelevant',()=>{
  const inputs=career(30),base=view(inputs);
  assert.equal(base.coverage.complete,true);assert.equal(base.coverage.ownGames,30);
  assert.equal(row(base,'CHIVALRY').careerUnits,30,'every one of the 30 Battles contributes exactly one Chivalry unit');
  for(const variant of [[...inputs].reverse(),shuffled(inputs,7),shuffled(inputs,99),[...inputs.slice(11),...inputs.slice(0,11)]])
    assert.deepEqual(view(variant),base,'chronology comes from the approved schedule, never upload or array order');
  assert.deepEqual(bind([...inputs,...inputs.map(x=>structuredClone(x))]),bind(inputs),'duplicate perspectives of a Game never add credit');
});

test('withdrawal and replacement recompute exactly: no stale credit, no lost credit',()=>{
  const inputs=career(30),base=view(inputs);
  const withdrawn=view(inputs.filter((_,i)=>i!==14));
  assert.equal(row(withdrawn,'CHIVALRY').careerUnits,29,'one withdrawn Game removes exactly its own unit');
  const level=v=>row(v,'BOND','OUTGOING').stage*100+row(v,'BOND','OUTGOING').upBank;
  assert.ok(level(withdrawn)<=level(base));
  const replaced=career(30);replaced[14]=bound(15,{battle:'b15',event:'e5',protective:true});
  assert.deepEqual(view(replaced),base,'an identical corrected source gives the identical history');
  assert.deepEqual(view([...inputs.filter((_,i)=>i!==14),inputs[14]]),base,'restoring the withdrawn Game restores exactly the original');
});

test('incomplete coverage is honest Pending for affected subjects only, never a number or zero',()=>{
  const inputs=career(30);
  const affected=view(inputs.slice(0,29),{pending:[{seasonId:'s1',rosterPlayerIds:['p1','p2']}]});
  assert.ok(affected.rows.every(r=>r.progression==='PENDING'&&r.stage===null&&r.careerUnits===null&&r.upBank===null));
  assert.equal(affected.coverage.complete,false);
  const unknown=view(inputs.slice(0,29),{pending:[{seasonId:null,rosterPlayerIds:null}]});
  assert.ok(unknown.rows.every(r=>r.progression==='PENDING'),'an unknown scope withholds everything');
  const unrelated=view(inputs,{pending:[{seasonId:'s1',rosterPlayerIds:['p8','p9']}]});
  assert.ok(unrelated.rows.every(r=>r.progression==='PRIVATE_PREVIEW'),'a pending source without the owner or pair leaves them unaffected');
  assert.equal(unrelated.coverage.complete,false,'coverage still reports the pending source');
});

test('scale: a 64-Game career evaluates within a bounded time and stays deterministic',()=>{
  const inputs=career(64),started=Date.now();
  const first=view(inputs);
  assert.ok(Date.now()-started<20_000,'evaluation stays well inside the 100 s read budget');
  assert.equal(row(first,'CHIVALRY').careerUnits,64);
  assert.deepEqual(view(shuffled(inputs,3)),first);
  assert.ok(JSON.stringify(first).length<64*1024,'the owner view stays small regardless of career length');
  assert.equal(first.publicationAllowed,false,'concealed progression: nothing is public');
});

// ---- Derivation seam: bounded, order-preserving, behaviour-preserving by default ----
function source(i,bytes=1000){
  const buffer=Buffer.alloc(bytes,i),meta={bytes,uncompressedBytes:bytes*3,path:'p/'+i,generation:'1',sha256:digest(buffer)};
  return {buffer,loaded:{source:{battleId:'b'+i,matchId:'b'+i,gameId:'g'+i,gameGuid:'guid'+i,eventId:'e1',seasonId:'s1',
    authorityRevision:'a'.repeat(62)+String(i).padStart(2,'0'),statisticsRevision:'r'+i,roster:[{playerId:'p1'},{playerId:'p2'}]},
    recordedEvents:meta,statisticsArtifact:meta,game:{gameNumber:i},producerRevision:'x',sourceAttestationRevision:'y',statistics:{}}};
}
async function derive(n,{bytes=1000,delay=5,opts={}}={}){
  const items=Array.from({length:n},(_,i)=>source(i+1,bytes));
  const files=new Map(items.map(x=>[x.loaded.recordedEvents.path,x.buffer]));
  let inFlight=0,peak=0,calls=0;
  const result=await deriveHostedSources({db:null,bucket:{file:path=>({download:async()=>[files.get(path)]})},env:{},
    current:{pending:[],loaded:items.map(x=>x.loaded),scheduleOrders:[]},policy:{sourceQualified:()=>true,processorApproved:()=>true},binder:{},
    derive:async()=>{calls++;inFlight++;peak=Math.max(peak,inFlight);await new Promise(r=>setTimeout(r,delay));inFlight--;throw new Error('worker unavailable');},
    signal:new AbortController().signal,check:()=>{},...opts});
  return {result,peak,calls};
}

test('derivation: default is serial, and bounded concurrency gives the identical ordered result',async()=>{
  const serial=await derive(12);
  assert.equal(serial.peak,1);
  const parallel=await derive(12,{opts:{concurrency:3,inFlightByteCap:1e9}});
  assert.ok(parallel.peak>1&&parallel.peak<=3);
  assert.deepEqual(parallel.result.chapters,serial.result.chapters);
  assert.deepEqual(parallel.result.pendingSources,serial.result.pendingSources);
  assert.deepEqual(parallel.result.bound.map(b=>b.source.gameId),serial.result.bound.map(b=>b.source.gameId));
  assert.equal(parallel.result.chapters.length,12,'every source has a chapter: none omitted');
  assert.ok(parallel.result.pendingSources.every(p=>p.reason==='WORKER_TRANSPORT_UNAVAILABLE'));
});

test('derivation: in-flight compressed bytes are capped, but one source always progresses',async()=>{
  const capped=await derive(8,{bytes:1000,opts:{concurrency:4,inFlightByteCap:5000}});
  assert.ok(capped.peak<=2,'2000 bytes per source and a 5000 cap allow at most two lanes');
  const tiny=await derive(5,{bytes:1000,opts:{concurrency:4,inFlightByteCap:10}});
  assert.equal(tiny.peak,1);assert.equal(tiny.result.chapters.length,5);
});

test('derivation: sources not started by the deadline stay Pending (affected subjects), never silently dropped',async()=>{
  const late=await derive(6,{opts:{deadlineAtMs:Date.now()-1}});
  assert.equal(late.calls,0,'no worker call after the deadline');
  assert.equal(late.result.chapters.length,6);assert.equal(late.result.bound.length,6);
  assert.equal(late.result.pendingSources.length,6);
  assert.ok(late.result.pendingSources.every(p=>!p.reason&&Array.isArray(p.rosterPlayerIds)&&p.rosterPlayerIds.length===2));
  assert.ok(late.result.bound.every(b=>b.cards.length===0&&b.effects.length===0),'empty evidence is never numerical');
  const v=projectLivingHistoryView({owner:'p1',groups:[],pendingSources:late.result.pendingSources,coverage:{ownBattles:6,ownGames:6,currentSources:0}});
  assert.equal(v.coverage.complete,false);
});

test('derivation: a Game that is too large or too slow leaves only itself Pending, and the read goes on',async()=>{
  const items=[1,2,3,4,5,6].map(i=>source(i)),asked=[];
  items[5].loaded.statisticsArtifact={...items[5].loaded.statisticsArtifact,uncompressedBytes:undefined};
  items[1].loaded.statisticsArtifact={...items[1].loaded.statisticsArtifact,uncompressedBytes:142*1024*1024};
  items[2].loaded.recordedEvents={...items[2].loaded.recordedEvents,bytes:17*1024*1024};
  const files=new Map(items.map((x,i)=>['p/'+(i+1),x.buffer])),started=Date.now();
  const result=await deriveHostedSources({db:null,bucket:{file:path=>({download:async()=>[files.get(path)]})},env:{},
    current:{pending:[],loaded:items.map(x=>x.loaded),scheduleOrders:[]},policy:{sourceQualified:()=>true,processorApproved:()=>true},binder:{},
    concurrency:3,inFlightByteCap:1e9,answerByMs:started+300,signal:new AbortController().signal,check:()=>{},
    derive:({snapshot},signal)=>new Promise((_,reject)=>{asked.push(snapshot.gameId);
      if(snapshot.gameId==='g4')reject(Object.assign(new Error('too large'),{code:'out-of-range'}));
      else signal.addEventListener('abort',()=>reject(signal.reason));})});
  assert.ok(Date.now()-started<5000,'a slow answer is not waited for');
  assert.deepEqual(asked,['g1','g4','g5'],'a Game known to be too large is not sent');
  assert.deepEqual(result.pendingSources.map(p=>p.reason),['WORKER_TRANSPORT_UNAVAILABLE','RECORDING_TOO_LARGE','RECORDING_TOO_LARGE','RECORDING_TOO_LARGE','WORKER_TRANSPORT_UNAVAILABLE','RECORDING_SIZE_UNKNOWN']);
  assert.equal(result.chapters.length,6);assert.ok(result.bound.every(b=>b.effects.length===0));
});
