import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveEventTimetable,eventLocalInput,eventLocalInstant} from '../lib/engines/eventTimetable.js';
const input={startsAt:'2099-04-12T18:00:00Z',timezone:'Europe/Copenhagen'};
test('defaults, partial overrides, reset and no-warmup resolve coherently without changing explicit instants',()=>{
 const reference=Date.parse('2099-03-01T12:00Z'),auto=resolveEventTimetable(input,reference);
 assert.equal(auto.signupDeadlineAt,Date.parse('2099-04-04T18:00Z'));
 assert.equal(auto.warmupOpensAt,Date.parse('2099-04-05T18:00Z'));
 const custom=resolveEventTimetable({...input,warmupOpensAt:'2099-04-10T20:15:00Z'},reference);
 assert.equal(custom.warmupOpensAt,Date.parse('2099-04-10T20:15Z'));assert.equal(custom.warmupClosesAt,auto.warmupClosesAt);
 assert.equal(custom.timingOverrides.warmupOpensAt,true);
 assert.deepEqual(resolveEventTimetable({...input,warmupOpensAt:null},reference),auto);
 const changed=resolveEventTimetable({...input,startsAt:'2099-04-13T18:00:00Z',warmupOpensAt:'2099-04-10T20:15:00Z'},reference);
 assert.equal(changed.warmupOpensAt,custom.warmupOpensAt);assert.notEqual(changed.checkInOpensAt,auto.checkInOpensAt);
 const none=resolveEventTimetable({...input,includeWarmup:false},reference);assert.equal(none.warmupOpensAt,null);assert.equal(none.guestAcceptanceDeadlineAt,null);
});
test('Event-zone day arithmetic survives DST; gaps fail instead of silently moving, folds resolve explicitly',()=>{
 assert.throws(()=>eventLocalInstant('2026-03-29T02:30','Europe/Copenhagen'),/does not exist/);
 assert.equal(new Date(eventLocalInstant('2026-10-25T02:30','Europe/Copenhagen')).toISOString(),'2026-10-25T00:30:00.000Z');
 assert.equal(eventLocalInput(Date.parse('2026-03-29T01:30Z'),'Europe/Copenhagen'),'2026-03-29T03:30');
 const result=resolveEventTimetable({startsAt:'2026-04-02T18:00:00Z'},Date.parse('2026-03-01T12:00Z'));
 assert.equal(new Date(result.warmupOpensAt).toISOString(),'2026-03-26T19:00:00.000Z');
});
test('short notice keeps registration before warmup without sealing an empty draw; invalid schedules reject',()=>{
 const result=resolveEventTimetable(input,Date.parse(input.startsAt)-3600000);
 assert.ok(result.signupOpensAt<result.signupDeadlineAt);assert.ok(result.signupDeadlineAt<=result.warmupOpensAt);assert.ok(result.warmupOpensAt<result.startsAt);
 for(const bad of [{signupOpensAt:input.startsAt},{warmupOpensAt:input.startsAt},{checkInClosesAt:'2099-04-12T19:00:00Z'},{signupDeadlineAt:'2099-04-12T18:01:00Z'},{startsAt:'2099-04-12T18:00'}])assert.throws(()=>resolveEventTimetable({...input,...bad},Date.parse('2099-03-01T12:00Z')));
});
