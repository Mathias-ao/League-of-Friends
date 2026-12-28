import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {getSeasonHonours,seasonArchive} from '../lib/queries/seasonArchive.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';

const at=ms=>Timestamp.fromMillis(ms),as=(uid,data={})=>({auth:{uid},data});
const line=(playerId,rank,leaguePoints)=>({rank,playerId,steamName:playerId.toUpperCase(),leaguePoints,mainEventWins:1,warmupWins:0,mainEventsPlayed:2,warmupsPlayed:1,wins:1,losses:1});
const final=extra=>({revision:2,closedAt:at(5000),standings:[line('b',1,9),line('a',2,4)],emperor:{...line('e',0,3),rank:undefined},emperorPlayerId:'e',championPlayerIds:['b'],
  mainEventsPlayed:8,plannedMainEvents:9,first:{championPlayerIds:['a'],order:[{rank:1,playerId:'a'}]},correction:{championChanged:true,standingsChanged:true},...extra});
const seasons={
  one:{name:'The First',status:'COMPLETED',activatedAt:at(1),finalSnapshot:final(),closedBy:'e',goldApproval:{fingerprints:['secret']}},
  two:{name:'The Second',status:'ACTIVE',activatedAt:at(6000),plannedMainEvents:7},
  three:{name:'The Unannounced',status:'DRAFT',startsAt:at(9000),createdAt:at(7000)},
};
const world=(activeSeasonId,change={})=>[['authLinks/u',{playerId:'a'}],['players/a',{membershipStatus:'ACTIVE',role:'PLAYER',steamName:'Ada'}],['players/b',{membershipStatus:'ACTIVE',role:'PLAYER',steamName:'Bo'}],
  ['leagueState/singleton',{activeSeasonId}],...Object.entries({...seasons,...change}).map(([id,data])=>['seasons/'+id,data])];

test('everyone reads the announced standings of past Seasons, and nothing of a draft or of the audit',async()=>{
  memoryFirestore(world('two'));
  const open=await getPlayerSiteDirectory.run(as('u'));
  assert.deepEqual(open.seasonPlan,{number:2,plannedMainEvents:7});
  assert.deepEqual(open.pastSeasons.map(row=>[row.number,row.name,row.championPlayerIds,row.closedAt,row.mainEventsPlayed,row.beingCorrected]),
    [[1,'The First',['b'],new Date(5000).toISOString(),8,false]]);
  assert.deepEqual(open.pastSeasons[0].standings.map(row=>[row.rank,row.playerId,row.leaguePoints]),[[1,'b',9],[2,'a',4]]);
  assert.deepEqual(open.pastSeasons[0].standings.map(row=>row.steamName),['Bo','Ada'],'the names of today, not those stored at the closing');
  assert.deepEqual(open.pastSeasons[0].correction,{championChanged:true,standingsChanged:true});
  assert.doesNotMatch(JSON.stringify(open),/Unannounced|secret|closedBy|"first"|revision/);
  // A frame needs its picture, and the standing what a victory is worth; nothing else of the scoring is sent.
  const records=memoryFirestore([...world('two'),['events/e',{seasonId:'two',title:'The Ford',status:'PUBLISHED',motto:'Hold the ford.',artworkUrl:'https://example.test/ford.jpg',scoringSnapshot:{rules:{modelVersion:'AOF_SEASON_POINTS_V2',diplomacyEnabled:false,emperorPlayerId:'e'}}}],
    ['events/d',{seasonId:'two',title:'A quiet plan',motto:'Not yet told.',status:'DRAFT',artworkUrl:'https://example.test/quiet.jpg'}],
    ['events/t',{seasonId:'two',title:'All Hallows',description:'Secret rules',motto:'Not yet told.',status:'DRAFT',teaser:'TITLE',tileIcon:'moon',artworkUrl:'https://example.test/moon.jpg',startsAt:at(9000)}],
    ['events/i',{seasonId:'two',title:'The hidden name',motto:'Not yet told.',status:'DRAFT',teaser:'ICON',tileIcon:'flame',startsAt:at(8000)}],
    ['events/c',{seasonId:'two',title:'A quiet plan dropped',description:'Secret rules',motto:'Not yet told.',status:'CANCELLED',teaser:'TITLE',tileIcon:'moon'}],
    ['events/p',{seasonId:'two',title:'Called off',status:'CANCELLED',publishedAt:at(1),startsAt:at(9500)}],
    ['events/o',{seasonId:'one',title:'Another Season',status:'DRAFT',teaser:'TITLE',tileIcon:'sun'}]]);
  const directory=await getPlayerSiteDirectory.run(as('u')),{events}=directory;
  assert.deepEqual(directory.teasers,[{icon:'flame',title:null},{icon:'moon',title:'All Hallows'}],'only what the Emperor chose, in order');
  assert.doesNotMatch(JSON.stringify(directory),/Not yet told|quiet|hidden name|Secret|moon\.jpg|Another Season/);
  assert.deepEqual(events.map(row=>row.motto),[null,'Hold the ford.']);
  for(const eventId of ['d','t','i','c'])await assert.rejects(getEventDetail.run(as('u',{eventId})),error=>error.code==='permission-denied'&&!/Not yet told/.test(JSON.stringify(error)+error.message));
  assert.equal((await getEventDetail.run(as('u',{eventId:'e'}))).event.motto,'Hold the ford.');
  assert.deepEqual(events.map(row=>[row.title,row.artworkUrl,row.scoringRules]),[['Called off',null,null],['The Ford','https://example.test/ford.jpg',{modelVersion:'AOF_SEASON_POINTS_V2',diplomacyEnabled:false}]],'a draft stays with the administrators, also when it is cancelled');
  const start=await getLeagueBootstrap.run(as('u'));assert.equal(start.upcomingEvent.title,'The Ford');assert.doesNotMatch(JSON.stringify(start),/Not yet told|quiet|Secret/);
  records.set('players/a',{...records.get('players/a'),role:'ADMIN'});
  assert.ok((await getPlayerSiteDirectory.run(as('u'))).events.some(row=>row.title==='A quiet plan dropped'),'the administrator still sees it');
  // The break: nothing is current, and the standings are still there.
  memoryFirestore(world(null,{two:{...seasons.two,status:'COMPLETED',finalSnapshot:final({correction:null})}}));
  const pause=await getPlayerSiteDirectory.run(as('u'));
  assert.equal(pause.seasonPlan,null);assert.deepEqual(pause.pastSeasons.map(row=>row.number),[2,1]);
});

test('a reopened Season keeps its announced standings, except while it is the current one again',()=>{
  const rows=change=>Object.entries({...seasons,...change}).map(([id,data])=>({id,data:()=>data}));
  const nameOf=id=>'Name of '+id,reopened={one:{...seasons.one,status:'ACTIVE'}};
  assert.equal(seasonArchive(rows(reopened),'two',nameOf).pastSeasons[0].beingCorrected,true);
  assert.deepEqual(seasonArchive(rows(reopened),'one',nameOf).pastSeasons,[]);
  assert.deepEqual(seasonArchive([],null,nameOf),{seasonPlan:null,pastSeasons:[]});
});

test('a past Season shows the trophies and records it ended with; an unclaimed trophy is not mentioned',async()=>{
  const possession=(playerId,fromMs)=>({playerId,fromMs,atMs:fromMs,score:-942_000});
  const honours=[['seasons/one/trophies/AR2_TROPHY_SWIFT_ASCENT',{trophyId:'AR2_TROPHY_SWIFT_ASCENT',possessions:[possession('b',4000),possession('a',6000)]}],
    ['seasons/one/trophies/AR2_TROPHY_WONDER',{trophyId:'AR2_TROPHY_WONDER',possessions:[]}],
    ['seasons/one/replayRecords/AR2_REC_CASTLE',{value:942,unit:'seconds',holders:[{playerId:'b',matchId:'m',value:942}]}],
    ...['AR2_REC_CASTLE__WATER','AR2_REC_WALLS_20'].map(code=>['seasons/one/replayRecords/'+code,{pool:code.endsWith('WATER')?'WATER':'LAND',value:1,unit:'u',holders:[{playerId:'b',matchId:'m',value:1}]}])];
  memoryFirestore([...world('two'),...honours,['leagueState/records',{owedSeasons:['one']}]]);
  const read=await getSeasonHonours.run(as('u',{seasonId:'one'}));
  assert.deepEqual(read.trophies,[{name:'Fast Castle',holder:'Bo',record:'Castle Age at 15:42'}],'whoever held it when the Season closed');
  assert.equal(read.settling,true);assert.doesNotMatch(JSON.stringify(read),/wonder/i);
  assert.deepEqual(read.records.map(row=>[row.code,row.value,row.holders]),[['AR2_REC_CASTLE',942,[{playerId:'b',name:'Bo',matchId:'m'}]]]);
  for(const seasonId of ['two','three','none'])await assert.rejects(getSeasonHonours.run(as('u',{seasonId})),{code:'failed-precondition'});
  await assert.rejects(getSeasonHonours.run({data:{seasonId:'one'}}),{code:'unauthenticated'});
  await assert.rejects(getSeasonHonours.run(as('stranger',{seasonId:'one'})),{code:'permission-denied'});
});
