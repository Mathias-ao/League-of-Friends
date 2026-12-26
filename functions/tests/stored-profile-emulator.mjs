/** Stored player profiles against the Firestore and Storage emulators: equality with a complete fresh read, and no
 * reuse after any change to what the answer depended on. Local evidence only; no hosted speed is implied.
 * Usage: node --expose-gc functions/tests/stored-profile-emulator.mjs dependencies|changes|<sizes, such as 1,64> [folder of
 * genuine worker packages, for sizes only]. Genuine social profiles also need the local worker in REPLAY_WORKER_URL, and
 * exist only while every recording in the career is distinct. */
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {DocumentReference,Query,Transaction} from '@google-cloud/firestore';
import {getStorage} from 'firebase-admin/storage';

assert.equal(process.env.GCLOUD_PROJECT,'demo-native-publication-test');
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])assert.match(process.env[key]??'',/^(127\.0\.0\.1|localhost):\d+$/);
const {db}=await import('../lib/config/firebase.js');
const {finishedProfile}=await import('../lib/services/finishedProfile.js');
const {digest}=await import('../lib/engines/nativeRecordingIntegration.js');
const {readMyLivingHistory}=await import('../lib/queries/getMyLivingHistory.js');
const {readMyRetainerStanding}=await import('../lib/queries/getMyRetainerStanding.js');
const {EU_TEST_D2,EU_TEST_R_V1}=await import('./support/eu-test-authority-fixture.mjs');
const {callVerifiedWorker}=await import('../lib/services/nativeRecordingValidation.js');
const {declare}=await import('../lib/services/evidenceWriter.js');
const {env,noEpisodes,seedCareer}=await import('./support/stored-profile-career.mjs');
const {assertStoredParity,entry,readers,serving,slot,stored}=await import('./support/stored-profile-parity.mjs');
const part=process.argv[2],packages=process.argv[3],sizes=/^\d+(,\d+)*$/.test(part??'')?part.split(',').map(Number):[];
assert.ok(sizes.length||['dependencies','changes'].includes(part),'Name one part');
const bucket=getStorage().bucket(process.env.GCLOUD_PROJECT+'.appspot.com');
const worker=packages&&process.env.REPLAY_WORKER_URL;
const derive=worker?payload=>callVerifiedWorker(worker,'/social-e2e-progression-v1',payload):noEpisodes;
const input={db,bucket,actor:{playerId:'p1',authUid:'uid-p1'},request:{},env,derive};

let reads=0,seen=null;
const watch=(proto,name)=>{const original=proto[name];proto[name]=async function(...args){
  const result=await original.apply(this,args),docs=Array.isArray(result)?result:result?.docs??[result];
  reads+=docs.length;if(seen)for(const doc of docs)seen.add(doc.ref.path);return result;};};
watch(Query.prototype,'get');watch(DocumentReference.prototype,'get');watch(Transaction.prototype,'get');watch(Transaction.prototype,'getAll');
async function measure(run){
  reads=0;global.gc?.();
  const base=process.memoryUsage();let heap=0;
  const sample=setInterval(()=>{const now=process.memoryUsage();heap=Math.max(heap,now.heapUsed+now.arrayBuffers);},10);
  const started=performance.now(),value=await run();clearInterval(sample);
  return {value,ms:Math.round(performance.now()-started),documentReads:reads,
    peakHeapMB:Math.round(Math.max(0,heap-base.heapUsed-base.arrayBuffers)/1048576)};
}

const table=[];
for(const size of sizes){
  const {distinct}=await seedCareer({db,bucket,size,packages});
  const kinds=Object.keys(readers).filter(kind=>kind!=='social'||!packages||worker&&distinct);
  const report=await assertStoredParity(input,{measure,kinds});
  for(const [kind,row] of Object.entries(report)){
    if(kind==='history')assert.equal(row.fresh.value.coverage.ownGames,size);
    table.push({games:size,profile:kind,...Object.fromEntries(Object.entries(row).map(([step,{value,...cost}])=>[step,cost]))});
    console.log(JSON.stringify(table.at(-1)));
  }
}

const kinds=Object.keys(readers),cache=db.doc('finishedProfiles/p1'),noRelease={...env,AOF_DEPLOY_GIT_SHA:undefined};
const fresh=(kind,extra={})=>readers[kind]({...input,env:noRelease,...extra});
const read=(kind,extra={})=>readers[kind]({...stored(input),...extra});
// The product's own reuse decision, without paying for a rebuild.
const reused=(kind,context=stored(input))=>finishedProfile(context,kind,async()=>{throw new Error('REBUILD');})
  .then(()=>true,error=>{assert.equal(error.message,'REBUILD');return false;});
if(!sizes.length){await seedCareer({db,bucket,size:5});await (part==='dependencies'?verifyDependencies():verifyChanges());}
console.log('stored-profile emulator: PASS '+part);

async function verifyDependencies(){
  const answers={};

  // Independent of the fence: whatever document any read of a rebuild returned must be stamped.
  const stamps={};
  for(const kind of kinds){
    seen=new Set();answers[kind]=await read(kind);const returned=[...seen];seen=null;
    assert.deepEqual(answers[kind],await fresh(kind));
    const {stamp}=stamps[kind]=await entry(input,kind);
    stamps[kind].revisions=[...stamp.matches.filter(row=>row[1]!==null),...stamp.sets.flatMap(set=>set.rows),...stamp.documents];
    const covered=new Set([...stamp.matches,...stamps[kind].revisions].map(row=>row[0]));
    assert.deepEqual(returned.filter(path=>!covered.has(path)&&path!==cache.path),[],kind+' has an unstamped dependency');
  }
  // The career exercises every Game set and Season list the social projection reads.
  const social=stamps.social.stamp;
  assert.ok(stamps.living.stamp.documents.some(row=>row[0]==='chronicleInscriptions/p1'),'sealing an inscription renews the profile');
  assert.ok(social.sets.some(set=>set.path==='events'&&set.where)&&social.sets.some(set=>set.path==='matches'&&set.where));
  assert.ok(social.documents.some(row=>row[0].startsWith('battleReckonings/')));
  assert.ok(social.documents.some(row=>row[0].startsWith('events/e1/warmupChallenges/')));
  assert.ok(answers.social.rows.length>0,'Event deeds reach the stored view');
  assert.ok(answers.history.pending.length>0,'the Battle without a recording stays Pending');

  // Any change to, removal of or creation of any one dependency prevents reuse of every profile that has it.
  const restamp=async(path,snapshot)=>{
    for(const kind of kinds){
      for(const row of stamps[kind].revisions)if(row[0]===path)
        [row[1],row[2]]=snapshot.exists?[snapshot.updateTime.seconds,snapshot.updateTime.nanoseconds]:[null,null];
      const payload=gzipSync(JSON.stringify({stamp:stamps[kind].stamp,response:stamps[kind].response}));
      await cache.set({[kind]:{payload,sha256:digest(payload)}},{merge:true});
    }
  };
  const paths=[...new Set(kinds.flatMap(kind=>stamps[kind].revisions.map(row=>row[0])))];
  for(const path of paths){
    const ref=db.doc(path),before=await ref.get(),using=kinds.filter(kind=>stamps[kind].revisions.some(row=>row[0]===path));
    const refused=async change=>{
      assert.deepEqual(await Promise.all(using.map(kind=>reused(kind))),using.map(()=>true),'not reused before '+change+' '+path);
      await (change==='remove'?ref.delete():ref.set({...before.data(),touched:true}));
      assert.deepEqual(await Promise.all(using.map(kind=>reused(kind))),using.map(()=>false),'reused after '+change+' '+path);
      await (before.exists?ref.set(before.data()):ref.delete());
      await restamp(path,await ref.get());
    };
    await refused('change');if(before.exists)await refused('remove');
  }
  console.log('Every one of '+paths.length+' recorded dependencies prevents reuse when changed, removed or created');

  // Insertions into every stamped set, and into the league.
  for(const path of ['matches/zz-new',...social.sets.map(set=>set.path+'/zz-new')]){
    const affected=kinds.filter(kind=>path.startsWith('matches/zz')||stamps[kind].stamp.sets.some(set=>path===set.path+'/zz-new'));
    await db.doc(path).set({seasonId:'s',participants:[]});
    for(const kind of affected)assert.equal(await reused(kind),false,kind+' after inserting '+path);
    await db.doc(path).delete();
  }
  // Another pair's Battle can change without costing this player a rebuild.
  await db.doc('matches/z-unrelated').update({status:'COMPLETED'});
  for(const kind of kinds)assert.equal(await reused(kind),true,kind+' after an unrelated Battle');

}

async function verifyChanges(){
  const answers=Object.fromEntries(await Promise.all(kinds.map(async kind=>[kind,await read(kind)])));
  // Every Function of a release shares the copy. Another release, processor, setting, owner or link does not.
  const context=changes=>({...stored(input),env:{...stored(input).env,...changes}});
  for(const kind of kinds){
    for(const revision of ['getmylivinghistory-00001-abc','getretainersummary-00007-xyz'])
      assert.deepEqual(await readers[kind]({...serving(input),env:context({K_REVISION:revision}).env}),answers[kind]);
    assert.equal(await reused(kind,context({K_REVISION:'getmylivinghistory-00002-def',K_SERVICE:'other'})),true);
    for(const change of [{AOF_DEPLOY_GIT_SHA:'b'.repeat(40)},{AOF_DEPLOY_GIT_SHA:undefined},{AOF_DEPLOY_GIT_SHA:'unknown'},
      {AOF_NATIVE_REPLAY_PROCESSOR_REVISION:'d'.repeat(64)},{AOF_RECKONING_V1:undefined},{AOF_NEW_SETTING:'1'}])
      assert.equal(await reused(kind,context(change)),false,kind+JSON.stringify(change));
    assert.equal(await reused(kind,{...stored(input),actor:{playerId:'p1',authUid:'uid-other'}}),false);
  }
  await db.doc('finishedProfiles/p2').set((await cache.get()).data());
  assert.equal(await reused('living',{...stored(input),actor:{playerId:'p2',authUid:'uid-p2'}}),false,'never another player\'s answer');
  await db.doc('finishedProfiles/p2').delete();
  for(const damage of [{payload:Buffer.from('not gzip')},{sha256:'0'.repeat(64)},{payload:'text'}]){
    await cache.set({living:{...await slot(input,'living'),...damage}},{merge:true});
    assert.deepEqual(await read('living'),answers.living);
  }
  // A correct digest does not make a stamp or an answer valid.
  const entries=Object.fromEntries(await Promise.all(kinds.map(async kind=>[kind,await entry(input,kind)])));
  for(const kind of kinds){
    const {stamp,response}=entries[kind];
    for(const wrong of [{response},{stamp:null,response},{stamp:{scope:stamp.scope},response},{stamp:{...stamp,matches:null},response},
      {stamp:{...stamp,sets:null},response},{stamp:{...stamp,documents:[['not a document',1,1]]},response},{stamp:[],response},{stamp},null,[]]){
      const payload=gzipSync(JSON.stringify(wrong));
      await cache.set({[kind]:{payload,sha256:digest(payload)}},{merge:true});
      assert.equal(await reused(kind),false,kind+JSON.stringify(wrong)?.slice(0,60));
      assert.deepEqual(await read(kind),answers[kind]);
      const again=await entry(input,kind),rows=({stamp})=>stamp.documents.map(row=>JSON.stringify(row)).sort();
      assert.deepEqual(again.response,response);assert.deepEqual(rows(again),rows(entries[kind]));
    }
  }
  // Firestore refuses a document over 1 MiB. The answer is still given and what was stored stays as it was.
  for(const kind of kinds){
    await read(kind);const {payload}=await slot(input,kind),pad=Buffer.alloc(1_048_576-payload.length);
    await cache.set({pad});
    assert.deepEqual(await read(kind),answers[kind]);
    const row=(await cache.get()).data();assert.deepEqual(Object.keys(row),['pad']);assert.ok(row.pad.equals(pad));
    await cache.delete();await read(kind);assert.equal(await reused(kind),true);
  }
  await Promise.all(kinds.map(kind=>read(kind)));
  // An answer that JSON would change is given but never stored.
  for(const extra of [{x:undefined},{x:-0},{x:NaN},{x:new Date(0)}]){
    const answer={...answers.living,...extra},build=async fence=>{await readMyLivingHistory({...stored(input),env:noRelease,profile:fence});return answer;};
    await cache.delete();
    assert.equal(await finishedProfile(stored(input),'living',build),answer);
    assert.equal((await cache.get()).exists,false);
  }
  await Promise.all(kinds.map(kind=>read(kind)));

  // Losing the stored copy, on either side, never loses the answer.
  const failing=(method,code)=>new Proxy(db,{get(target,key){
    if(method==='set'&&key==='collection')return name=>name!=='finishedProfiles'?target.collection(name):{doc:id=>new Proxy(target.collection(name).doc(id),
      {get:(ref,field)=>field==='set'?async()=>{throw Object.assign(new Error('refused p1'),{code});}:typeof ref[field]==='function'?ref[field].bind(ref):ref[field]})};
    if(method==='read'&&key==='runTransaction')return (run,options)=>options?.readOnly?Promise.reject(Object.assign(new Error('refused p1'),{code})):target.runTransaction(run,options);
    return typeof target[key]==='function'?target[key].bind(target):target[key];}});
  const output=[],write=process.stderr.write,log=process.stdout.write;
  process.stderr.write=process.stdout.write=text=>{output.push(String(text));return true;};
  try{
    for(const kind of kinds){
      await cache.delete();
      assert.deepEqual(await read(kind,{db:failing('set','unavailable')}),answers[kind]);
      assert.equal((await cache.get()).exists,false);
      assert.deepEqual(await read(kind,{db:failing('read','unavailable')}),answers[kind]);
    }
  }finally{process.stderr.write=write;process.stdout.write=log;}
  assert.equal(output.filter(line=>/Stored profile write failed/.test(line)).length,3);
  assert.ok(!/p1|refused|matches/.test(output.join('')),'the log names no player and quotes no error');

  // What players would see after each real change: always the fresh answer, then stored again.
  const outcome=run=>run.catch(error=>({refused:error.code}));
  const parity=(label,check=()=>{})=>Promise.all(kinds.map(async kind=>{
    const [expected,actual]=await Promise.all([outcome(fresh(kind)),outcome(read(kind))]);
    assert.deepEqual(actual,expected,label+' '+kind);
    if(!expected.refused)assert.deepEqual(await readers[kind](serving(input)),expected,label+' '+kind);
    check(kind,expected);
  }));
  const mutate=async(label,path,change,check)=>{
    const ref=db.doc(path),before=(await ref.get()).data();
    await ref.update(change);await parity(label,check);await ref.set(before);
  };
  // A testimony command writes the declaration and its revision together. A bare edit is refused, not shown.
  const testify=async(label,key,path,change,check)=>{
    const ref=db.doc(path),before=(await ref.get()).data();
    const write=(prior,next)=>db.runTransaction(async tx=>declare(tx,db,key,null,prior,'TEST').set(ref,next));
    await mutate(label+' without its revision',path,change,(kind,value)=>assert.equal(value.refused,kind==='social'?'failed-precondition':undefined));
    await write(before,{...before,...change});await parity(label,check);await write({...before,...change},before);
  };
  await parity('unchanged',(kind,value)=>assert.deepEqual(value,answers[kind]));
  const source=(await db.collection('matches/m00003/games/g/replaySources').get()).docs[0].ref.path;
  const sources=value=>value.coverage.currentSources;
  await mutate('withdrawn recording',source,{state:'WITHDRAWN'},(kind,value)=>{if(kind!=='living')assert.equal(sources(value),sources(answers[kind])-1);});
  const binding=(await db.collection('gameEvidence').where('matchId','==','m00003').get()).docs[0].ref;
  await mutate('evidence binding no longer matches',binding.path+'/revisions/R1',{payloadDigest:'0'.repeat(64)},
    (kind,value)=>{if(kind!=='living')assert.equal(sources(value),sources(answers[kind])-1);});
  await mutate('corrected result','matches/m00003/games/g',{'canonicalResult.revision':2},(kind,value)=>{
    if(kind==='history')assert.equal(value.sources.find(row=>row.gameId==='g'&&row.battleId==='m00003').outcome.resultRevision,2);});
  await testify('Warmup consent withdrawn','roundTable','events/e1/warmupChallenges/choice',{status:'WITHDRAWN'},
    (kind,value)=>{if(kind==='social')assert.notDeepEqual(value.rows,answers.social.rows);});
  await testify('Reckoning no longer revealed','reckoning',(await db.collection('battleReckonings').get()).docs[0].ref.path,{revealedAt:null},
    (kind,value)=>{if(kind==='social')assert.notDeepEqual(value.rows,answers.social.rows);});
  await mutate('Event cancelled','events/e2',{status:'CANCELLED'});
  await db.doc('matches/m00003/games/g2').set({gameNumber:2,players:[{playerId:'p1'}]});await parity('Game added');
  await db.doc('matches/m00003/games/g2').delete();await parity('Game removed');
  const battle=db.doc('matches/m00003'),kept=(await battle.get()).data();
  await battle.delete();await parity('Battle removed');await battle.set(kept);
  await db.doc('matches/m00009').set({...kept,status:'READY',canonicalResult:null});await parity('Battle added');await db.doc('matches/m00009').delete();

  // Access and approvals: the stored copy never outlives them.
  const denied=async(path,change,codes,only=kinds)=>{
    for(const kind of only)await read(kind);
    const ref=db.doc(path),before=(await ref.get()).data();
    await (change?ref.update(change):ref.delete());
    for(const kind of only)await assert.rejects(read(kind),error=>codes.includes(error.code),kind+' '+path);
    await ref.set(before);
  };
  await denied('players/p1',{membershipStatus:'SUSPENDED'},['permission-denied']);
  await denied('authLinks/uid-p1',{playerId:'p2'},['permission-denied']);
  await denied('authLinks/uid-p1',null,['permission-denied']);
  await denied('privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1',{status:'REVOKED'},['failed-precondition'],['living']);
  await denied(EU_TEST_R_V1.runtimePath,{status:'REVOKED'},['failed-precondition'],['social']);
  await denied(EU_TEST_D2.policyPath,null,['failed-precondition'],['history','living']);

  // A correction during the rebuild aborts it. Neither an answer nor a copy escapes.
  for(const kind of kinds){
    await cache.delete();let once=false;
    const racing={file:(...args)=>{const file=bucket.file(...args);return {download:async()=>{const bytes=await file.download();
      if(!once){once=true;await db.doc('matches/m00000/games/g').update({'canonicalResult.revision':3});}return bytes;}};}};
    await assert.rejects(read(kind,{bucket:racing}),error=>error.code==='aborted');
    assert.equal(once,true);assert.equal((await cache.get()).exists,false);
    await db.doc('matches/m00000/games/g').update({'canonicalResult.revision':1});
  }
  // A worker outage is honest Pending for this read and is never remembered. Recordings already derived do not need it.
  const offline={derive:async()=>{throw new Error('offline');}};
  assert.deepEqual(await fresh('social',offline),await fresh('social'));
  await Promise.all((await db.collectionGroup('social').get()).docs.map(doc=>doc.ref.delete()));
  const outage=await read('social',offline);
  assert.equal(outage.coverage.complete,false);assert.equal((await cache.get()).exists,false);
  assert.deepEqual(await read('social'),await fresh('social'));

  // Owner-scoped discovery reads only this player's Battles, so another pair's new Battle changes nothing.
  const scoped=context({AOF_PARTICIPANT_HISTORY_DISCOVERY:'complete-scan'});
  for(const kind of kinds){
    const expected=await fresh(kind,{env:{...scoped.env,AOF_DEPLOY_GIT_SHA:undefined}});
    assert.deepEqual(await readers[kind](scoped),expected);
    await db.doc('matches/zz-elsewhere').set({status:'READY',participants:[{playerId:'x1'},{playerId:'x2'}]});
    assert.deepEqual(await readers[kind]({...serving(input),env:scoped.env}),expected);
    await db.doc('matches/zz-elsewhere').update({participants:[{playerId:'p1'},{playerId:'x2'}]});
    assert.equal(await reused(kind,scoped),false);await db.doc('matches/zz-elsewhere').delete();
  }

  // A chosen earned identity is served at once, and an unearned one is still refused.
  await read('living');
  await assert.rejects(readMyLivingHistory(stored(input),'ARCHERS_1'),error=>error.code==='failed-precondition');
  await readMyLivingHistory(stored(input),'RETAINER');await parity('identity chosen');
  // The wider surfaces keep their own checks outside the copy.
  await assert.rejects(readMyRetainerStanding(stored(input)),error=>error.code==='failed-precondition');
}
