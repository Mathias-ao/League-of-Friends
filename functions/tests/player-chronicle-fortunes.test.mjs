import test from 'node:test';
import assert from 'node:assert/strict';
import {chronicleFortune} from '../lib/engines/playerChronicleFortunes.js';
import {writeBattleNarrative} from '../lib/engines/playerChronicleNarrative.js';

const names={a:'Aldric',w:'William'};
let serial=0;
const battle=(winner,over={})=>({battleId:'b'+serial++,beats:[],contexts:['OPPOSED'],chronologyQualified:true,
  result:winner?{qualification:'OFFICIAL',winningPlayerIds:[winner]}:{qualification:'UNRESOLVED',winningPlayerIds:null},...over});
const fortune=(prior,current,over={})=>chronicleFortune({group:current,priorGroups:prior,chronologyComplete:true,
  ownerPlayerId:'a',counterpartPlayerId:'w',names,...over});

test('a first victory, an ended run and the third, fifth and tenth in succession are marked',()=>{
  assert.equal(fortune([battle('w')],battle('a')).kind,'FIRST_VICTORY');
  const ended=fortune([battle('a'),battle('w'),battle('w'),battle('w')],battle('a'));
  assert.equal(ended.kind,'RUN_ENDED');
  assert.match(ended.sentence,/a run of three successive victories/);
  for(const [length,word] of [[3,'third'],[5,'fifth'],[10,'tenth']]){
    const marked=fortune(Array.from({length:length-1},()=>battle('w')),battle('w'));
    assert.equal(marked.kind,'RUN_EXTENDED');assert.match(marked.sentence,new RegExp(word));
  }
});

test('ordinary results stay ordinary',()=>{
  assert.equal(fortune([],battle('a')),null,'a first contest is not a development');
  assert.equal(fortune([battle('a')],battle('a')),null);
  assert.equal(fortune([battle('a'),battle('w')],battle('a')),null,'one loss is not a run, and not a first victory');
  assert.equal(fortune([battle('w'),battle('w'),battle('w')],battle('w')),null,'a fourth victory is not an anchor');
});

test('an unresolved, unaligned or unordered earlier Battle withholds what it could contradict',()=>{
  assert.equal(fortune([battle('w'),battle(null)],battle('a')),null);
  assert.equal(fortune([battle(null),battle('w')],battle('a')),null,'cannot call it a first victory');
  assert.equal(fortune([battle('w'),battle('a',{contexts:['OPPOSED','UNKNOWN']})],battle('a')),null);
  assert.equal(fortune([battle(null),battle('w'),battle('w')],battle('w')),null,'the run may be longer than counted');
  assert.doesNotMatch(fortune([battle(null),battle('w'),battle('w')],battle('a')).sentence,/two successive/);
  assert.equal(fortune([battle('w')],battle('a'),{chronologyComplete:false}),null);
  assert.equal(fortune([battle('w')],battle('a',{chronologyQualified:false})),null);
});

test('fellowship between contests neither counts nor interrupts, and is never itself a contest',()=>{
  const together=battle('a',{contexts:['LOCKED_TEAMMATES'],result:{qualification:'OFFICIAL',winningPlayerIds:['a','w']}});
  assert.equal(fortune([battle('w'),together,battle('w')],battle('a')).kind,'RUN_ENDED');
  assert.equal(fortune([battle('w')],together),null);
});

test('the entry keeps its factual account and gains the development, stably',()=>{
  const prior=[battle('w'),battle('w')],group=battle('a');
  const write=()=>writeBattleNarrative({group,ownerName:'Aldric',counterpartName:'William',names,
    ownerPlayerId:'a',counterpartPlayerId:'w',fortune:fortune(prior,group)});
  const entry=write();
  assert.equal(entry.rubric,'FORTUNES OF CONTEST');
  assert.equal(entry.storyTier,'DEVELOPING_HISTORY');
  assert.match(entry.paragraphs[0],/the side of Aldric prevailed\. .*William/);
  assert.deepEqual(write(),entry);
});

test('through the projection, a corrected earlier result withdraws the development without changing identity',async()=>{
  const {projectPlayerChronicle}=await import('../lib/engines/playerChronicleCore.js');
  const chapter=(n,winner)=>({accepted:true,battleId:'x'+n,gameIdentity:'x'+n+'/g',order:n,chronologyQualified:true,
    sourceRevision:'r',playedAtMs:n,battleOutcome:{qualification:'OFFICIAL',resultRevision:1,winningPlayerIds:[winner]},
    review:{status:'REVIEW_AVAILABLE',chronicle:[],exposure:[{pairPlayerIds:[1,2],context:'OPPOSED'}],
      participants:[{playerId:1,leaguePlayerId:'a'},{playerId:2,leaguePlayerId:'w'}]}});
  const read=winners=>projectPlayerChronicle({ownerPlayerId:'a',names,chapters:winners.map((w,i)=>chapter(i+1,w)),
    history:{modelVersion:'AOF_SOCIAL_HISTORY_V1',pairs:[],contributions:[],profiles:[]}}).pages[0].entries;
  const before=read(['w','w','a']),after=read(['a','w','a']);
  assert.equal(before[2].rubric,'FORTUNES OF CONTEST');
  assert.equal(after[2].rubric,'BATTLE LEDGER');
  assert.equal(after[2].sceneId,before[2].sceneId);
  assert.notEqual(after[2].sceneRevision,before[2].sceneRevision);
  assert.equal(after[1].rubric,'FORTUNES OF CONTEST','the corrected history now makes this the first victory');
});

test('a played shared Battle with no accepted recording interrupts the run where it fell',async()=>{
  const {projectPlayerChronicle}=await import('../lib/engines/playerChronicleCore.js');
  const chapter=(n,winner)=>({accepted:true,battleId:'x'+n,gameIdentity:'x'+n+'/g',order:n,chronologyQualified:true,
    sourceRevision:'r',playedAtMs:n*10,battleOutcome:{qualification:'OFFICIAL',resultRevision:1,winningPlayerIds:[winner]},
    review:{status:'REVIEW_AVAILABLE',chronicle:[],exposure:[{pairPlayerIds:[1,2],context:'OPPOSED'}],
      participants:[{playerId:1,leaguePlayerId:'a'},{playerId:2,leaguePlayerId:'w'}]}});
  const read=(chapters,playedBattles)=>projectPlayerChronicle({ownerPlayerId:'a',names,chapters,playedBattles,
    history:{modelVersion:'AOF_SOCIAL_HISTORY_V1',pairs:[],contributions:[],profiles:[]}}).pages[0].entries.map(e=>e.rubric);
  const missing=(playedAtMs,playerIds=['a','w'])=>[{battleId:'gone',playedAtMs,playerIds}];
  const wins=[chapter(1,'a'),chapter(3,'a'),chapter(4,'a')];
  assert.equal(read(wins,[])[2],'FORTUNES OF CONTEST');
  assert.deepEqual(read(wins,missing(20)),['BATTLE LEDGER','BATTLE LEDGER','BATTLE LEDGER']);
  const reversal=[chapter(1,'w'),chapter(3,'a')];
  assert.equal(read(reversal,missing(5))[1],'BATTLE LEDGER','cannot call it a first victory');
  assert.equal(read(reversal,missing(99))[1],'FORTUNES OF CONTEST','a later gap changes nothing earlier');
  assert.equal(read(reversal,missing(5,['a','z']))[1],'FORTUNES OF CONTEST','another pair\'s Battle is no gap');
  assert.equal(read(reversal,missing(null))[1],'BATTLE LEDGER','an unplaced Battle could fall anywhere');
  assert.equal(read(reversal,missing(5,null))[1],'BATTLE LEDGER','an unknown roster could include them');
});

test('entries carry an editorial significance and the side relationship only when it is known',async()=>{
  const {projectPlayerChronicle}=await import('../lib/engines/playerChronicleCore.js');
  const chapter=(n,winner,context='OPPOSED')=>({accepted:true,battleId:'x'+n,gameIdentity:'x'+n+'/g',order:n,chronologyQualified:true,
    sourceRevision:'r',playedAtMs:n,battleOutcome:{qualification:'OFFICIAL',resultRevision:1,winningPlayerIds:[winner]},
    review:{status:'REVIEW_AVAILABLE',chronicle:[],exposure:[{pairPlayerIds:[1,2],context}],
      participants:[{playerId:1,leaguePlayerId:'a'},{playerId:2,leaguePlayerId:'w'}]}});
  const entries=projectPlayerChronicle({ownerPlayerId:'a',names,chapters:[chapter(1,'w'),chapter(2,'a'),chapter(3,'a','UNKNOWN')],
    history:{modelVersion:'AOF_SOCIAL_HISTORY_V1',pairs:[],contributions:[],profiles:[]}}).pages[0].entries;
  assert.deepEqual(entries.map(e=>[e.significance,e.alignment]),[['ORDINARY','OPPOSED'],['DEVELOPMENT','OPPOSED'],['ORDINARY',null]]);
});
