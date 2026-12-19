import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptActive,receiptText} from '../src/domain/recordingSubmission';
import type {RecordingUploadReceipt} from '../src/domain/league';

test('version holds show Pending without a processing spinner or retry warning',()=>{
  const receipt={state:'PENDING_VERSION'} as RecordingUploadReceipt;
  assert.equal(receiptActive(receipt),false);
  assert.match(receiptText(receipt),/Pending.*saved.*version isn't supported yet/);
  assert.equal(receiptText({...receipt,state:'FAILED'}),'Recording needs attention');
});
