import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {adminGenerateMatchPlan} from '../lib/commands/events/generateMatchPlan.js';
import {adminApproveMatchPlan} from '../lib/commands/events/approveMatchPlan.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getPlayerProfile} from '../lib/queries/getPlayerProfile.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';

const request=(uid,data={})=>({auth:{uid},data});
const detail=(uid,section='essential')=>getEventDetail.run(request(uid,{eventId:'e',section}));
const read=async uid=>(await detail(uid)).pairingPlan;
let sequence=0;
const command=(uid,input)=>request(uid,{eventId:'e',requestId:'review-draw-'+(++sequence),...input});
const generate=(uid,input)=>adminGenerateMatchPlan.run(command(uid,input));
const approve=(uid,{planId,reviewRevision})=>adminApproveMatchPlan.run(command(uid,{planId,reviewRevision}));
const force={force:true,reason:'A checked-in roster needs a manual draw.'};
function fixture(designation='crown',team=false){
  const people=['crown','admin','other','a','b','c','d'];
  const records=memoryFirestore(people.flatMap(id=>[
    ['players/'+id,{leagueAlias:id==='other'?'Emperor':id,membershipStatus:'ACTIVE',role:id==='admin'?'ADMIN':'PLAYER'}],
    ['authLinks/'+id,{playerId:id}],
    ['seasons/s/participants/'+id,{status:'ENTERED'}],
  ]));
  records.set('leagueState/singleton',{currentEmperorPlayerId:designation});
  records.set('events/e',{seasonId:'s',status:'ACTIVE',competitionStyle:team?'BIG_TEAM':'ONE_V_ONE',
    planningConfig:{preferredTeamSize:2,prioritizeLargestTeams:true,allowAsymmetricTeams:false},
    gameConfig:{civilizations:{mode:'UNRESTRICTED'}},goldRewardSnapshot:{matchWin:2},
    scoringSnapshot:seasonScoringSnapshot({act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null,modelVersion:'AOF_SEASON_POINTS_V1'})});
  for(const id of team?['a','b','c','d']:['a','b'])
    records.set('events/e/participants/'+id,{signupState:'CONFIRMED',rsvp:'YES',attendanceStatus:'CHECKED_IN'});
  return records;
}

test('permission is private, designation alone identifies the reviewer, recovery reveals no sides',async()=>{
  for(const team of [false,true]){
    const records=fixture('crown',team);
    const bootstrap=await getLeagueBootstrap.run(request('other'));
    assert.equal(bootstrap.emperor.playerId,'crown');
    assert.equal('role' in bootstrap.emperor,false);
    const profile=await getPlayerProfile.run(request('other',{playerId:'admin'}));
    assert.equal('role' in profile.player,false);
    for(const uid of ['a','other','crown','admin'])await assert.rejects(generate(uid),{code:'permission-denied'});
    for(const uid of ['a','other','crown'])await assert.rejects(generate(uid,force),{code:'permission-denied'});
    await assert.rejects(generate('admin',{force:true}),{code:'invalid-argument'});
    assert.deepEqual(await generate('admin',force),{eventId:'e',status:'PROPOSED',success:true});
    const plan=await read('crown'),audit=[...records].find(([key])=>key.startsWith('adminAudit/'))[1];
    assert.equal(audit.actorPlayerId,'admin');assert.equal(audit.actorUid,'admin');assert.equal(audit.reason,force.reason);
    assert.equal((await detail('admin')).formationRecovery.reviewer,false);
    await assert.rejects(approve('crown',{...plan,reviewRevision:undefined}),{code:'aborted'});
    assert.equal(audit.targetId,plan.planId);assert.equal(audit.after.status,'PROPOSED');
    assert.equal(plan.matches[0].participants.length,team?4:2);
    assert.deepEqual(await read('crown'),plan);
    assert.equal((await detail('crown')).finalisation,null);
    assert.doesNotMatch(JSON.stringify(plan),/forceReason|currentPowerRating|balanceEstimate|seed|manual draw|generatedBy/);
    for(const uid of ['a','other','admin']){
      assert.equal(await read(uid),null);
      assert.equal((await getEventDetail.run(request(uid,{eventId:'e'}))).pairingPlan,null);
      await assert.rejects(approve(uid,plan),{code:'permission-denied'});
      await assert.rejects(generate(uid,plan),{code:'permission-denied'});
    }
    await generate('crown',plan);
    assert.equal(records.get('events/e/matchPlans/'+plan.planId).status,'SUPERSEDED');
    await assert.rejects(approve('crown',plan));
    await assert.rejects(generate('crown',plan));
    const next=await read('crown');
    const result=await approve('crown',next);
    assert.equal(await read('crown'),null);
    const path='matches/'+result.officialMatchIds[0],original=records.get(path);
    assert.equal(original.scoringSnapshot.rules.emperorPlayerId,'crown');
    records.set('leagueState/singleton',{currentEmperorPlayerId:'admin'});
    assert.equal((await approve('admin',next)).alreadyApproved,true);
    await assert.rejects(generate('admin',force));
    assert.equal(records.get(path),original);
  }
});

test('same ID cannot bypass changed designation, account, plan revision or attendance',async()=>{
  for(const change of ['office','switch','unlink','relink','inactive','suspend','revoke','plan','attendance','member','season']){
    const records=fixture('admin');await generate('admin');
    const old=await read('admin'),path='events/e/matchPlans/'+old.planId;
    const update=(key,data)=>records.set(key,{...records.get(key),...data});
    switch(change){
      case 'office': update('leagueState/singleton',{currentEmperorPlayerId:'crown'});break;
      case 'switch':update('authLinks/admin',{playerId:'other'});break;
      case 'unlink':records.delete('authLinks/admin');break;
      case 'relink':records.delete('authLinks/admin');records.set('authLinks/admin',{playerId:'admin'});break;
      case 'inactive':update('players/admin',{membershipStatus:'INACTIVE'});break;
      case 'suspend':update('players/admin',{membershipStatus:'SUSPENDED'});break;
      case 'revoke':update('players/admin',{role:'PLAYER'});break;
      case 'plan':update(path,{seed:'changed'});break;
      case 'attendance':update('events/e/participants/a',{attendanceStatus:'NO_SHOW'});break;
      case 'season':records.delete('seasons/s/participants/a');break;
      case 'member':update('players/a',{membershipStatus:'SUSPENDED'});break;
    }
    await assert.rejects(approve('admin',old),change);
    await assert.rejects(generate('admin',old),change);
    assert.equal(records.get(path).status,'PROPOSED');
    assert.equal(records.has('matches/'+old.planId+'-M1'),false);
    if(change==='revoke'){
      await assert.rejects(generate('admin',{...force,planId:old.planId}),{code:'permission-denied'});
      assert.ok(await read('admin'),'the designated player retains review after losing admin');
    }
    if(change==='office'){
      assert.equal(await read('admin'),null);
      await assert.rejects(approve('crown',old));
      await approve('crown',await read('crown'));
    }
    if(['inactive','suspend','unlink'].includes(change))await assert.rejects(read('admin'));
    if(change==='switch')assert.equal(await read('admin'),null);
  }
});

test('missing, malformed and inactive designations never crown a fallback or allow recovery',async()=>{
  for(const id of [null,'','missing','bad/id','crown']){
    const records=fixture(id);
    if(id==='crown')records.set('players/crown',{membershipStatus:'SUSPENDED',role:'PLAYER'});
    assert.equal((await getLeagueBootstrap.run(request('other'))).emperor,null);
    assert.match((await detail('admin')).formationRecovery.problem,/owner/);
    await assert.rejects(generate('admin',force));
    await assert.rejects(approve('admin',{planId:'any'}),{code:'permission-denied'});
    assert.equal((await detail('other')).formationRecovery,undefined);
  }
});
