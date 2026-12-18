const assert=require('node:assert/strict');
const web=require('node:module').createRequire(require.resolve('../../web/package.json'));
const f=web('firebase/firestore');
const {initializeApp}=web('firebase/app');
const projectId='demo-aof-council';
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
assert.equal(process.env.GCLOUD_PROJECT,projectId);
(async()=>{
 const {db}=await import('../lib/config/firebase.js');
 await db.doc('privateCouncil/test').set({author:'owner',recipient:'other'});
 for(const uid of ['owner','other','unrelated','admin','anonymous']){
 const live=uid!=='anonymous';
 if(live){
 await db.doc('players/'+uid).set({role:uid==='admin'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE'});
 await db.doc('authLinks/'+uid).set({playerId:uid});
 }
 const store=f.getFirestore(initializeApp({projectId},uid));
 f.connectFirestoreEmulator(store,'127.0.0.1',Number(process.env.FIRESTORE_EMULATOR_HOST.split(':')[1]),live?{mockUserToken:{sub:uid}}:{});
 if(live)assert.ok((await f.getDocFromServer(f.doc(store,'players/'+uid))).exists());
 // Application administrators have no direct client read of another player's documents.
 if(uid==='admin')await assert.rejects(f.getDocFromServer(f.doc(store,'players/owner')),{code:'permission-denied'});
 const ref=f.doc(store,'privateCouncil/test');
 for(const req of [()=>f.getDocFromServer(ref),()=>f.getDocsFromServer(f.collection(store,'privateCouncil')),()=>f.setDoc(ref,{author:uid}),()=>f.deleteDoc(ref)])await assert.rejects(req(),{code:'permission-denied'});
 await f.terminate(store);console.log(uid,'4 denied');
 }
 assert.equal((await db.doc('privateCouncil/test').get()).data().author,'owner');
 await db.terminate();
})().catch(e=>{console.error(e);process.exit(1)})
