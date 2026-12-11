/** Measures the current complete history collector against the Firestore emulator: elapsed time and documents read
 * per scenario. Local engineering measurement only: Storage retrieval, evidence projection and hosted latency are not
 * represented. Usage (emulator project required): node tests/support/history-read-measure.mjs */
import {Firestore,Query,DocumentReference,Transaction} from '@google-cloud/firestore';
import {db} from '../../lib/config/firebase.js';
import {collectMyCurrentBattleHistory} from '../../lib/queries/getMyPersonalityHistory.js';

let docs=0,calls=0;
const count=(proto,name)=>{const original=proto[name];proto[name]=async function(...args){
  const result=await original.apply(this,args);calls++;
  docs+=result?.docs?result.docs.length:result?.exists===false?0:result?.readTime||result?.ref?1:0;return result;};};
count(Query.prototype,'get');count(DocumentReference.prototype,'get');
const txGet=Transaction.prototype.get;
Transaction.prototype.get=async function(arg){const result=await txGet.call(this,arg);calls++;
  docs+=result?.docs?result.docs.length:1;return result;};

const players=[{playerId:'a',team:1,slot:1},{playerId:'b',team:2,slot:2}];
async function seed(own,unrelated){
  const batch=db.bulkWriter();
  batch.set(db.doc('players/a'),{membershipStatus:'ACTIVE'});batch.set(db.doc('players/b'),{membershipStatus:'ACTIVE'});
  batch.set(db.doc('authLinks/ua'),{playerId:'a'});
  batch.set(db.doc('events/e1'),{seasonId:'S1',officialMatchIds:[],warmupMatchIds:[]});batch.set(db.doc('seasons/S1'),{status:'ACTIVE'});
  const make=(id,roster)=>{
    batch.set(db.doc('matches/'+id),{seasonId:'S1',eventId:'e1',format:'ONE_V_ONE',participants:roster,status:'COMPLETED',
      scoringSnapshot:{rules:{act:'WARMUP'}},seriesRule:{maxGames:1,gamesRequiredToWin:1}});
    batch.set(db.doc('matches/'+id+'/games/G1'),{gameNumber:1,status:'READY',players:roster});
  };
  for(let i=0;i<own;i++)make('own'+String(i).padStart(5,'0'),players);
  for(let i=0;i<unrelated;i++)make('oth'+String(i).padStart(5,'0'),[{playerId:'c',team:1,slot:1},{playerId:'d',team:2,slot:2}]);
  await batch.close();
}
const wipe=async()=>{const w=db.bulkWriter();for(const c of ['matches','players','authLinks','events','seasons']){
  const list=await db.collection(c).listDocuments();for(const d of list){for(const sub of await d.listCollections())for(const x of await sub.listDocuments())w.delete(x);w.delete(d);}}
  await w.close();};
const env={AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',GCLOUD_PROJECT:process.env.GCLOUD_PROJECT,
  VITE_USE_EMULATORS:'true',FUNCTIONS_EMULATOR:'true'};
const rows=[];
for(const [own,unrelated] of [[8,0],[32,0],[64,0],[65,0],[32,200],[32,300],[64,1000],[128,0],[512,0]]){
  await wipe();await seed(own,unrelated);docs=0;calls=0;
  const started=performance.now();let outcome='OK',peak=0;
  try{await collectMyCurrentBattleHistory({db,bucket:{file:()=>({download:async()=>[Buffer.alloc(0)]})},actor:{playerId:'a',authUid:'ua'},request:{},env});}
  catch(error){outcome=error.code??error.message;}
  rows.push({ownBattles:own,unrelatedBattles:unrelated,outcome,ms:Math.round(performance.now()-started),firestoreCalls:calls,docsRead:docs,
    heapMB:Math.round(process.memoryUsage().heapUsed/1e6)});
}
console.log(JSON.stringify(rows,null,1));
