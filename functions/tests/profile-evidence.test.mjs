import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {fixture} from './support/native-ready-fixture.mjs';
import {readProfileEvidence} from '../lib/services/profileEvidence.js';

test('publication binds the verified profile inputs to one exact revision',async()=>{
  const f=fixture();
  await f.run();
  const source=f.rows.get(f.sourcePath);
  const summary=f.rows.get('matches/m/games/g/profileEvidence/'+source.sourceHash);
  const original=JSON.parse(gunzipSync(f.objects.get(source.statistics.path)));
  const result=readProfileEvidence(summary,source);
  assert.deepEqual(result.participants,original.participants);
  assert.deepEqual(result.matchFacts,original.matchFacts);
  for(const delta of [
    {sourceHash:'1'.repeat(64)},{replayStatisticsRevision:2},
    {statistics:{...source.statistics,generation:'999999999'}},
    {recordedEvents:{...source.recordedEvents,sha256:'2'.repeat(64)}},
    {extraction:{...source.extraction,revision:'other'}},
    {processorRevision:'3'.repeat(64)},{playerMapping:[]},
  ])assert.equal(readProfileEvidence(summary,{...source,...delta}),null);
  assert.equal(readProfileEvidence({...summary,payload:Buffer.from('bad')},source),null);
  assert.equal(readProfileEvidence(undefined,source),null);
});
