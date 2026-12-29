import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {deliver,trophyAnnouncements,verdictAnnouncements} from '../lib/services/announcements.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';

const day=86_400_000,now=Date.now(),at=days=>Timestamp.fromMillis(now+days*day);
const castle='AR2_TROPHY_SWIFT_ASCENT',wonder='AR2_TROPHY_WONDER';

test('one gate decides who is told: the addressee, the Grand Opening and the age of the news',()=>{
  const row=(id,extra={})=>({kind:'VERDICT',id,surface:'events',to:'LEAGUE',veiled:false,atMs:now-day,eventId:'e',title:'E',...extra});
  const sources=[row('league'),row('private',{to:['b']}),row('nobody',{to:[]}),row('veiled',{veiled:true}),row('room',{surface:'war-room'}),
    row('old',{atMs:now-15*day}),row('waits',{atMs:now-15*day,stays:true}),row('future',{atMs:now+1}),row('undated',{atMs:Infinity})];
  const ids=(playerId,opened)=>deliver(sources,{playerId,opened,nowMs:now}).map(one=>one.id);
  assert.deepEqual(ids('a',false),['waits','league']);
  assert.deepEqual(ids('b',false),['waits','league','private']);
  assert.deepEqual(ids('a',true),['waits','league','room','veiled']);
  const sent=JSON.stringify(deliver(sources,{playerId:'b',opened:true,nowMs:now}));
  assert.doesNotMatch(sent,/"to"|"veiled":|atMs/,'nobody learns who else was told');
});

test('a trophy names its new and former holder, and a correction takes the news back',()=>{
  const held=(playerId,days,score=-942_000)=>({playerId,matchId:'m-'+playerId,gameId:'g',atMs:now+days*day,fromMs:now+days*day,score});
  const battles=new Map([['m-A',{eventId:'E'}],['m-B',{eventId:'E'}],['m-C',{eventId:null}]]);
  const read=(possessions,opened=false,known=battles)=>deliver(trophyAnnouncements([{trophyId:castle,name:'Fast Castle Trophy',possessions}],known,id=>id.toLowerCase(),opened,now),{playerId:'x',opened,nowMs:now});
  assert.deepEqual(read([held('B',-9),held('A',-1),held('C',1)]),[{kind:'TROPHY',id:`trophy:${castle}:A:${now-day}`,surface:'players',trophy:'Fast Castle Trophy',
    holder:'a',from:'b',record:'Castle Age at 15:42',matchId:'m-A'}],'a change still to come is not told');
  assert.equal(read([held('B',-9)])[0].from,null);
  const better=read([held('B',-9),{...held('A',-1,-900_000),atMs:now}])[0];
  assert.equal(better.id,read([held('B',-9),held('A',-1)])[0].id,'a better deed of the same holder is not new');
  assert.equal(read([held('B',-9)])[0].holder,'b','the withdrawn change is gone');
  assert.deepEqual(read([held('A',-1)],false,new Map()),[],'its Battle is under dispute');
  assert.equal(read([held('C',-1)])[0].matchId,null,'a contest is not mentioned before the opening');
  assert.deepEqual([read([held('C',-1)],true)[0]].map(row=>[row.surface,row.matchId]),[['war-room','m-C']]);
  assert.deepEqual(read([]),[]);
});

const main=(extra={})=>({eventId:'E',status:'COMPLETED',participants:[],scoringSnapshot:{rules:{act:'MAIN'}},canonicalResult:{revision:1,winningPlayerIds:['B']},scoringResultRevision:1,scoringState:'COMPLETE',...extra});
test('the Verdict is announced once its Event has concluded, never while a standing is provisional',()=>{
  const read=(event={},battles=[main()])=>deliver(verdictAnnouncements([{id:'E',event:{title:'The Muster',status:'COMPLETED',startsAt:at(-20),completedAt:at(-1),...event},battles}]),{playerId:'x',opened:false,nowMs:now});
  assert.deepEqual(read(),[{kind:'VERDICT',id:'verdict:E',surface:'events',eventId:'E',title:'The Muster'}],'14 days from the conclusion, not from the start');
  for(const event of [{status:'ACTIVE'},{status:'PUBLISHED',completedAt:null},{status:'CANCELLED'},{completedAt:null},{completedAt:at(-15)}])
    assert.deepEqual(read(event),[],JSON.stringify(event));
  for(const change of [{activeResultDisputeId:'d'},{canonicalResult:null},{status:'AWAITING_CONFIRMATION'},{canonicalResult:{revision:2}},{scoringState:'PLACEMENTS_PENDING'}])
    assert.deepEqual(read({},[main(),main(change)]),[],JSON.stringify(change));
  assert.deepEqual(read({},[]),[]);
  assert.equal(read({},[main(),main({status:'CANCELLED',canonicalResult:null}),main({replacementMatchId:'n',canonicalResult:null})]).length,1);
});

test('the directory carries the announcements, and before the opening nothing of the War Room',async()=>{
  // An official result needs its Game: without it every page treats the Battle as one whose result no longer stands.
  const players=['A','B'].map((playerId,i)=>({playerId,team:i+1})),result={revision:1,type:'TEAM_WIN',winnerTeam:2,source:'ADMIN_RESOLVED',winningPlayerIds:['B'],sourceGameId:'g'};
  const read=async(revelation,game=true)=>{
    memoryFirestore([...(game?[['matches/M/games/g',{status:'COMPLETED',players,canonicalResult:result}]]:[]),['authLinks/u',{playerId:'A'}],['players/A',{membershipStatus:'ACTIVE',role:'PLAYER',steamName:'Alice'}],['players/B',{membershipStatus:'ACTIVE',role:'PLAYER',steamName:'Bob'}],
      ['leagueState/singleton',{activeSeasonId:'S',...(revelation?{personalityRevelation:revelation}:{})}],['seasons/S',{name:'One'}],
      ['events/E',{seasonId:'S',title:'The Muster',status:'COMPLETED',startsAt:at(-3),completedAt:at(-2)}],
      ['matches/M',main({seasonId:'S',participants:players,canonicalResult:result})],
      ['seasons/S/trophies/'+castle,{trophyId:castle,name:'Fast Castle Trophy',possessions:[{playerId:'B',matchId:'M',gameId:'g',atMs:now-day,fromMs:now-day,score:-942_000}]}],
      ['seasons/S/trophies/'+wonder,{trophyId:wonder,name:'Wonder Trophy',possessions:[]}]]);
    return (await getPlayerSiteDirectory.run({auth:{uid:'u'},data:{}})).announcements;
  };
  const sealed=await read();
  assert.deepEqual(sealed.map(row=>[row.kind,row.surface]),[['VERDICT','events'],['TROPHY','players']]);
  assert.doesNotMatch(JSON.stringify(sealed),/wonder|war.room/i);
  assert.deepEqual(await read(undefined,false),[],'a result that no longer stands announces nothing');
  const opened=await read({version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'emperor-1',openedAt:Timestamp.fromMillis(500)});
  assert.deepEqual(opened.map(row=>row.surface),['events','war-room']);
});
