import assert from 'node:assert/strict';
import test from 'node:test';
import type {LeagueRepository,RecordingUploadReceipt} from '../src/domain/league';
import {chooseRecording,readRecordingUpload,receiptActive} from '../src/domain/recordingSubmission';

test('recording picker recalls its own directory, supports standard fallback, and respects cancellation',async()=>{
  const file={name:'actual.aoe2record'} as File;
  const windowWith=(showOpenFilePicker?: (options:any)=>Promise<any>)=>({showOpenFilePicker}) as unknown as Parameters<typeof chooseRecording>[0];
  let fallbacks=0;
  const fallback=()=>{fallbacks++;};
  assert.equal(await chooseRecording(windowWith(async options=>{
    assert.equal(options.id,'aof-aoe2-de-recordings');
    assert.equal(options.multiple,false);
    assert.ok(options.types[0].accept['application/octet-stream'].includes('.aoe2record'));
    return [{getFile:async()=>file}];
  }),fallback),file);
  assert.equal(await chooseRecording(windowWith(async()=>{throw new DOMException('Picker dismissed','AbortError');}),fallback),null);
  assert.equal(fallbacks,0);
  assert.equal(await chooseRecording(windowWith(),fallback),null);
  assert.equal(fallbacks,1);
});

test('Battle and persistent notice share only the current account’s in-flight receipt request',async()=>{
  let current='first';
  const requests:Array<(value:RecordingUploadReceipt|null)=>void>=[];
  const repository={
    currentAuthUid:()=>current,
    recordingUploadStatus:()=>new Promise<RecordingUploadReceipt|null>(resolve=>requests.push(resolve)),
  } as unknown as LeagueRepository;
  const first=readRecordingUpload(repository,'battle');
  assert.equal(first,readRecordingUpload(repository,'battle'));
  current='second';
  const second=readRecordingUpload(repository,'battle');
  assert.notEqual(first,second);
  const receipt:RecordingUploadReceipt={success:true,uploadId:'upload',matchId:'battle',gameId:'G1',state:'RECEIVED',receivedAt:1,canCancel:true,message:null};
  requests[0](receipt);
  requests[1](null);
  assert.ok(receiptActive(await first));
  assert.equal(await second,null);
  const later=readRecordingUpload(repository,'battle');
  assert.notEqual(later,second);
  requests[2]({...receipt,state:'READY'});
  assert.equal(receiptActive(await later),false);
});
