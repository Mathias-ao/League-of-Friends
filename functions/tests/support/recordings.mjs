import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function recordingPath(...parts) {
  const root = process.env.AOF_RECORDINGS_DIR || fileURLToPath(new URL('../../../.aof-recordings/', import.meta.url));
  const file = resolve(root, ...parts);
  if (!existsSync(file)) throw new Error('Missing private recording fixture ' + file + '. Set AOF_RECORDINGS_DIR to the aof-recordings checkout.');
  return file;
}

export const recordingFixture = name => recordingPath('fixtures', name);
export const regressionCorpus = () => recordingPath('regression-185872');

// Private current-188329 indices 6 and 12, including independent reports.
// Resolve by digest so neither filenames nor player names enter the repository.
const duelPins={
  6:['e7e05bb7a3ad984a616af4e79abb7774b9a201975cf4f437ce0634ebed65b7ee',
     'e605a9a3332961fa675dc3db18e9e95115f5386d0de804e33dccd3da250eff41'],
  12:['b84baae2e9c725d066d4300fa69a41bc10a55cad0e3bcdd6b383d43e90888066',
      'ee7139d0ee94f26c97e24ad1ece3ee97f4b32a22d455edd4e89ee030cf736747'],
};
export function currentDuel(index){
  const {files}=JSON.parse(readFileSync(recordingPath('MANIFEST.json')));
  const [bytes,report]=duelPins[index].map((sha,i)=>{
    const entry=files.find(f=>f.sha256===sha);
    assert.ok(entry?.path.startsWith(i?'current-188329/townbell/':'current-188329/'));
    const bytes=readFileSync(recordingPath(entry.path));
    assert.equal(bytes.length,entry.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
    return bytes;
  });
  const {meta}=JSON.parse(report);
  assert.equal(meta.game_build,188329);
  assert.equal(Number(meta.save_version),68.9);
  assert.equal(meta.players.length,2);
  return {bytes,meta,name:'duel-'+index};
}

// current_fixture.py prepares private input files outside the checkout.
// The TownBell slot table supplies independent winners for reviewed Games.
export function currentGame(index){
  const dir=process.env.RUNNER_TEMP;
  assert.ok(dir,'Private fixture directory required');
  const path=resolve(dir,'current',String(index));
  const bytes=readFileSync(path+'.aoe2record');
  const {sha256,meta,townbell}=JSON.parse(readFileSync(path+'.json'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256);
  if(index===14){
    assert.equal(townbell,false);
    assert.equal(meta.players.length,8);
    assert.ok(meta.players.every(p=>p.winner===undefined));
  }else{
    assert.equal(townbell,true);
    assert.equal(meta.game_build,188329);
    assert.equal(meta.save_version,68.9);
    assert.equal(meta.players.length,index===1?6:2);
    assert.equal(meta.players.filter(p=>p.winner).length,meta.players.length/2);
  }
  return {bytes,meta,townbell,name:String(index)};
}
