/** Silver March preview data: reproducible, evaluator-derived where it claims to be, honest where it
 *  cannot be, and free of internal progression mechanics. Synthetic fixtures; no hosted proof. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSilverMarchPreviewData,SILVER_MARCH_PREVIEW_VERSION} from './support/silver-march-preview-data.mjs';
import {SILVER_MARCH_DATA_PATH,serialise} from './support/write-silver-march-data.mjs';

const data=buildSilverMarchPreviewData();
const by=key=>data.retainers.find(r=>r.key===key);

test('the committed preview data is exactly what the accepted evaluator regenerates',()=>{
  assert.equal(data.version,SILVER_MARCH_PREVIEW_VERSION);
  assert.equal(readFileSync(SILVER_MARCH_DATA_PATH,'utf8').replace(/\r\n/g,'\n'),serialise(),
    'run: node functions/tests/support/write-silver-march-data.mjs');
});

test('eight fictional Retainers only, none a genuine participant, within the eight-Game reader limit',()=>{
  assert.deepEqual(data.retainers.map(r=>r.name),['Emperor Aldric','Baldwin','Cedric','Duncan','Edmund','Frederic','Geoffrey','Hugh']);
  assert.ok(data.noGenuineParticipantsRelabelled);
  for(const r of data.retainers){
    assert.match(r.playerId,/^silver-[a-z]+$/);
    assert.ok(r.evaluatedGames<=8,'the eight-Game reader limit is not circumvented');
    assert.equal(r.provenance.identity,'PRESENTATION_ONLY');
    assert.equal(r.provenance.relationshipsAndReputation,r.view?'REAL_EVALUATOR_SYNTHETIC_HISTORY':'PRESENTATION_ONLY');
  }
  assert.equal(by('A').career.battles,30,'the mature career is larger than the reader budget');
  assert.equal(by('A').evaluatedGames,8);
  assert.ok(by('A').presentationOnly.length>0,'the mature extension is labelled presentation-only');
});

test('evaluator rows are owner-relative, directional and honest about pending and unavailable evidence',()=>{
  const key=r=>r.view.rows.map(x=>[x.track,x.direction,x.otherPlayerId,x.progression].join(':'));
  assert.deepEqual(key(by('E')),['BOND:OUTGOING:silver-frederic:PRIVATE_PREVIEW','CHIVALRY:::PRIVATE_PREVIEW','RIVALRY:OUTGOING:silver-frederic:PRIVATE_PREVIEW']);
  assert.deepEqual(key(by('F')),['BOND:INCOMING:silver-edmund:PRIVATE_PREVIEW','RIVALRY:INCOMING:silver-edmund:PRIVATE_PREVIEW'],
    'the beneficiary sees what is directed at them and never the helper\'s Chivalry');
  assert.ok(!by('F').view.rows.some(r=>r.direction==='OUTGOING'),'no fabricated reverse progression');
  assert.ok(by('C').view.rows.every(r=>r.progression==='PENDING'&&r.stage===null),'an unknown source scope is Pending, not zero');
  assert.ok(by('G').view.rows.every(r=>r.progression==='UNAVAILABLE'&&r.stage===null&&r.reasonCodes[0]==='WORKER_TRANSPORT_UNAVAILABLE'));
  assert.equal(by('H').view,null,'a new Retainer has no evaluated history');
});

test('no internal progression mechanics reach the preview payload',()=>{
  const text=JSON.stringify(data).toLowerCase();
  for(const secret of ['upbank','careerunits','downbank','reciprocity','threshold','peak','claimid','contributionkey','sourcehash','receipt','witness','eligib'])
    assert.ok(!text.includes(secret),secret+' must not appear');
  for(const r of data.retainers.filter(x=>x.view))for(const row of r.view.rows)
    assert.deepEqual(Object.keys(row).sort(),['direction','otherPlayerId','progression','reasonCodes','stage','track']);
});
