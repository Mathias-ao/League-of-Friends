import test from 'node:test';
import assert from 'node:assert/strict';
import {nextStep,stepTime,stepWhen,type NextStepInput} from '../src/domain/nextStep';
import type {EventRecord,MatchRecord} from '../src/domain/league';

const at=(clock:string)=>`2026-12-29T${clock}:00Z`,now=(clock:string)=>Date.parse(at(clock)),maps=(map:string)=>({maps:{pool:[map]}}) as EventRecord['gameConfig'];
const viewer=(change:object={})=>({rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED',...change});
const event=(change:object={}):EventRecord=>({eventId:'e',title:'Duel II',status:'PUBLISHED',competitionStyle:'ONE_V_ONE',timezone:'Europe/Copenhagen',startsAt:at('19:00'),signupOpensAt:at('01:00'),signupDeadlineAt:at('19:00'),
  checkInOpensAt:at('18:30'),checkInClosesAt:at('19:00'),warmupOpensAt:at('01:00'),warmupClosesAt:at('22:00'),maxParticipants:2,confirmedCount:2,waitingListEnabled:false,gameConfig:maps('Arabia'),warmupGameConfig:maps('Four Lakes'),viewer:viewer(),...change});
const me={playerId:'me',steamName:'Roderick',team:1},foe={playerId:'foe',steamName:'Aldric',team:2};
const battle=(act:'MAIN'|'WARMUP',status:string,change:object={}):MatchRecord=>({matchId:act,eventId:'e',scoringAct:act,format:'ONE_V_ONE',status,participants:[me,foe],...change});
const recording=(state:string,reason:object|null=null)=>({recordings:[{gameId:'g',gameNumber:1,state,reason}]});
const arena={code:'MAP_MISMATCH',expectedMaps:['Four Lakes'],recordedMap:'Arena'};
const letters=(change:object={})=>({mode:'RIGID' as const,challengeOpen:true,challenges:[],eligibleOpponents:[foe],...change});
const letter=(from:string,to:string)=>({challengeId:'c',status:'PENDING',challengerPlayerId:from,guestPlayerId:to,challengerName:from==='me'?'Roderick':'Aldric',guestName:to==='me'?'Roderick':'Aldric',deadlineAt:at('22:00')});
const say=(clock:string,change:Partial<NextStepInput>={})=>{
  const step=nextStep({event:event(),battles:[],viewerId:'me',...change},now(clock))!;
  return [step.text,step.time?.label+' '+step.time?.at.slice(11,16),step.act?.label??null].map(part=>part==='undefined undefined'?null:part);
};

test('every situation of a player has one text, the time that matters and at most one action',()=>{
  const open=viewer({rsvp:'UNANSWERED',signupState:'NONE'}),opens='Check-in opens 18:30',lost={officialWinningPlayerIds:['foe']};
  assert.deepEqual(say('12:00',{event:event({viewer:open,confirmedCount:1})}),['1 place left · Arabia · 1v1','Registration closes 19:00','Raise Banner · Register']);
  assert.deepEqual(say('12:00',{event:event({viewer:open})}),['Event full','Main Battle 19:00',null]);
  assert.deepEqual(say('12:00',{warmup:letters()}),['Registered',opens,'Challenge a player']);
  assert.deepEqual(say('12:00',{warmup:letters({eligibleOpponents:[]})}),['Registered',opens,null],'nobody can be challenged');
  assert.deepEqual(say('12:00',{warmup:letters({challenges:[letter('me','foe')]})}),['Waiting for Aldric',opens,null]);
  assert.deepEqual(say('12:00',{warmup:letters({challenges:[letter('foe','me')]})}),['Aldric challenges you',opens,'Respond']);
  assert.deepEqual(say('12:00',{battles:[battle('WARMUP','READY')]}),['You vs Aldric · Four Lakes',opens,'Open warmup']);
  assert.deepEqual(say('12:00',{battles:[battle('WARMUP','READY',recording('AWAITING_REVIEW',arena))]}),['Arena recorded · Four Lakes required',opens,'View details']);
  assert.deepEqual(say('12:00',{battles:[battle('WARMUP','COMPLETED',lost)],warmup:letters()}),['Registered',opens,null],'no way back to a finished Warmup');
  assert.deepEqual(say('18:30'),['Registered','Check-in closes 19:00','Draw Steel · Check in']);
  assert.deepEqual(say('18:45',{event:event({viewer:viewer({attendanceStatus:'CHECKED_IN'})})}),['Checked in','Main Battle 19:00',null]);
  assert.deepEqual(say('19:00'),['Check-in closed · You missed check-in',null,null]);
  assert.deepEqual(say('19:05',{battles:[battle('MAIN','READY')]}),['You vs Aldric · Arabia',null,'Open battle']);
  assert.deepEqual(say('20:00',{battles:[battle('MAIN','READY',recording('PROCESSING'))]}),['Processing recording',null,null]);
  assert.deepEqual(say('20:00',{battles:[battle('MAIN','READY',recording('FAILED',{code:'ROSTER_DIFFERS'}))]}),['The recording could not be used',null,'Replace recording']);
  assert.deepEqual(say('21:00',{battles:[battle('MAIN','COMPLETED',lost)],points:()=>'You +1 pt'}),['Aldric won · You +1 pt',null,'View result']);
  assert.deepEqual(say('21:00',{battles:[battle('MAIN','COMPLETED',lost)]}),['Aldric won',null,'View result'],'points only when known');
  assert.deepEqual(say('21:00',{battles:[battle('MAIN','DISPUTED',lost)]}),['Result disputed',null,'View details']);
});

test('an open check-in comes before an open Warmup, and an own finished Warmup is not the end of the window',()=>{
  for(const row of [battle('WARMUP','READY'),battle('WARMUP','READY',recording('AWAITING_REVIEW',arena))])
    assert.deepEqual(say('18:30',{battles:[row],warmup:letters({challenges:[letter('foe','me')]})}),['Registered','Check-in closes 19:00','Draw Steel · Check in']);
  // Two others may still play theirs: that is no step of this player.
  const others=battle('WARMUP','READY',{matchId:'o',participants:[{...me,playerId:'x'},{...foe,playerId:'y'}]});
  assert.deepEqual(say('12:00',{battles:[battle('WARMUP','COMPLETED',{officialWinningPlayerIds:['me']}),others],warmup:letters({eligibleOpponents:[]})}),['Registered','Check-in opens 18:30',null]);
});

test('a map is named only where it is surely the one of this Battle',()=>{
  assert.equal(say('19:05',{event:event({materialChange:{revision:2,fields:['gameConfig'],changedAt:null}}),battles:[battle('MAIN','READY')]})[0],'You vs Aldric');
  assert.equal(say('12:00',{event:event({warmupMode:'SEMI_OPEN'}),battles:[battle('WARMUP','READY')]})[0],'You vs Aldric');
  assert.equal(nextStep({event:event({status:'DRAFT'}),battles:[],viewerId:'me'},now('12:00')),null,'a draft has no step');
});

test('the hour stands alone today and with its day otherwise, in the zone of the Event',()=>{
  assert.match(stepTime(at('18:30'),now('12:00'),'Europe/Copenhagen'),/^0?7:30.PM|^19:30/);
  assert.match(stepTime('2026-12-30T18:30:00Z',now('12:00'),'Europe/Copenhagen'),/Dec/);
  assert.match(stepTime(at('23:30'),now('12:00'),'Europe/Copenhagen'),/30/,'already tomorrow where the Event is');
  assert.match(stepWhen(nextStep({event:event(),battles:[],viewerId:'me'},now('12:00'))!,now('12:00'),'Europe/Copenhagen')!,/^Check-in opens at /);
});
