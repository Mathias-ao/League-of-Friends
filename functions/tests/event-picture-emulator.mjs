// An uploaded Event picture opens through its own link, and through nothing else. Firestore and Storage emulators.
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {adminUploadEventPicture} from '../lib/commands/events/uploadEventPicture.js';
import {isEventArtwork} from '../lib/domain/eventTile.js';

const host=process.env.FIREBASE_STORAGE_EMULATOR_HOST??'';
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);assert.match(host,/^127\.0\.0\.1:[0-9]+$/);
await db.doc('authLinks/picture-admin').set({playerId:'picture-admin'});
await db.doc('players/picture-admin').set({membershipStatus:'ACTIVE',role:'ADMIN',steamName:'Admin'});
const frame=Buffer.from([0xff,0xc0,0,11,8,0,0,0,0,1,1,0x11,0]);frame.writeUInt16BE(1024,5);frame.writeUInt16BE(1024,7);
const bytes=Buffer.concat([Buffer.from([0xff,0xd8]),frame,Buffer.from([0xff,0xd9])]);
const upload=()=>adminUploadEventPicture.run({auth:{uid:'picture-admin',token:{}},data:{kind:'tile',data:bytes.toString('base64')}});
const [first,again]=[await upload(),await upload()];
assert.ok(isEventArtwork(first.url));assert.equal(again.url,first.url,'the same picture keeps its link');
const local=first.url.replace('https://firebasestorage.googleapis.com','http://'+host),open=await fetch(local);
assert.equal(open.status,200);assert.equal(open.headers.get('content-type'),'image/jpeg');assert.deepEqual(Buffer.from(await open.arrayBuffer()),bytes);
assert.equal((await fetch(local.replace(/&token=.*/,''))).status,403,'closed without the link');
assert.equal((await fetch(local.replace(/token=.*/,'token=01234567-89ab-cdef-0123-456789abcdef'))).status,403);
assert.equal((await db.collection('adminAudit').where('action','==','EVENT_PICTURE_UPLOADED').get()).size,1);
console.log('Event pictures passed.');
