/** One kept worker answer per recording, against the Firestore and Storage emulators: equal to a full derivation, reused
 * only while everything that decides it is unchanged, and never needed. Local evidence only; no hosted speed is implied.
 * Usage: node --expose-gc functions/tests/recording-social-evidence-emulator.mjs changes|failures
 *   | genuine <folder of genuine worker packages> | <sizes, such as 1,64> <the same folder>
 * The last two need the local worker in REPLAY_WORKER_URL, or several separated by commas. */
import assert from 'node:assert/strict';
import {brotliCompressSync as pack,brotliDecompressSync as unpack} from 'node:zlib';
import {randomBytes} from 'node:crypto';
import {getStorage} from 'firebase-admin/storage';

assert.equal(process.env.GCLOUD_PROJECT,'demo-native-publication-test');
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])assert.match(process.env[key]??'',/^(127\.0\.0\.1|localhost):\d+$/);
const {db}=await import('../lib/config/firebase.js');
const {bindingDigest,digest}=await import('../lib/engines/nativeRecordingIntegration.js');
const {bindSourceGrades}=await import('../lib/integration/privateProgression.js');
const {deriveAcceptedRecording}=await import('../lib/integration/hostedSourceDerivation.js');
const {collectV1Sources,readMyCommonSocialHistory:read,COMMON_SOCIAL_HISTORY_DERIVATION}=await import('../lib/queries/getMyCommonSocialHistory.js');
const {callVerifiedWorker}=await import('../lib/services/nativeRecordingValidation.js');
const {gameKey}=await import('../lib/services/evidenceReconciliation.js');
const {publishEvidence}=await import('../lib/services/evidenceWriter.js');
const {statisticsBindingKey}=await import('../lib/engines/statisticsExperience.js');
const {env,noEpisodes,noEpisodesFrom,seedCareer}=await import('./support/stored-profile-career.mjs');
const {serving,stored}=await import('./support/stored-profile-parity.mjs');

const processor='d'.repeat(64),[part,packages]=process.argv.slice(2),bucket=getStorage().bucket(process.env.GCLOUD_PROJECT+'.appspot.com');
const urls=process.env.REPLAY_WORKER_URL?.split(',');let turn=0;
const worker=payload=>callVerifiedWorker(urls[turn++%urls.length],'/social-e2e-progression-v1',payload);
let calls=[];
const counted=derive=>async(payload,signal)=>{calls.push(payload.snapshot.battleId);return derive(payload,signal);};
const input={db,bucket,actor:{playerId:'p1',authUid:'uid-p1'},request:{},env,derive:counted(packages?worker:noEpisodes)};
const keptRef=battle=>db.doc('gameEvidence/'+gameKey(battle,'g')+'/social/0');
const keptRows=async()=>(await db.collectionGroup('social').get()).docs;
const forget=async()=>Promise.all((await keptRows()).map(row=>row.ref.delete()));
/** The same database, with the kept answers' collection replaced. */
const over=social=>new Proxy(db,{get(target,name){
  if(name==='collection')return path=>path!=='gameEvidence'?target.collection(path):{doc:id=>{
    const ref=target.collection(path).doc(id);
    return new Proxy(ref,{get:(_,field)=>field==='collection'?sub=>sub==='social'?social:ref.collection(sub):
      typeof ref[field]==='function'?ref[field].bind(ref):ref[field]});}};
  return typeof target[name]==='function'?target[name].bind(target):target[name];}});
const empty={get:async()=>({docs:[]}),doc:()=>({set:async()=>{}})},without={...input,db:over(empty)};
const run=async(extra={})=>{calls=[];const value=await read({...input,...extra});return {value,calls:calls.sort()};};
const full=async(extra={})=>{const before=calls,value=await read({...without,...extra});calls=before;return value;};

if(['changes','failures'].includes(part))await verifySynthetic();
else if(part==='genuine')await verifyGenuine();
else await measureSizes(part.split(',').map(Number));
console.log('recording social evidence: PASS '+part);

async function verifySynthetic(){
  await seedCareer({db,bucket,size:5});
  const battles=['m00000','m00001','m00002','m00003'];// The fifth Battle has no recording.
  const first=await run();
  assert.deepEqual(first.calls,battles);assert.deepEqual(first.value,await full());
  assert.ok(first.value.rows.length>0);
  const again=async(label,expected=[],extra={})=>{
    const next=await run(extra);
    assert.deepEqual(next.calls,expected,label+' derived the wrong recordings');
    assert.deepEqual(next.value,await full(extra),label+' differs from a full derivation');
    if(expected.length)assert.deepEqual((await run(extra)).calls,[],label+' was not kept');
    return next.value;
  };
  assert.deepEqual(await again('unchanged'),first.value);
  if(part==='failures')return verifyFailures({battles,first,again});
  // Another player of the same Games, and records that are not the recording, use the same answers with live authority.
  await again('another player',[],{actor:{playerId:'p2',authUid:'uid-p2'}});
  const change=async(label,path,patch,expected=[],check=()=>{})=>{
    const ref=db.doc(path),before=(await ref.get()).data();
    await ref.update(patch);check(await again(label,expected));await ref.set(before);await run();
  };
  await change('player record','players/p2',{displayName:'x'});
  await change('Event record','events/e1',{title:'x'});
  await change('Season record','seasons/s',{title:'x'});
  await change('corrected result','matches/m00003/games/g',{'canonicalResult.revision':2});

  // Everything that decides the answer. A withdrawn recording is not asked for and contributes nothing.
  const source=async battle=>(await db.collection('matches/'+battle+'/games/g/replaySources').get()).docs[0].ref;
  const at=(await source('m00003')).path,sources=first.value.coverage.currentSources;
  await change('withdrawn',at,{state:'WITHDRAWN'},[],value=>assert.equal(value.coverage.currentSources,sources-1));
  await change('disputed','matches/m00003/games/g',{activeResultDisputeId:'d'},[],value=>assert.equal(value.coverage.currentSources,sources-1));
  await change('Game number','matches/m00003/games/g',{gameNumber:2},['m00003']);
  // A correction publishes a new revision of the source. A rollback publishes the earlier one again.
  const republish=async(patch,approved=env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION)=>db.runTransaction(async tx=>{
    const ref=db.doc(at),gameRef=db.doc('matches/m00003/games/g'),[row,game]=(await tx.getAll(ref,gameRef)).map(d=>d.data());
    const revision=game.replayStatisticsRevision+1,next={...row,...patch,replayStatisticsRevision:revision,layer2Revision:revision};
    next.experience={...row.experience,bindingKey:statisticsBindingKey({sourceHash:row.sourceHash,roster:game.players,mapping:next.playerMapping,opponents:[]})};
    tx.set(ref,next);tx.update(gameRef,{replayStatisticsRevision:revision});publishEvidence(tx,db,next,{},approved);
  });
  const mapping=(await db.doc(at).get()).data().playerMapping,ids=mapping.map(p=>p.playerId).reverse();
  await republish({playerMapping:mapping.map((p,i)=>({...p,playerId:ids[i]}))});
  assert.equal((await again('remapped',['m00003'])).coverage.currentSources,sources);
  await republish({playerMapping:mapping});
  assert.equal((await again('rolled back',['m00003'])).coverage.currentSources,sources);

  await verifyRelease({again,republish,at,battles,sources});
  // Without the owner's list a new processor attests none of the old recordings. Returning finds it unchanged.
  const moved=await run({env:{...env,AOF_NATIVE_REPLAY_PROCESSOR_REVISION:processor}}).catch(error=>({refused:error.code}));
  assert.ok(moved.refused||moved.value.rows.every(row=>row.stage===null));
  await again('processor restored');
  const {EU_TEST_R_V1}=await import('./support/eu-test-authority-fixture.mjs'),approval=db.doc(EU_TEST_R_V1.runtimePath),approved=(await approval.get()).data();
  await approval.update({status:'REVOKED'});
  await assert.rejects(run(),error=>error.code==='failed-precondition');assert.deepEqual(calls,[]);
  await approval.set(approved);
}

/** After a worker release: what the Games before it earned stays, with and without kept answers. */
async function verifyRelease({again,republish,at,battles,sources}){
  const {APPROVED_PROCESSORS_PATH,approveProcessor}=await import('../lib/integration/approvedProcessors.js');
  const list=db.doc(APPROVED_PROCESSORS_PATH),decision='https://github.com/Mathias-ao/League-of-Friends/issues/269#issuecomment-1';
  const before=env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION,earned=(await run()).value;
  const released={env:{...env,AOF_NATIVE_REPLAY_PROCESSOR_REVISION:processor},derive:counted(payload=>noEpisodesFrom(processor,payload))};
  const row=async()=>(await db.doc(at).get()).data();
  assert.equal(await approveProcessor(db,before,decision),'ADDED');
  // Released, but not approved yet: every kept answer counts. One that is lost has to wait for the approval.
  assert.deepEqual(await run(released),{value:earned,calls:[]});
  const kept=await keptRef('m00003').get();await kept.ref.delete();
  const waiting=await run(released);assert.deepEqual(waiting.calls,[]);assert.equal(waiting.value.coverage.pendingSources,earned.coverage.pendingSources+1);
  await kept.ref.set(kept.data());
  assert.equal(await approveProcessor(db,processor,decision),'ADDED');assert.equal(await approveProcessor(db,processor,decision),'ALREADY_LISTED');
  assert.deepEqual(await run(released),{value:earned,calls:[]},'a release changes nothing');
  await forget();
  assert.deepEqual(await run(released),{value:earned,calls:battles},'a rebuild without kept answers gives the same standing');
  assert.deepEqual(await run(released),{value:earned,calls:[]});
  assert.deepEqual(await run(),{value:earned,calls:[]},'also after a return to the earlier worker');
  // A correction and a withdrawal of a Game from before the release.
  const mapping=(await row()).playerMapping,ids=mapping.map(p=>p.playerId).reverse();
  await republish({playerMapping:mapping.map((p,i)=>({...p,playerId:ids[i]}))},before);
  assert.equal((await again('corrected after a release',['m00003'],released)).coverage.currentSources,sources);
  await republish({playerMapping:mapping},before);
  assert.deepEqual(await again('correction undone after a release',['m00003'],released),earned);assert.equal((await row()).processorRevision,before);
  const current=await row();await db.doc(at).update({state:'WITHDRAWN'});
  assert.equal((await again('withdrawn after a release',[],released)).coverage.currentSources,sources-1);await db.doc(at).set(current);
  // Two processors in one history, then one that nobody approved: only its own Game stops counting.
  await republish({processorRevision:processor},processor);
  assert.deepEqual(await again('two processors',['m00003'],released),earned);
  await republish({processorRevision:'e'.repeat(64)},'e'.repeat(64));
  const unknown=await again('unapproved processor',[],released);
  assert.equal(unknown.coverage.pendingSources,earned.coverage.pendingSources+1);assert.equal(unknown.coverage.currentSources,sources);
  await republish({processorRevision:before},before);assert.deepEqual(await again('approved again',['m00003'],released),earned);
  // A mistyped entry hides nothing. A record that is not the owner's stops the read.
  const approved=(await list.get()).data();
  await list.update({processors:[...approved.processors,{processorRevision:'x',approvalRef:decision}]});assert.deepEqual((await run(released)).value,earned);
  await list.update({status:'REVOKED'});await assert.rejects(run(released),error=>error.code==='failed-precondition');
  // Back to one processor: answers from a worker nobody approves now are asked for again.
  await list.delete();assert.deepEqual(await run(),{value:earned,calls:battles});
}

async function verifyFailures({battles,first,again}){
  // Damage of every kind is derived again and replaced, never served.
  const kept=(await keptRef('m00003').get()).data(),answer=unpack(kept.payload).toString();
  const sealed=(key,payload)=>({key,payload,parts:1,sha256:bindingDigest([key,digest(payload)])});
  const altered=change=>{const raw=JSON.parse(answer);change(raw);return sealed(kept.key,pack(JSON.stringify(raw)));};
  for(const [label,row] of Object.entries({
    'not compressed':{...kept,payload:Buffer.from('x')},'wrong digest':{...kept,sha256:'0'.repeat(64)},'text payload':{...kept,payload:'x'},'missing part':{...kept,parts:2,sha256:'0'.repeat(64)},'no parts':{...kept,parts:null},
    'another key':{...kept,key:'0'.repeat(64)},'another Game':(await keptRef('m00000').get()).data(),
    'another Game under this key':{...(await keptRef('m00000').get()).data(),key:kept.key},
    'sealed non-answer':sealed(kept.key,pack('{}')),'sealed non-JSON':sealed(kept.key,pack('{')),
    'sealed for another processor':altered(raw=>{raw.compatibility.legacy.processorRevision=processor;}),
    'sealed with an unknown method':altered(raw=>{raw.admission.version='OTHER';}),
  })){await keptRef('m00003').set(row);assert.deepEqual(await again(label,['m00003']),first.value);
    assert.deepEqual((await keptRef('m00003').get()).data(),kept,label);}

  // An answer larger than one document is kept in parts, and any part lost, stale or left over is noticed.
  const {keepRecordingAnswer,readRecordingAnswer}=await import('../lib/services/recordingSocialEvidence.js');
  const game={matchId:'large',gameId:'g'},text=randomBytes(1_200_000).toString('hex'),large=keptRef('large').parent;
  await keepRecordingAnswer(db,game,'k',text);
  assert.equal((await large.get()).size,2);assert.equal(await readRecordingAnswer(db,game,'k'),text);
  assert.equal(await readRecordingAnswer(db,game,'other'),null);
  const tail=(await large.doc('1').get()).data();
  await large.doc('1').set({...tail,payload:tail.payload.subarray(1)});assert.equal(await readRecordingAnswer(db,game,'k'),null);
  await large.doc('1').delete();assert.equal(await readRecordingAnswer(db,game,'k'),null);
  await large.doc('1').set(tail);await keepRecordingAnswer(db,game,'k','short');
  assert.equal(await readRecordingAnswer(db,game,'k'),'short');

  // Failure is Pending for this read and is never kept.
  await forget();
  const outage=await run({derive:async()=>{throw new Error('offline');}});
  assert.equal(outage.value.coverage.complete,false);assert.deepEqual(outage.value.rows.filter(row=>row.stage!==null),[]);
  assert.equal((await keptRows()).length,0);
  // A Game over the size limits: Pending with its reason, not asked again by a stored profile, and the rest is read.
  const tooLarge=async p=>{if(p.snapshot.battleId==='m00003')throw Object.assign(new Error('large'),{code:'out-of-range'});return noEpisodes(p);};
  const refusedGame=await run({...stored(input),derive:counted(tooLarge)});
  assert.equal(refusedGame.value.coverage.pendingSources,first.value.coverage.pendingSources+1);
  assert.ok(refusedGame.value.rows.some(row=>row.reasonCodes.includes('RECORDING_TOO_LARGE')&&row.stage===null));
  assert.equal((await keptRows()).length,3);assert.deepEqual(await read(serving(input)),refusedGame.value);
  await forget();await db.recursiveDelete(db.collection('finishedProfiles'));
  await assert.rejects(run({derive:async p=>{const raw=await noEpisodes(p);raw.admission.projectionRevision='0'.repeat(64);return raw;}}),e=>e.code==='data-loss');
  assert.equal((await keptRows()).length,0);

  // The derivation deadline passes during the second recording: this read is Pending and the next one finishes.
  const usual={...COMMON_SOCIAL_HISTORY_DERIVATION},deadlineMs=8_000,started=Date.now();let interrupted;
  Object.assign(COMMON_SOCIAL_HISTORY_DERIVATION,{concurrency:1,deadlineMs});
  try{interrupted=await run({derive:counted(async p=>{
    if(calls.length===2)await new Promise(done=>setTimeout(done,started+deadlineMs+500-Date.now()));return noEpisodes(p);})});}
  finally{Object.assign(COMMON_SOCIAL_HISTORY_DERIVATION,usual);}
  assert.equal(interrupted.calls.length,2);assert.equal(interrupted.value.coverage.complete,false);
  assert.equal((await keptRows()).length,2);
  assert.deepEqual(await again('interrupted',battles.filter(b=>!interrupted.calls.includes(b))),first.value);
  // Kept answers need no deadline: a read that may derive nothing is complete.
  COMMON_SOCIAL_HISTORY_DERIVATION.deadlineMs=-1;
  try{assert.deepEqual(await run(),{value:first.value,calls:[]});}finally{Object.assign(COMMON_SOCIAL_HISTORY_DERIVATION,usual);}

  await forget();calls=[];
  assert.deepEqual(await Promise.all([read(input),read(input)]),[first.value,first.value],'two readers at once');
  assert.equal((await keptRows()).length,battles.length);await again('after two readers');

  // The kept copy is optional on both sides, and its loss is logged without naming anyone.
  const refused=async()=>{throw Object.assign(new Error('refused p1'),{code:'unavailable'});};
  const output=[],writes=[process.stdout.write,process.stderr.write];
  process.stdout.write=process.stderr.write=text=>{output.push(String(text));return true;};
  try{for(const social of [{...empty,get:refused},{...empty,doc:()=>({set:refused})}])assert.deepEqual((await run({db:over(social)})).value,first.value);}
  finally{[process.stdout.write,process.stderr.write]=writes;}
  assert.equal(output.filter(line=>/Recording social evidence (read|write) failed/.test(line)).length,2*battles.length);
  assert.ok(!/p1|refused|m0000/.test(output.join('')));

  // A stored profile whose read kept new answers is current at once, and stays so when they are replaced or lost.
  await forget();const profile=await run(stored(input));
  assert.deepEqual(profile.calls,battles);assert.deepEqual(profile.value,first.value);
  assert.equal((await keptRows()).length,battles.length);
  assert.deepEqual(await read(serving(input)),first.value);
  await forget();assert.deepEqual(await read(serving(input)),first.value);

  // After acceptance: derived once, for everyone, and a failure there is silent.
  const accept=extra=>deriveAcceptedRecording({db,bucket,env,actor:input.actor,matchId:'m00003',gameId:'g',derive:input.derive,...extra});
  for(const extra of [{derive:async()=>{throw new Error('offline');}},{actor:{playerId:'p9',authUid:'uid-p9'}},{matchId:'m00004'},
    {env:{...env,AOF_HOSTED_SOCIAL_PRIVATE:''}},{env:{...env,AOF_NATIVE_REPLAY_PROCESSOR_REVISION:processor}}]){
    await accept(extra);assert.equal((await keptRows()).length,0);}
  calls=[];await accept();await accept();assert.deepEqual(calls,['m00003']);
  await again('accepted',battles.slice(0,3));
}

/** Every genuine recording: a full derivation for the live source, exactly as before, against the kept answer. */
async function verifyGenuine(){
  const size=(await import('node:fs')).readdirSync(packages).filter(name=>/^\d+$/.test(name)).length;
  await seedCareer({db,bucket,size,packages});
  // Any one read may reach its deadline, so read until nothing is left to derive.
  const {value,rounds}=await readUntilComplete();
  assert.equal(value.coverage.complete,true);
  const controller=new AbortController(),check=()=>{};
  calls=[];const kept=await collectV1Sources(input,controller,Date.now(),check);assert.deepEqual(calls,[]);
  const opaque=new Set(),scrub=(a,b,path)=>{// Records every differing leaf by name, so that none can hide.
    if(a&&b&&typeof a==='object'&&typeof b==='object'){
      assert.deepEqual(Object.keys(a),Object.keys(b),path);
      for(const key of Object.keys(a))scrub(a[key],b[key],Array.isArray(a)?path:path+'.'+key);
    }else if(!Object.is(a,b)){assert.match(a,/^[a-z0-9-]*[a-f0-9]{64}$/,path);opaque.add(path);}
  };
  const compare=async(loaded,i)=>{
    const {source}=loaded,schedule=kept.current.scheduleOrders.find(s=>s.battleId===source.battleId&&s.gameId===source.gameId);
    const artifact=async metadata=>({metadata,base64:(await bucket.file(metadata.path).download())[0].toString('base64')});
    const raw=await worker({snapshot:source,events:await artifact(loaded.recordedEvents),statisticsArtifact:await artifact(loaded.statisticsArtifact),
      historicalOrder:{leagueOrderKey:null,gameNumber:loaded.game.gameNumber,order:'UNKNOWN'}});
    const bound=bindSourceGrades(raw,source,loaded.statistics,env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION,schedule,loaded.game.gameNumber,kept.policy.binder);
    scrub(kept.bound[i],bound,'bound');
    const parts=(await keptRef(source.battleId).parent.get()).docs.map(doc=>doc.data().payload);
    console.log(JSON.stringify({genuine:i+1,players:source.roster.length,cards:bound.cards.length,
      admitted:bound.cards.filter(c=>c.decision==='SOURCE_ADMITTED').length,keptBytes:Buffer.concat(parts).length,answerBytes:unpack(Buffer.concat(parts)).length}));
  };
  const queue=[...kept.current.loaded.entries()];
  await Promise.all(urls.map(async()=>{while(queue.length){const [i,loaded]=queue.shift();await compare(loaded,i);}}));
  // Only revisions that also name the reader's authority may differ. Every meaning, reason, identity and order is equal.
  console.log(JSON.stringify({rounds,differingRevisions:[...opaque].sort()}));
  for(const path of opaque)assert.match(path,/\.(incidentRevision|claimRevision|inferenceId|supportRefs\.(id|revision|digest))$/);
}

/** A read may reach its deadline, or run out of time altogether. What it derived is kept and the next one goes on. */
async function readUntilComplete(step=async job=>({value:await job()})){
  for(let rounds=1;rounds<20;rounds++){
    calls=[];const before=(await keptRows()).length;
    const {value}=await step(()=>read(input).catch(error=>{
      if(error.code!=='deadline-exceeded')throw error;return {coverage:{complete:false},timedOut:true};}),rounds);
    if(value.coverage.complete)return {value,rounds};
    assert.ok((await keptRows()).length>before,'every read makes progress');
  }
  assert.fail('The career was never complete');
}

async function measureSizes(sizes){
  for(const size of sizes){
    await seedCareer({db,bucket,size,packages});
    const measure=async job=>{
      for(let i=0;i<2;i++){global.gc?.();await new Promise(done=>setTimeout(done,50));}calls=[];const base=process.memoryUsage();let peak=0;
      const sample=setInterval(()=>{const now=process.memoryUsage();peak=Math.max(peak,now.heapUsed+now.arrayBuffers);},10);
      const started=performance.now(),value=await job();clearInterval(sample);
      return {value,cost:{ms:Math.round(performance.now()-started),asked:calls.length,complete:value.coverage.complete,...(value.timedOut?{timedOut:true}:{}),
        peakHeapMB:Math.round(Math.max(0,peak-base.heapUsed-base.arrayBuffers)/1048576)}};
    };
    const show=(step,{cost})=>console.log(JSON.stringify({games:size,distinct:Math.min(size,18),step,...cost}));
    const first=await readUntilComplete(async(job,round)=>{const row=await measure(job);show('read '+round,row);return row;});
    const warm=await measure(()=>read(input));show('all recordings kept',warm);assert.deepEqual(warm.value,first.value);
    await keptRef('m'+String(size-1).padStart(5,'0')).delete();// The newest recording, not derived yet.
    const next=await measure(()=>read(stored(input)));show('one new Game',next);assert.deepEqual(next.value,first.value);
    const profile=await measure(()=>read(serving(input)));show('stored profile',profile);assert.deepEqual(profile.value,first.value);
  }
}
