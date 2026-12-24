import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {approvedWarRoomBalance,loadWarRoomBalance,prepareWarRoomBalance} from '../lib/engines/warRoomBalance.js';
import {approvedEventTiming} from '../lib/engines/eventTimingApproval.js';
import {prepareEventTimingDefaults} from '../lib/engines/eventTimingDefaults.js';
import {resolveEventTimetable} from '../lib/engines/eventTimetable.js';
import * as duel from '../lib/domain/formalDuel.js';
import {REQUIRED_SETTLED_EVENTS} from '../lib/services/grandOpeningReadiness.js';

const functions=fileURLToPath(new URL('..',import.meta.url));
const read=name=>readFileSync(join(functions,'config',name),'utf8');
const warRoom=()=>JSON.parse(read('war-room.json')),timing=()=>JSON.parse(read('event-timing.json'));
const day=86_400_000;

test('the Duel contract and the opening keep today\'s values',()=>{
  assert.deepEqual([duel.FORMAL_DUEL_FEE,duel.FORMAL_DUEL_MINIMUM_STAGE,duel.MAX_PROPOSED_TIMES,duel.MAX_PENDING_OUTGOING,
    duel.MAX_ACTIVE_PER_RETAINER,REQUIRED_SETTLED_EVENTS],[60,3,5,3,2,2]);
  assert.deepEqual([duel.RESPONSE_WINDOW_MS,duel.COMPLETION_WINDOW_MS,duel.EXTENSION_MS,duel.RESCHEDULED_PLAY_MS,
    duel.LATE_UPLOAD_GRACE_MS],[7*day,30*day,30*day,day,7*day]);
});

test('a new Event keeps today\'s suggested times',()=>{
  const startsAt=Date.UTC(2027,0,30,18),reference=Date.UTC(2027,0,1,12);
  const input={startsAt:new Date(startsAt).toISOString(),timezone:'UTC'},midnight=Date.UTC(2027,0,31);
  const classic=resolveEventTimetable(input,reference);
  assert.deepEqual([classic.warmupOpensAt,classic.signupDeadlineAt,classic.checkInOpensAt,classic.warmupClosesAt,classic.guestAcceptanceDeadlineAt],
    [startsAt-7*day,startsAt-8*day,startsAt-30*60_000,midnight,midnight-60_000]);
  const short=resolveEventTimetable({...input,includeWarmup:false},startsAt-2*3_600_000);
  assert.equal(short.signupDeadlineAt,startsAt-90*60_000);
});

test('missing, unsupported and invalid values fail validation, and every number is pinned',()=>{
  const each=(input,visit)=>{for(const [key,value] of Object.entries(input))
    if(typeof value==='number')visit(input,key,value);else if(value&&typeof value==='object')each(value,visit);};
  let checked=0;
  for(const [make,prepare,approve] of [[warRoom,prepareWarRoomBalance,approvedWarRoomBalance],
    [timing,prepareEventTimingDefaults,input=>approvedEventTiming(prepareEventTimingDefaults(input))]]) {
    assert.doesNotThrow(()=>approve(make()));
    const input=make();
    each(input,(node,key,value)=>{
      checked++;
      for(const bad of [0,-1,1.5,'7',null]){node[key]=bad;assert.throws(()=>prepare(input),/positive whole number/,key);}
      delete node[key];assert.throws(()=>prepare(input),/missing/,key);
      node[key]=value+1;assert.throws(()=>approve(input),/differs from the approved numbers/,key);
      node[key]=value;
    });
    assert.throws(()=>prepare({...make(),active:true}),/unsupported/);
    assert.throws(()=>prepare({...make(),$comment:1}),/text/);
    assert.throws(()=>prepare({...make(),version:''}),/version/);
    assert.throws(()=>approve({...make(),version:'AOF_OTHER_V2'}),/not approved/);
    for(const bad of [null,undefined,[],'x'])assert.throws(()=>prepare(bad),/object/);
  }
  assert.equal(checked,16);
  assert.equal(loadWarRoomBalance().version,'AOF_WAR_ROOM_BALANCE_V1');
});

test('a bad file stops the Duel, opening and Event code from loading',()=>{
  const root=mkdtempSync(join(tmpdir(),'war-room-'));
  try {
    for(const path of ['lib','config','package.json'])cpSync(join(functions,path),join(root,path),{recursive:true});
    symlinkSync(join(functions,'node_modules'),join(root,'node_modules'));
    const load=module=>spawnSync(process.execPath,['lib/'+module],{cwd:root,encoding:'utf8'});
    for(const [name,modules,from,to] of [
      ['war-room.json',['domain/formalDuel.js','services/grandOpeningReadiness.js'],'"fee": 60','"fee": 61'],
      ['event-timing.json',['services/eventTiming.js','commands/events/createEvent.js'],'Kickoff": 7','Kickoff": 6']]) {
      const good=read(name),file=join(root,'config',name);
      for(const module of modules) {
        const result=load(module);assert.equal(result.status,0,result.stderr);
        for(const [content,expected] of [[good.replace(from,to),/differs from the approved/],['{}',/missing|version/],['{',/JSON/],[null,/ENOENT|ERR_MODULE_NOT_FOUND/]]) {
          if(content===null)rmSync(file);else writeFileSync(file,content);
          const broken=load(module);assert.notEqual(broken.status,0,name);assert.match(broken.stderr,expected);
        }
        writeFileSync(file,good);
      }
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});
