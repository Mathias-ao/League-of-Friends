import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {saveNativeArtifact,digest} from '../lib/engines/nativeRecordingIntegration.js';
import {isOriginalAt} from '../lib/engines/originalRecording.js';
import {readOriginalRecording,saveOriginalRecording} from '../lib/services/originalRecording.js';

const PATH='native-replay-evidence/m/g/hash/source.aoe2record';
const recording=Buffer.from('a controlled recording '.repeat(5000));
function storage(){
  const objects=new Map(),settings=[];
  const file=(path,options)=>({
    save:async(bytes,options)=>{
      assert.equal(options.preconditionOpts.ifGenerationMatch,0);
      if(objects.has(path))throw Object.assign(new Error('exists'),{code:412});
      settings.push(options.metadata);objects.set(path,Buffer.from(bytes));
    },
    getMetadata:async()=>{if(!objects.has(path))throw Object.assign(new Error('missing'),{code:404});return [{generation:'5'}];},
    download:async()=>{assert.equal(options.generation,'5','reads are pinned');return [objects.get(path)];},
    delete:()=>assert.fail('An original is never deleted'),
  });
  return {file,objects,settings};
}

test('a new original is one plain .gz object that keeps the identity of the recording',async()=>{
  const bucket=storage(),original=await saveOriginalRecording(bucket,PATH,recording);
  const stored=bucket.objects.get(PATH+'.gz');
  assert.deepEqual([...bucket.objects.keys()],[PATH+'.gz']);
  assert.deepEqual(original,{path:PATH+'.gz',sha256:digest(recording),bytes:recording.length,generation:'5',
    compression:'gzip',storedSha256:digest(stored),storedBytes:stored.length});
  assert.ok(stored.length<recording.length/10);assert.deepEqual(gunzipSync(stored),recording);
  assert.equal(bucket.settings[0].contentType,'application/gzip');
  assert.ok(!('contentEncoding' in bucket.settings[0]),'Storage would unpack it by itself');
  assert.deepEqual(await readOriginalRecording(bucket,original),recording);
  assert.deepEqual(await saveOriginalRecording(bucket,PATH,recording),original,'a retry changes nothing');
  assert.ok(isOriginalAt(original,PATH));
});

test('the same recording packed by another compressor is accepted, a different one is not',async()=>{
  const bucket=storage(),other=gzipSync(recording,{level:1});
  bucket.objects.set(PATH+'.gz',other);
  assert.equal((await saveOriginalRecording(bucket,PATH,recording)).storedSha256,digest(other));
  assert.deepEqual(bucket.objects.get(PATH+'.gz'),other);
  for(const wrong of [gzipSync(Buffer.concat([recording,Buffer.from('!')])),gzipSync(recording.subarray(1)),recording,Buffer.from('corrupt')]){
    bucket.objects.set(PATH+'.gz',wrong);
    await assert.rejects(saveOriginalRecording(bucket,PATH,recording),e=>e.code==='data-loss');
    assert.deepEqual(bucket.objects.get(PATH+'.gz'),wrong,'evidence is never overwritten');
  }
});

test('an original stored before compression stays the only copy and is read as it is',async()=>{
  const bucket=storage(),old=await saveNativeArtifact(bucket,PATH,recording,'application/octet-stream');
  assert.deepEqual(await saveOriginalRecording(bucket,PATH,recording),old);
  assert.deepEqual([...bucket.objects.keys()],[PATH]);
  assert.ok(isOriginalAt(old,PATH));assert.deepEqual(await readOriginalRecording(bucket,old),recording);
  bucket.objects.set(PATH,Buffer.from('corrupt'));
  await assert.rejects(readOriginalRecording(bucket,old),e=>e.code==='data-loss');
  await assert.rejects(saveOriginalRecording(bucket,PATH,recording));
});

test('a Storage failure is not taken for a missing original',async()=>{
  const bucket=storage(),fail=path=>({...bucket.file(path),getMetadata:async()=>{throw Object.assign(new Error('down'),{code:503});}});
  await assert.rejects(saveOriginalRecording({file:fail},PATH,recording),/down/);
  assert.equal(bucket.objects.size,0);
});

test('every read checks the stored object, the unpacked recording and the limits',async()=>{
  const bucket=storage(),original=await saveOriginalRecording(bucket,PATH,recording);
  const damaged=e=>e.code==='data-loss',refused=e=>e.code==='failed-precondition';
  for(const [change,expected] of [[{sha256:'0'.repeat(64)},damaged],[{bytes:recording.length-1},damaged],[{bytes:recording.length+1},damaged],
    [{storedSha256:'0'.repeat(64)},damaged],[{storedBytes:original.storedBytes+1},damaged],
    [{bytes:32*1024*1024+1},refused],[{bytes:0},refused],[{storedBytes:33*1024*1024},refused],[{storedSha256:undefined},refused],
    [{compression:'br'},refused],[{path:PATH},refused],[{compression:undefined},damaged]])
    await assert.rejects(readOriginalRecording(bucket,{...original,...change}),expected,JSON.stringify(change));
  // Replaced content whose own hash is recorded still has to be the recording.
  const bomb=gzipSync(Buffer.alloc(64*1024*1024));bucket.objects.set(PATH+'.gz',bomb);
  await assert.rejects(readOriginalRecording(bucket,{...original,storedSha256:digest(bomb),storedBytes:bomb.length}),damaged);
  for(const wrong of [{...original,path:PATH},{...original,path:PATH+'.gz.gz'},{...original,compression:undefined},{...original,compression:'br'},
    {...original,storedBytes:0},{...original,storedSha256:'x'},{path:PATH+'2'},null])assert.equal(isOriginalAt(wrong,PATH),false);
});

test('a recording that cannot be compressed still fits, and one over 32 MiB is refused',async()=>{
  const bucket=storage(),noise=randomBytes(32*1024*1024),original=await saveOriginalRecording(bucket,PATH,noise);
  assert.ok(original.storedBytes>noise.length);assert.ok(noise.equals(await readOriginalRecording(bucket,original)));
  for(const bytes of [Buffer.alloc(0),Buffer.alloc(32*1024*1024+1)])
    await assert.rejects(saveOriginalRecording(bucket,'other',bytes),e=>e.code==='invalid-argument');
});
