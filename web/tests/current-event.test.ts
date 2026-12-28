import test from 'node:test';
import assert from 'node:assert/strict';
import {currentLeagueEvent,isBattleOpen,type LeagueSnapshot} from '../src/domain/league';
import {eventStanding} from '../src/domain/eventStanding';

const baseSnapshot=():LeagueSnapshot=>({
  membership:'ACTIVE',
  viewer:{playerId:'p1',steamName:'Player One'},
  season:{seasonId:'s1',name:'Season',status:'ACTIVE'},
  emperor:null,
  enteredSeason:true,
  hasLeagueHistory:false,
  standings:[],
  players:[],
  events:[
    {eventId:'e1',title:'Past scheduled event',status:'PUBLISHED',startsAt:'2026-09-20T10:00:00.000Z',competitionStyle:'BIG_TEAM'},
    {eventId:'e2',title:'Future event',status:'PUBLISHED',startsAt:'2026-09-27T10:00:00.000Z',competitionStyle:'TWO_V_TWO'}
  ],
  matches:[
    {matchId:'m1',eventId:'e1',format:'FOUR_V_FOUR',status:'READY',participants:[{playerId:'p1',steamName:'Player One'}]}
  ]
});

test('an unfinished approved Battle keeps its past-start Event current',()=>{
  const snapshot=baseSnapshot();
  assert.equal(isBattleOpen('READY'),true);
  assert.equal(currentLeagueEvent(snapshot,Date.parse('2026-09-20T18:00:00.000Z'))?.eventId,'e1');
});

const at=(iso:string)=>Date.parse(iso);
const mine=(matchId:string,eventId:string,status:string,scoringAct:'WARMUP'|'MAIN',more={})=>({matchId,eventId,status,scoringAct,format:'ONE_V_ONE',participants:[{playerId:'p1',steamName:'Player One'}],...more});
/** Two duels on two evenings: the first Warmup is settled, the second one's recording waits for the Emperor. */
const duels=():LeagueSnapshot=>{
  const duel=(eventId:string,day:number)=>({eventId,title:eventId,status:'PUBLISHED',competitionStyle:'ONE_V_ONE',startsAt:`2026-12-${day}T19:00:00Z`,signupDeadlineAt:`2026-12-${day}T19:00:00Z`,
    checkInOpensAt:`2026-12-${day}T18:30:00Z`,checkInClosesAt:`2026-12-${day}T19:00:00Z`,warmupClosesAt:`2026-12-${day}T23:00:00Z`,viewer:{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'}});
  return {...baseSnapshot(),events:[duel('II',29),duel('I',28)],matches:[mine('w2','II','READY','WARMUP'),mine('w1','I','COMPLETED','WARMUP')]};
};
test('today’s check-in stays next while a later Event holds an open or reviewed Warmup',()=>{
  const snapshot=duels(),next=(iso:string)=>currentLeagueEvent(snapshot,at(iso))?.eventId;
  for(const status of ['READY','ACTIVE','AWAITING_CONFIRMATION']){
    snapshot.matches[0].status=status;
    for(const time of ['2026-12-28T09:49:00Z','2026-12-28T18:29:00Z','2026-12-28T18:30:00Z'])assert.equal(next(time),'I',status+' '+time);
  }
  assert.equal(next('2026-12-28T19:00:00Z'),'II','a missed check-in leaves nothing ahead in the first');
  snapshot.events[1].viewer!.attendanceStatus='CHECKED_IN';
  assert.equal(next('2026-12-28T19:30:00Z'),'I','checked in, the pairing is awaited');
  snapshot.matches.push(mine('m1','I','READY','MAIN'));
  assert.equal(next('2026-12-28T21:00:00Z'),'I');
  snapshot.matches[2].status='AWAITING_CONFIRMATION';
  assert.equal(next('2026-12-28T21:00:00Z'),'I','its Main Battle is not settled');
  snapshot.matches[2].status='COMPLETED';
  assert.equal(next('2026-12-28T21:00:00Z'),'II');
});
test('a Main Battle whose recording waits for review no longer comes before what can be played',()=>{
  const snapshot=duels();snapshot.events[1].viewer!.attendanceStatus=snapshot.events[0].viewer!.attendanceStatus='CHECKED_IN';
  const second=mine('m2','II','READY','MAIN'),first=mine('m1','I','READY','MAIN',{recordings:[{gameId:'g',gameNumber:1,state:'AWAITING_REVIEW',reason:{code:'TIMING'}}]});
  snapshot.matches=[second,first] as never;
  assert.equal(currentLeagueEvent(snapshot,at('2026-12-29T20:00:00Z'))?.eventId,'II');
});
test('an open check-in comes before a Battle of yesterday, a declined Event after an open one',()=>{
  const snapshot=duels();
  snapshot.matches=[mine('m1','I','READY','MAIN')];snapshot.events[1].viewer!.attendanceStatus='CHECKED_IN';
  assert.equal(currentLeagueEvent(snapshot,at('2026-12-29T12:00:00Z'))?.eventId,'I');
  assert.equal(currentLeagueEvent(snapshot,at('2026-12-29T18:40:00Z'))?.eventId,'II');
  const answers=duels();answers.events[1].viewer={rsvp:'NO',signupState:'NONE',attendanceStatus:'NOT_CHECKED'};answers.events[0].viewer={rsvp:'UNANSWERED',signupState:'NONE',attendanceStatus:'NOT_CHECKED'};
  assert.equal(currentLeagueEvent(answers,at('2026-12-28T09:00:00Z'))?.eventId,'II');
  assert.equal(currentLeagueEvent({...duels(),viewer:null,matches:[]},at('2026-12-28T09:00:00Z'))?.eventId,'I');
});

test('one decision names the viewer’s place and what they may do',()=>{
  const event=duels().events[1],place=(viewer:object,iso:string,more={})=>{const s=eventStanding({...event,...more,viewer:{...event.viewer!,...viewer}},at(iso));return [s.state,s.act,s.leave];};
  const early='2026-12-28T09:00:00Z',open='2026-12-28T18:40:00Z',late='2026-12-28T19:30:00Z',none={rsvp:'UNANSWERED',signupState:'NONE'};
  assert.deepEqual(place(none,early),['unanswered','REGISTER','DECLINE']);
  assert.deepEqual(place({},early),['registered',null,'WITHDRAW']);
  assert.deepEqual(place({},open),['check-in','CHECK_IN','WITHDRAW']);
  assert.deepEqual(place({attendanceStatus:'CHECKED_IN'},open),['checked-in',null,'WITHDRAW']);
  assert.deepEqual(place({},late),['registered',null,null]);
  assert.deepEqual(place({rsvp:'NO',signupState:'NONE'},early),['declined','REGISTER',null]);
  assert.deepEqual(place({signupState:'WAITING_LIST'},early),['waiting',null,'WITHDRAW']);
  assert.deepEqual(place(none,early,{signupOpensAt:'2026-12-28T12:00:00Z'}),['opens',null,null]);
  assert.deepEqual(place(none,late),['closed',null,null]);
  assert.deepEqual(place(none,early,{status:'DRAFT'}),['opens',null,null]);
  assert.deepEqual(place({},early,{status:'CANCELLED'}),['none',null,null]);
});

test('after the Battle completes the next future published Event becomes current',()=>{
  const snapshot=baseSnapshot();
  snapshot.matches[0].status='COMPLETED';
  assert.equal(currentLeagueEvent(snapshot,Date.parse('2026-09-20T18:00:00.000Z'))?.eventId,'e2');
});
