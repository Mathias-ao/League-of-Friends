/** The owner's list of recording processors: only additions, and nothing outside it counts. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {APPROVED_PROCESSORS_PATH as path,approveProcessor,listedProcessors,loadApprovedProcessors} from '../lib/integration/approvedProcessors.js';

const [old,next,other]=['a','b','c'].map(c=>c.repeat(64)),env={AOF_NATIVE_REPLAY_PROCESSOR_REVISION:next};
const decision=n=>'https://github.com/Mathias-ao/League-of-Friends/issues/269#issuecomment-'+n;
function database(){
  const rows=new Map(),get=async ref=>({data:()=>rows.get(ref.path)});
  return {rows,doc:p=>({path:p,get(){return get(this);}}),get,
    runTransaction:run=>run({get,set:(ref,value)=>rows.set(ref.path,value)})};
}

test('without a list only the pinned processor counts, as before',async()=>{
  const {approves}=await loadApprovedProcessors(database(),env);
  assert.deepEqual([old,next,undefined].map(approves),[false,true,false]);
  assert.equal((await loadApprovedProcessors(database(),{})).approves(undefined),false);
});

test('a release adds its processor and keeps every earlier entry exactly',async()=>{
  const db=database();
  assert.equal(await approveProcessor(db,old,decision(1)),'ADDED');
  const [first]=db.rows.get(path).processors;
  // The new worker is live, but the owner has not approved it yet: the pin alone adds nothing.
  let list=await loadApprovedProcessors(db,env);assert.deepEqual([old,next,other].map(list.approves),[true,false,false]);
  assert.equal(await approveProcessor(db,next,decision(2)),'ADDED');
  await assert.rejects(list.revalidate(db),e=>e.code==='aborted');
  list=await loadApprovedProcessors(db,env);assert.deepEqual([old,next,other].map(list.approves),[true,true,false]);
  await list.revalidate(db);
  assert.equal(await approveProcessor(db,next,decision(3)),'ALREADY_LISTED');
  assert.deepEqual(db.rows.get(path).processors,[first,{processorRevision:next,approvalRef:decision(2)}]);
});

test('an entry needs a full revision and the owner’s decision, and a wrong record is never overwritten',async()=>{
  const db=database();
  for(const [processor,ref] of [['abc',decision(1)],[old,''],[old,'https://example.com/#issuecomment-1']])
    await assert.rejects(approveProcessor(db,processor,ref));
  assert.equal(db.rows.size,0);
  await approveProcessor(db,old,decision(1));
  const good=db.rows.get(path),bad={...good,processors:[...good.processors,{processorRevision:next},null,'x']};
  assert.deepEqual([...listedProcessors(bad)],[old],'a mistyped entry does not count and hides nothing');
  for(const change of [{status:'REVOKED'},{project:'another'},{version:'2'},{processors:{}}]){
    db.rows.set(path,{...good,...change});
    await assert.rejects(loadApprovedProcessors(db,env),e=>e.code==='failed-precondition');
    await assert.rejects(approveProcessor(db,next,decision(2)));
    assert.deepEqual(db.rows.get(path),{...good,...change});
  }
});
