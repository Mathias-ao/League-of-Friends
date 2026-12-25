import test from 'node:test';
import assert from 'node:assert/strict';
process.env.GCLOUD_PROJECT='showcase-test';
const {selectShowcasedRecords,setMyShowcasedRecords}=await import('../lib/queries/showcasedRecordsService.js');

function store(){
  const held=(...ids)=>({holders:ids.map(playerId=>({playerId}))});
  const records=new Map([['leagueRecords/A',held('me')],['leagueRecords/B',held('me','other')],['leagueRecords/C',held('me')],
    ['leagueRecords/D',held('me')],['leagueRecords/THEIRS',held('other')]]),writes=[];
  const db={collection:name=>({doc:id=>({path:name+'/'+id})}),
    runTransaction:async work=>{
      const staged=[];
      await work({get:async ref=>({data:()=>records.get(ref.path)}),update:(ref,value)=>staged.push([ref.path,value])});
      writes.push(...staged);
    }};
  return {db,writes};
}
const ON={AOF_SHOWCASED_RECORDS_V1:'enabled'};
const choose=(db,request,env=ON)=>selectShowcasedRecords({db,actor:{playerId:'me'},env,request});

test('the owner selects up to three held records and may remove them all',async()=>{
  const {db,writes}=store();
  assert.deepEqual((await choose(db,{codes:['B','A','C']})).codes,['B','A','C']);
  await choose(db,{codes:[]});
  assert.deepEqual(writes,[['players/me',{showcasedRecordCodes:['B','A','C']}],['players/me',{showcasedRecordCodes:[]}]]);
});

test('a fourth, repeated, malformed or unheld record changes nothing',async()=>{
  const {db,writes}=store();
  for(const request of [null,{},{codes:'A'},{codes:['A','B','C','D']},{codes:['A','A']},{codes:['../players']},{codes:['A'],playerId:'other'}])
    await assert.rejects(choose(db,request),e=>e.code==='invalid-argument');
  for(const codes of [['THEIRS'],['A','MISSING']])
    await assert.rejects(choose(db,{codes}),e=>e.code==='failed-precondition');
  assert.deepEqual(writes,[]);
});

test('the callable requires authentication',async()=>{
  await assert.rejects(setMyShowcasedRecords.run({data:{codes:[]},rawRequest:{}}),e=>e.code==='unauthenticated');
});

test('awards shown to other Retainers are the three chosen',async()=>{
  const {showcasedAwards}=await import('../lib/queries/getPlayerProfile.js');
  const awards=['1','2','3','4'].map(awardId=>({awardId,name:'n'+awardId}));
  const shown=showcasedAwards(awards,['2','3','4','1']);
  assert.deepEqual(shown,[{awardId:'2',name:'n2'},{awardId:'3',name:'n3'},{awardId:'4',name:'n4'}]);
  // An award that is its owner's alone stays so, even when chosen.
  const high={awardId:'H',name:'High',tab:'High Distinctions'};
  assert.deepEqual(showcasedAwards([...awards,high],['2']).map(row=>row.awardId),['H','2'],'a High Distinction is public without a choice');
  assert.deepEqual(showcasedAwards([{...high,ownerOnly:true}],['H']),[]);
  assert.deepEqual(showcasedAwards([{awardId:'2',name:'n2',ownerOnly:true},...awards.slice(2)],['2','3']).map(row=>row.awardId),['3']);
});

test('selection is off unless the server flag is exactly enabled, and then nothing is read or written',async()=>{
  const {db,writes}=store();
  db.runTransaction=()=>assert.fail('a disabled selection must not touch storage');
  for(const env of [{},{AOF_SHOWCASED_RECORDS_V1:'true'},{AOF_SHOWCASED_RECORDS_V1:'1'}])
    await assert.rejects(choose(db,{codes:['A']},env),e=>e.code==='failed-precondition');
  assert.deepEqual(writes,[]);
});
