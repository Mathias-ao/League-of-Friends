import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {declarations,gameClaimKey,gameClaimPath,gameClaimRef,qualifyReplay,readEvidence,readImmutable,readRetainedArtifact,replayEvidence,replayFingerprint}
  from '../lib/services/evidenceReader.js';
import {Storage} from '@google-cloud/storage';
import {EvidenceIndex} from '../lib/engines/evidenceIdentity.js';

const hash='a'.repeat(64), rev='b'.repeat(64), other='c'.repeat(64);
const row={state:'READY',sourceHash:hash,processorRevision:rev,
  matchFacts:{game:{guid:'one',recordingVersion:{save_version:68.9}},headerFieldCandidates:{'de.build':188329}}};

test('one identity per original and processor, one count across uploads, revisions and viewpoints',()=>{
  const first=replayEvidence(hash,row), copy=replayEvidence(hash,{...row,uploadedAt:42});
  assert.equal(first.fingerprint,hash+':'+rev);
  assert.equal(copy.fingerprint,first.fingerprint);
  assert.equal(first.gameBuild,188329);
  assert.equal(first.saveVersion,68.9);
  assert.notEqual(replayFingerprint(hash,other),first.fingerprint);
  assert.equal(replayFingerprint(hash,null),null);
  assert.equal(replayFingerprint(hash.toUpperCase(),rev),null);
  const index=new EvidenceIndex();
  assert.equal(index.has(hash,'one'),false);
  index.add(hash,'one');
  assert.ok(index.has(copy.source.sourceHash));
  assert.ok(index.has(other,'one'));
  assert.equal(index.has(other,'two'),false);
  assert.equal(new EvidenceIndex().has(hash,'one'),false);
});

test('read through the supplied transaction or checkpoint, never reuse a stale source',async()=>{
  const ref={get:()=>assert.fail('read escaped its transaction')};
  const game={collection:name=>{assert.equal(name,'replaySources');return {doc:id=>{assert.equal(id,hash);return ref;}};}};
  let current=row;
  const get=async r=>{assert.equal(r,ref);return {data:()=>current};};
  const first=await readEvidence(game,hash,{get});
  assert.equal(first.source,row);
  for(current of [undefined,{...row,state:'WITHDRAWN'},{...row,sourceHash:other},{...row,state:'VALIDATED_NOT_READY'}]){
    const pending=await readEvidence(game,hash,get);
    assert.equal(pending.state,'PENDING');
    assert.equal(pending.fingerprint,null);
    assert.equal(pending.source,null);
  }
  current={...row,processorRevision:other};
  assert.equal((await readEvidence(game,hash,{get})).fingerprint,hash+':'+other);
});

test('no native marker can fall through to legacy statistics when publication is unavailable',()=>{
  for(const marker of [{nativePublicationVersion:'unknown'},{recordedEvents:{datasetVersion:'AOF_RECORDED_EVENTS_V1'}},
    {statistics:{projectionDeliveryVersion:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL'}}]){
    assert.equal(qualifyReplay('m','g',{},{},hash,{...row,...marker},false,false).kind,'PENDING');
  }
});

test('testimony cannot choose its evidence kind or widen disclosure',async()=>{
  const payload={visibility:'LEAGUE',kind:'REPLAY',revision:1};
  const ref={get:()=>assert.fail('crossed the caller transaction')};
  const tx={get:async r=>{assert.equal(r,ref);return {data:()=>payload};}};
  const speech=await declarations.council.read(ref,tx);
  assert.deepEqual(speech,{kind:'COUNCIL_SPEECH',visibility:'RESTRICTED',payload});
  assert.equal(declarations.seal.from({data:()=>payload}).visibility,'OWNER');
  assert.equal(declarations.inscription.path('p'),'chronicleInscriptions/p');
  assert.equal(declarations.reckoning.from({data:()=>undefined}).payload,undefined);
  assert.equal(new Set(Object.values(declarations).map(d=>d.from({data:()=>payload}).kind)).size,
    Object.keys(declarations).length);
});

test('immutable reads retain byte budget, generation pin and corruption failure',async()=>{
  const bytes=Buffer.from('test'), sha256=createHash('sha256').update(bytes).digest('hex');
  let reads=0;
  const bucket={file:(path,opts)=>{assert.equal(path,'a');assert.deepEqual(opts,{generation:'42'});
    return {download:async()=>{reads++;return [bytes];}};}};
  const meta={bytes:4,sha256,path:'a',generation:42};
  await assert.rejects(readImmutable(bucket,meta,3),{code:'failed-precondition'});
  assert.equal(reads,0);
  assert.deepEqual(await readImmutable(bucket,meta,4),bytes);
  await assert.rejects(readImmutable(bucket,{...meta,sha256:hash},4),{code:'data-loss'});
});

test('Game claims preserve the full, capped and already encoded journal keys',()=>{
  const guid='a'.repeat(499)+'é';
  const full=Buffer.from(guid).toString('hex');
  assert.equal(gameClaimKey(guid,'full'),full);
  assert.equal(gameClaimKey(guid,'capped'),full.slice(0,1000));
  const db={collection:name=>({doc:key=>name+'/'+key})};
  assert.equal(gameClaimRef(db,full),gameClaimPath(guid));
  assert.equal(gameClaimPath(guid),'recordingGameClaims/'+full);
});

test('consumer reads go through the server reader, including batched evidence references',()=>{
  const root=fileURLToPath(new URL('../src/',import.meta.url));
  const stores=['replaySources','recordingGameClaims','nativeReplayValidations','nativeReplayPublications',
      'evidenceEnrichments','evidenceEnrichmentControl','rawStats','derivedStats','analysisStats',
      ...Object.values(declarations).map(d=>d.store)].join('|');
  for(const file of readdirSync(root,{recursive:true}).filter(f=>/\.[jt]s$/.test(f))){
    if(file===join('services','evidenceReader.ts'))continue;
    const source=readFileSync(join(root,file),'utf8');
    assert.doesNotMatch(source,new RegExp(String.raw`\.collection\(\s*['"\x60](?:${stores})['"\x60]`),file);
    // Trigger declarations contain wildcards. They subscribe to writes and do not read documents.
    const reads=source.replace(/from\s*['"][^'"]+\.js['"]/g,'').replace(/['"\x60][\w/{}-]*\{\w+\}[\w/{}-]*['"\x60]/g,'');
    assert.doesNotMatch(reads,new RegExp(String.raw`(?:['"\x60]|/)(?:${stores})/`),file);
    if(/^(queries|integration)[\\/]/.test(file)&&/recordedEvents|replayStatistics|nativeStatistics/.test(source))assert.doesNotMatch(source,/\.download\(/,file);
  }
});

test('a stored file whose connection breaks off halfway is read again, a refused or changed one is not',async()=>{
  const body=Buffer.alloc(50_000,1),meta={path:'x',generation:'1',bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
  let mode,requests;
  const server=createServer((request,response)=>{
    requests++;
    if(mode==='refused')return response.writeHead(404).end('gone');
    response.writeHead(200,{'content-length':body.length});
    if(mode==='always'||(mode==='once'&&requests===1)){response.write(body.subarray(0,20_000));setTimeout(()=>request.socket.destroy(),20);}
    else response.end(body);
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const bucket=new Storage({projectId:'p',apiEndpoint:'http://127.0.0.1:'+server.address().port}).bucket('b');
  const read=(next,changes)=>{mode=next;requests=0;return readRetainedArtifact(bucket,{...meta,...changes});};
  try{
    assert.deepEqual(await read('once'),body);assert.equal(requests,2);
    await assert.rejects(read('always'),{code:'data-loss'});assert.equal(requests,3);
    await assert.rejects(read('refused'),{code:'data-loss'});assert.equal(requests,1);
    await assert.rejects(read('whole',{sha256:hash}),/integrity/);assert.equal(requests,1);
  }finally{server.closeAllConnections();await new Promise(done=>server.close(done));}
});
