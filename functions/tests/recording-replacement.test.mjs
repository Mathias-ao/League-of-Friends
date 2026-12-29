import test from 'node:test';
import assert from 'node:assert/strict';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {memoryBucket,recording,uploadEnvironment} from './support/synthetic-recording.mjs';
import {digest} from '../lib/engines/nativeRecordingIntegration.js';
import {uploadReplay,processRecordingUpload,getRecordingUpload} from '../lib/commands/statistics/uploadReplay.js';
import {adminBindReplayParticipants} from '../lib/commands/admin/bindReplayParticipants.js';
import {adminGetRecordingNames} from '../lib/queries/adminGetRecordingNames.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';
import {resolveResultsOnRecordingSource} from '../lib/triggers/recordingResults.js';

// The whole way of an upload with a synthetic worker answer for each invented recording: receipt, reading, names, review.
const game='matches/m/games/g';
/** Firestore promises no key order in a stored map, so every document here comes back with another one than written. */
const reordered=value=>Array.isArray(value)?value.map(reordered):value&&Object.getPrototypeOf(value)===Object.prototype
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,reordered(value[key])])):value;
function league(t){
  const players=[{playerId:'ada',team:1},{playerId:'ben',team:2}],person=(id,change={})=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:'PLAYER',leagueAlias:'League '+id,steamIdentityVersion:'v1',...change}]];
  const rows=memoryFirestore([...person('ada',{steamPersonaName:'Steam Ada'}),...person('ben',{steamPersonaName:'Steam Ben'}),...person('emperor',{role:'ADMIN'}),
    ['matches/m',{status:'READY',opponentKind:'HUMAN',format:'ONE_V_ONE',participants:players,participantIds:['ada','ben']}],[game,{gameNumber:1,status:'READY',players}],
    // The next Battle of the same two.
    ['matches/next',{status:'READY',opponentKind:'HUMAN',format:'ONE_V_ONE',participants:players,participantIds:['ada','ben']}],['matches/next/games/g',{gameNumber:1,status:'READY',players}],
    // An earlier Battle in which Ben was seen under a name the Emperor confirmed by hand.
    ['matches/old',{status:'COMPLETED',format:'ONE_V_ONE',participants:players,participantIds:['ada','ben']}],
    ['matches/old/games/g',{gameNumber:1,players,replayParticipantBindings:[{sourceNameNormalized:'raw yara',playerId:'ben'}]}],
    ['matches/old/games/g/replaySources/x',{playerMapping:[{replaySlot:1,playerId:'ben',sourceName:'Raw Yara'},{replaySlot:2,playerId:'ada',sourceName:'Steam Ada'}]}]]);
  const store=rows.set;rows.set=(path,data)=>store(path,reordered(data));
  Object.defineProperty(db,'getAll',{configurable:true,value:(...refs)=>Promise.all(refs.map(ref=>ref.get()))});
  const known=new Map(),bucket=memoryBucket();let calls=0;
  t.mock.method(getStorage(),'bucket',()=>bucket);
  t.mock.method(globalThis,'fetch',async(url,{body})=>{calls++;assert.equal(url,'http://127.0.0.1:18765/process-native-v1');
    return new Response(JSON.stringify(known.get(digest(Buffer.from(JSON.parse(body).replayBase64,'base64')))));});
  const env=uploadEnvironment('m/g,next/g');
  const before=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));Object.assign(process.env,env);
  t.after(()=>{for(const [key,value] of Object.entries(before))if(value===undefined)delete process.env[key];else process.env[key]=value;});
  const receipt=(battle='m')=>{const {uploadId}=rows.get('matches/'+battle+'/recordingUpload/current');return {ref:db.collection('matches').doc(battle).collection('games').doc('g').collection('recordingIngress').doc(uploadId),row:rows.get('matches/'+battle+'/games/g/recordingIngress/'+uploadId)};};
  /** What the trigger does with a receipt that waits. */
  const work=async battle=>{const {ref,row}=receipt(battle);if(row.state!=='RECEIVED')return;await processRecordingUpload.run({data:{before:{data:()=>undefined},after:{ref,data:()=>row}}}).catch(error=>{if(receipt(battle).row.state!=='FAILED')throw error;});};
  return {rows,receipt,work,calls:()=>calls,active:()=>rows.get(game).activeReplayStatisticsId,source:hash=>rows.get(game+'/replaySources/'+hash),
    send:async(file,uid='ada',battle='m')=>{known.set(file.sourceHash,file.answer);
      const answer=await uploadReplay.run({auth:{uid},data:{matchId:battle,gameId:'g',fileName:file.label+'.aoe2record',replayBase64:file.original.toString('base64'),processingMode:'AUTO',deferProcessing:true}});await work(battle);return answer;},
    confirm:async(names,change={})=>adminBindReplayParticipants.run({auth:{uid:'emperor'},data:{matchId:'m',gameId:'g',reason:'Compared with the lobby.',bindings:Object.entries(names).map(([playerId,sourceName])=>({playerId,sourceName})),...change}}),
    names:(uid='emperor')=>adminGetRecordingNames.run({auth:{uid},data:{matchId:'m',gameId:'g'}}),
    detail:async uid=>(await getMatchDetail.run({auth:{uid},data:{matchId:'m'}})).games[0]};
}
const played=()=>recording('one',['Steam Ada','Steam Ben']),foreign=()=>recording('two',['Raw Xeno','Raw Yára']);
const states=detail=>[detail.recording.state,detail.recording.failedReplacement?.code??null];

test('names that recognise nobody reach the Emperor alone, and confirming them reads the kept original again',async t=>{
  const f=league(t),file=foreign();await f.send(file);
  assert.deepEqual([f.receipt().row.state,f.receipt().row.failureCode],['FAILED','NAMES_UNRESOLVED']);assert.equal(f.active(),undefined);
  const review=await f.names();
  assert.deepEqual([review.revision,review.review,review.editable],[0,null,true]);
  assert.deepEqual(review.recording.names,[{replaySlot:1,recordingName:'Raw Xeno',playerId:null},{replaySlot:2,recordingName:'Raw Yára',playerId:null}]);
  assert.deepEqual(review.starters.map(row=>[row.name,row.confirmedName]),[['League ada',null],['League ben',null]]);
  assert.deepEqual(review.starters[1].seen.map(row=>[row.name,row.matchId,row.confirmedByHand]),[['Raw Yara','old',true]],'a hint only: it did not recognise Ben here');
  await assert.rejects(f.names('ada'),{code:'permission-denied'});
  const member=JSON.stringify([await f.detail('ada'),await getRecordingUpload.run({auth:{uid:'ada'},data:{matchId:'m'}})]);
  assert.doesNotMatch(member,/Raw|recordedNames/);

  const saved=await f.confirm({ada:'  Raw Xeno ',ben:'Raw Yára'});
  assert.deepEqual(saved,{success:true,revision:1,readingAgain:true});
  assert.equal(states(await f.detail('ada'))[0],'PROCESSING');
  await assert.rejects(f.confirm({ada:'Raw Xeno',ben:'Raw Yára'}),/is being read/,'never under a running analysis');
  await f.work();
  assert.equal(f.active(),file.sourceHash);assert.equal(f.receipt().row.state,'READY');
  assert.deepEqual(f.source(file.sourceHash).playerMapping,[{replaySlot:1,sourceName:'Raw Xeno',playerId:'ada'},{replaySlot:2,sourceName:'Raw Yára',playerId:'ben'}]);
  const after=await f.names();
  assert.deepEqual(after.starters.map(row=>row.confirmedName),['Raw Xeno','Raw Yára'],'spelled as confirmed');
  assert.deepEqual([after.review.reviewedBy.name,after.review.reason],['League emperor','Compared with the lobby.']);assert.ok(after.review.reviewedAt);
});

test('a replacement keeps the earlier recording and its review until the new one is read',async t=>{
  const f=league(t),first=played(),second=foreign();
  await f.send(first);assert.equal(f.active(),first.sourceHash);
  const review=f.source(first.sourceHash).outcomeQualification;assert.equal(review.state,'PENDING_ADMIN_REVIEW');
  await f.send(second);
  assert.equal(f.active(),first.sourceHash);assert.deepEqual(f.source(first.sourceHash).outcomeQualification,review);
  assert.equal(f.source(second.sourceHash),undefined);assert.equal((await f.detail('ada')).recording.failedReplacement.code,'NAMES_UNRESOLVED');
  const shown=async()=>{const {recording}=await f.names();return [recording.fileName,...recording.names.map(row=>row.recordingName)];};
  assert.deepEqual(await shown(),['two.aoe2record','Raw Xeno','Raw Yára'],'the names to confirm are those of the new upload');
  // The names of the new recording can be confirmed while the earlier one still counts.
  assert.equal((await f.confirm({ada:'Raw Yára',ben:'Raw Xeno'})).readingAgain,true);assert.equal(f.active(),first.sourceHash);
  assert.deepEqual(await shown(),[null,'Steam Ada','Steam Ben'],'never the new file above the names of the earlier one');
  await f.work();
  assert.deepEqual(await shown(),['two.aoe2record','Raw Xeno','Raw Yára']);
  assert.equal(f.active(),second.sourceHash);assert.equal(f.rows.get(game).replayStatisticsRevision,2);
  assert.deepEqual(f.source(first.sourceHash).outcomeQualification,review,'the earlier recording stays with its review');
  assert.equal(Object.hasOwn((await f.detail('ada')).recording,'failedReplacement'),false);
  assert.equal([...f.rows.keys()].some(key=>/^(processingJobs|leaguePointLedger|goldLedger)\//.test(key)),false,'no result, no points');

  // Going back to the first file evaluates it again instead of failing.
  await f.send(first);
  assert.equal(f.active(),first.sourceHash);assert.equal(f.rows.get(game).replayStatisticsRevision,3);assert.equal(f.receipt().row.state,'READY');
});

test('the same recording is evaluated again only when its names were assigned to others',async t=>{
  const f=league(t),file=foreign();await f.send(file);await f.confirm({ada:'Raw Xeno',ben:'Raw Yára'});await f.work();
  const calls=f.calls(),earlier=structuredClone(f.source(file.sourceHash)),mapped=()=>f.source(file.sourceHash).playerMapping.map(row=>row.playerId);
  // Nothing relevant changed: the same file, the same names.
  await f.send(file);assert.equal((await f.confirm({ada:'raw xeno',ben:'Raw Yára'})).readingAgain,false);
  assert.equal(f.calls(),calls);assert.equal(f.rows.get(game).replayStatisticsRevision,1);
  await assert.rejects(f.confirm({ada:'Raw Yára',ben:'Raw Xeno'},{expectedRevision:1}),{code:'aborted'});
  const swapped=await f.confirm({ada:'Raw Yára',ben:'Raw Xeno'},{expectedRevision:2});
  assert.deepEqual([swapped.revision,swapped.readingAgain],[3,true]);assert.deepEqual(mapped(),['ada','ben'],'the earlier reading counts until then');
  await f.work();
  assert.deepEqual(mapped(),['ben','ada']);assert.equal(f.rows.get(game).replayStatisticsRevision,2);assert.equal(f.calls(),calls+1);
  const journal=f.rows.get(game+'/nativeReplayPublications/'+earlier.nativeValidationCandidateId);
  assert.equal(journal.state,'SUPERSEDED');assert.deepEqual(journal.earlierMapping,earlier.playerMapping);assert.deepEqual(journal.earlierReview,earlier.outcomeQualification);
  const audits=[...f.rows.values()].filter(row=>/^REPLAY_IDENTITIES/.test(row.action??''));
  assert.deepEqual(audits.map(row=>row.action),['REPLAY_IDENTITIES_BOUND','REPLAY_IDENTITIES_REPLACED','REPLAY_IDENTITIES_REPLACED']);
  assert.deepEqual(audits[2].before.map(row=>row.sourceName),['raw xeno','Raw Yára']);
  // The server stopped after publishing and before the review: the trigger makes up for it, as after a first upload.
  const path=game+'/replaySources/'+file.sourceHash,{outcomeQualification,...unreviewed}=f.source(file.sourceHash);
  assert.equal(outcomeQualification.state,'PENDING_ADMIN_REVIEW');f.rows.set(path,unreviewed);
  const written=(before,after)=>resolveResultsOnRecordingSource.run({params:{matchId:'m',gameId:'g'},data:{before:{data:()=>before},after:{data:()=>after}}});
  await written(unreviewed,unreviewed);assert.equal(f.source(file.sourceHash).outcomeQualification,undefined);
  await written(earlier,unreviewed);assert.equal(f.source(file.sourceHash).outcomeQualification?.state,'PENDING_ADMIN_REVIEW');
  // After an accepted result neither names nor recording change this way.
  f.rows.set(game,{...f.rows.get(game),canonicalResult:{revision:1}});
  await assert.rejects(f.confirm({ada:'Raw Xeno',ben:'Raw Yára'}),{code:'failed-precondition'});
  await assert.rejects(f.send(played()),{code:'failed-precondition'});assert.equal(f.active(),file.sourceHash);
});

test('a lost answer never makes a second receipt',async t=>{
  const f=league(t),file=played(),first=await f.send(file);
  // The website did not get the answer and sends the same file once more, or asks.
  const again=await f.send(file),asked=await getRecordingUpload.run({auth:{uid:'ada'},data:{matchId:'m'}});
  assert.equal(again.uploadId,first.uploadId);assert.equal(asked.uploadId,first.uploadId);assert.equal(asked.state,'READY');
  assert.equal([...f.rows.keys()].filter(key=>key.startsWith(game+'/recordingIngress/')).length,1);assert.equal(f.calls(),1);
});

test('names assigned to the other player count for this one Game, and recognise nobody in the next',async t=>{
  const f=league(t),file=foreign();await f.send(file);await f.confirm({ada:'Raw Xeno',ben:'Raw Yára'});await f.work();
  await f.confirm({ada:'Raw Yára',ben:'Raw Xeno'});await f.work();
  assert.deepEqual(f.source(file.sourceHash).playerMapping.map(row=>[row.sourceName,row.playerId]),[['Raw Xeno','ben'],['Raw Yára','ada']]);
  // Who is who is told by player everywhere, and the audit keeps both assignments.
  assert.deepEqual((await f.names()).recording.names.map(row=>[row.recordingName,row.playerId]),[['Raw Xeno','ben'],['Raw Yára','ada']]);
  const profiles=['ada','ben'].map(id=>JSON.stringify(f.rows.get('players/'+id)));
  assert.doesNotMatch(profiles.join(),/Raw/,'no name is learned for the player');
  // The very same names in another Battle.
  const next=recording('next',['Raw Xeno','Raw Yára']);await f.send(next,'ada','next');
  assert.deepEqual([f.receipt('next').row.state,f.receipt('next').row.failureCode],['FAILED','NAMES_UNRESOLVED']);
  assert.equal(f.rows.get('matches/next/games/g').activeReplayStatisticsId,undefined);
  const hints=(await adminGetRecordingNames.run({auth:{uid:'emperor'},data:{matchId:'next',gameId:'g'}})).starters;
  assert.deepEqual(hints.map(row=>[row.playerId,row.confirmedName,row.seen.filter(seen=>seen.matchId==='m').map(seen=>[seen.name,seen.confirmedByHand])]),
    [['ada',null,[['Raw Yára',true]]],['ben',null,[['Raw Xeno',true]]]],'the Emperor sees where they were seen, as a hint');
});

test('two starters whose names differ only by capitals are told apart by the exact spelling, and only there',async t=>{
  const f=league(t),twins=recording('twins',['Raw Rider','RAW RIDER']);
  await assert.rejects(f.confirm({ada:'Raw Rider',ben:'RAW RIDER'}),{code:'invalid-argument'},'no recording holds both');
  await f.send(twins);
  assert.equal(f.receipt().row.failureCode,'NAMES_UNRESOLVED');assert.equal((await f.names()).recording.names.length,2,'both are shown');
  await assert.rejects(f.confirm({ada:'Raw Rider',ben:'raw rider'}),{code:'invalid-argument'},'a spelling the recording does not hold');
  await assert.rejects(f.confirm({ada:'Raw Rider',ben:'Raw Rider'}),{code:'invalid-argument'});
  for(const [ada,ben,expected] of [['RAW RIDER','Raw Rider',['ben','ada']],['Raw Rider','RAW RIDER',['ada','ben']]]){
    assert.equal((await f.confirm({ada,ben})).readingAgain,true);await f.work();
    assert.deepEqual(f.source(twins.sourceHash).playerMapping.map(row=>row.playerId),expected);
  }
  assert.equal((await f.confirm({ada:'Raw Rider',ben:'RAW RIDER'})).readingAgain,false,'nothing changed');
  // One spelling in the recording that counts, the other in the newest upload: no recording holds both.
  const g=league(t),first=recording('first',['Steam Ada','Raw Rider']);g.rows.set('players/ben',{...g.rows.get('players/ben'),steamPersonaName:'Raw Rider'});
  await g.send(first);assert.equal(g.active(),first.sourceHash);
  await g.send(recording('second',['RAW RIDER','Raw Xeno']));assert.equal(g.receipt().row.failureCode,'NAMES_UNRESOLVED');
  await assert.rejects(g.confirm({ada:'RAW RIDER',ben:'Raw Rider'}),{code:'invalid-argument'});
  assert.equal(g.rows.get(game).replayParticipantBindings,undefined);
});

test('elsewhere capitals make no difference',async t=>{
  const f=league(t);
  const other=foreign();await f.send(other);await f.confirm({ada:'RAW XENO',ben:'raw yára'});await f.work();
  assert.deepEqual(f.source(other.sourceHash).playerMapping.map(row=>[row.sourceName,row.playerId]),[['Raw Xeno','ada'],['Raw Yára','ben']]);
});

test('after a lost answer the uploader finds out what became of exactly this file, without sending it again',async t=>{
  const f=league(t),mine=played(),theirs=foreign();
  const ask=(file,uid='ada',data={})=>getRecordingUpload.run({auth:{uid},data:{matchId:'m',gameId:'g',sourceHash:file.sourceHash,...data}});
  assert.equal(await ask(mine),null,'it never arrived');
  const {uploadId}=await f.send(mine),found=await ask(mine);
  assert.deepEqual([found.uploadId,found.state,found.fileName,found.gameId],[uploadId,'READY','one.aoe2record','g']);
  assert.equal(await ask(theirs),null,'another file');assert.equal(await ask(mine,'ben'),null,'the upload of somebody else');
  assert.equal((await getRecordingUpload.run({auth:{uid:'ben'},data:{matchId:'m'}})).fileName,undefined);
  // The other player sends another recording: the newest upload is no longer mine, but mine is still found.
  await f.send(theirs,'ben');
  assert.notEqual((await getRecordingUpload.run({auth:{uid:'ada'},data:{matchId:'m'}})).uploadId,uploadId);
  assert.equal((await ask(mine)).uploadId,uploadId);
  assert.deepEqual([(await ask(theirs,'ben')).state,(await ask(theirs,'ben')).message.includes('Emperor')],['FAILED',true],'and why it was refused');
  await assert.rejects(ask(mine,'ada',{sourceHash:'short'}),{code:'invalid-argument'});await assert.rejects(ask(mine,'ada',{gameId:undefined}),{code:'invalid-argument'});
  f.rows.set('authLinks/cleo',{playerId:'cleo'});f.rows.set('players/cleo',{membershipStatus:'ACTIVE',role:'PLAYER'});
  await assert.rejects(ask(mine,'cleo'),{code:'permission-denied'});
  assert.equal(f.calls(),2,'asking reads nothing again');
});
