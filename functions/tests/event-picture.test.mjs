import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {adminUploadEventPicture,checkEventPicture,jpegSize} from '../lib/commands/events/uploadEventPicture.js';

/** The frame of a JPEG with an application segment before it, as real files have. */
export const jpeg=(width,height,fill=0)=>{
  const frame=Buffer.from([0xff,0xc0,0,11,8,0,0,0,0,1,1,0x11,0]);frame.writeUInt16BE(height,5);frame.writeUInt16BE(width,7);
  return Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0,0,6,1,2,3,4,0xff,0xc4,0,3,0]),frame,Buffer.alloc(fill,1),Buffer.from([0xff,0xd9])]);
};
const text=bytes=>bytes.toString('base64');

test('only a complete JPEG of the exact size becomes an Event picture',()=>{
  assert.deepEqual(jpegSize(jpeg(1920,1080)),{width:1920,height:1080});
  assert.ok(checkEventPicture('tile',text(jpeg(1024,1024))));assert.ok(checkEventPicture('banner',text(jpeg(1920,1080))));
  // What the editor makes of 1344 x 768 and 1408 x 768.
  assert.ok(checkEventPicture('banner',text(jpeg(1344,756))));assert.ok(checkEventPicture('banner',text(jpeg(1365,768))));
  const wrong=[['tile',jpeg(1023,1023)],['tile',jpeg(2048,2048)],['tile',jpeg(1024,1000)],['banner',jpeg(1024,1024)],['banner',jpeg(1920,1200)],
    ['tile',jpeg(1024,1024).subarray(0,-2)],['tile',Buffer.from('<svg onload=alert(1)>')],['tile',jpeg(1024,1024,3*1024*1024)]];
  for(const [kind,bytes] of wrong)assert.throws(()=>checkEventPicture(kind,text(bytes)),{code:'invalid-argument'});
  for(const data of [undefined,'','data:image/jpeg;base64,'+text(jpeg(1024,1024)),{}])assert.throws(()=>checkEventPicture('tile',data),{code:'invalid-argument'});
});

test('only an administrator uploads',async()=>{
  memoryFirestore([['authLinks/a',{playerId:'a'}],['players/a',{membershipStatus:'ACTIVE',role:'PLAYER'}]]);
  const data={kind:'tile',data:text(jpeg(1024,1024))};
  await assert.rejects(adminUploadEventPicture.run({auth:{uid:'a'},data}),{code:'permission-denied'});
  await assert.rejects(adminUploadEventPicture.run({data}),{code:'unauthenticated'});
});
