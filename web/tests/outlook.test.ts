import test from 'node:test';
import assert from 'node:assert/strict';
import {awaitingEmperor,outlook} from '../src/domain/outlook';
import type {EventRecord,LeagueSnapshot} from '../src/domain/league';

const now=Date.parse('2026-12-28T10:00:00Z');
const event=(more:object={}):EventRecord=>({eventId:'e',title:'Duel I',status:'PUBLISHED',startsAt:'2026-12-28T19:00:00Z',signupDeadlineAt:'2026-12-28T19:00:00Z',checkInOpensAt:'2026-12-28T18:30:00Z',checkInClosesAt:'2026-12-28T19:00:00Z',timezone:'Europe/Copenhagen',viewer:{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'},...more});
const snapshot=(events:EventRecord[],more:object={})=>({viewer:{playerId:'p',steamName:'P'},enteredSeason:true,matches:[],events,...more}) as unknown as LeagueSnapshot;

test('one true line says what comes next',()=>{
  assert.deepEqual(outlook(snapshot([]),now),{text:'You are in this Season. The next Event has not been announced.'});
  assert.match(outlook(snapshot([],{enteredSeason:false}),now).text,/^You have not entered this Season yet\./);
  assert.match(outlook(snapshot([event()]),now).text,/^Duel I · Registered · Check-in opens .*(19|7):30/);
  assert.match(outlook(snapshot([event({viewer:{rsvp:'UNANSWERED',signupState:'NONE',attendanceStatus:'NOT_CHECKED'}})]),now).text,/^Duel I · Registration is open · Registration closes /);
  assert.match(outlook(snapshot([event({status:'DRAFT'})]),now).text,/has not been announced/,'a draft is no announcement');
});
test('what waits for the Emperor comes from what is read, and is settled by what happens',()=>{
  const kickoff=Date.parse('2026-12-28T19:01:00Z'),keys=(s:LeagueSnapshot,at=now)=>awaitingEmperor(s,at).map(item=>item.key);
  assert.deepEqual(keys(snapshot([event(),event({eventId:'d',status:'DRAFT'})])),['draft:d']);
  assert.deepEqual(keys(snapshot([event()]),kickoff),['pairing:e']);
  assert.deepEqual(keys(snapshot([event({officialMatchIds:['m']})]),kickoff),[]);
  assert.deepEqual(keys(snapshot([],{matches:[{matchId:'m',status:'DISPUTED',participants:[]}]})),['dispute:m']);
  assert.deepEqual(keys(snapshot([],{matches:[{matchId:'m',status:'READY',participants:[],recordings:[{gameId:'g',gameNumber:1,state:'AWAITING_REVIEW',reason:{code:'TIMING'}}]}]})),['review:m']);
});
test('one Battle is one entry, named with its players, and gone once it is settled',()=>{
  const match=(more:object)=>({matchId:'m',eventId:'e',status:'READY',participants:[{playerId:'p',steamName:'P'},{playerId:'q',steamName:'Q'}],...more});
  const states=['NAMES_NEED_REVIEW','AWAITING_REVIEW'].map((state,i)=>({gameId:'g'+i,gameNumber:i+1,state,reason:null})),read=(more:object)=>awaitingEmperor(snapshot([event()],{matches:[match(more)]}),now);
  assert.deepEqual(read({recordings:states}).map(item=>item.text),['Review a recording in Duel I: P vs Q']);
  assert.deepEqual(read({status:'DISPUTED',recordings:states}).map(item=>item.key),['dispute:m']);
  assert.deepEqual(read({status:'COMPLETED',recordings:states}),[]);assert.deepEqual(read({recordings:null}),[]);
});
