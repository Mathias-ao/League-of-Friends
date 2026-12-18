/** Shared synthetic post-binding fixtures for recording-derived history tests: the
 * disclosed INT-C2A/C2B envelopes prove history semantics only. Genuine source
 * admission is proved by the opt-in hash-pinned Python AuthenticSourceAdmissionTests. */
import {readFileSync} from 'node:fs';
import {bindingDigest} from '../../lib/engines/nativeRecordingIntegration.js';
import {bindSourceGrades} from '../../lib/integration/privateProgression.js';
import {HOSTED_POLICY_SPEC} from '../../lib/integration/hostedSocialPolicy.js';
import {SOCIAL_V1_BINDER} from '../../lib/integration/socialV1Semantics.js';
import {SOCIAL_EVENT_CALIBRATION} from '../../lib/integration/socialEventCalibration.js';
import {bindRecordingCompetition} from '../../lib/integration/recordingCompetition.js';
import {projectSocialEventProgression} from '../../lib/integration/socialEventProgression.js';

// The V1 source binder (the same rows production binds with, H1 ORDINARY included).
export const binder=()=>structuredClone(SOCIAL_V1_BINDER);
export function raw(){
  const f=JSON.parse(readFileSync(new URL('../fixtures/int-c2a-synthetic.json',import.meta.url)));
  return {f,output:{version:'AOF_SOCIAL_E2E_WORKER_1',inputModel:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL',
    compatibility:f.output,gradeWitnesses:f.output.sourceWitnesses,
    admission:JSON.parse(readFileSync(new URL('../fixtures/int-c2b-admission-synthetic.json',import.meta.url)))}};
}
/** One current READY Game: the worker's single admitted p1->p2 contest episode. */
const swapPlayers=v=>JSON.parse(JSON.stringify(v).replaceAll('"p1"','"@@"').replaceAll('"p2"','"p1"').replaceAll('"@@"','"p2"'));
/** `reverse` mirrors the whole disclosed envelope, so the same conduct is p2's toward p1. */
export function bound(index=1,{battle='b'+index,event='e'+index,season='s1',gallantry=false,protective=false,cruelty=false,hostility=false,reverse=false}={}){
  let {f,output}=raw();
  if(reverse){
    f={...f,input:swapPlayers(f.input)};output=swapPlayers(output);
    const doc=output.admission;
    doc.projectionRevision=bindingDigest([doc.version,doc.policy,doc.producerProjectionRevision,doc.episodes]);
  }
  if(protective||cruelty||hostility){
    // Disclosed synthetic envelope: admit the Bond and Chivalry lanes (helper p1 -> beneficiary p2)
    // and/or the Cruelty C1 lane (p1's substantive economic pressure against p2) of the same single
    // episode. Genuine admission is the Python authentic suite.
    const doc=output.admission,episode=doc.episodes[0];
    const rival=episode.perTrackGrades.find(g=>g.track==='RIVALRY');
    for(const g of episode.perTrackGrades.filter(x=>protective&&(x.track==='BOND'||x.track==='CHIVALRY')))
      Object.assign(g,{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
        materialMeaning:rival.materialMeaning,missingEvidence:[],
        corroboration:[{kind:'PREENTRY_RECIPIENT_THREAT',sourceDetectorId:'test-detector',sourceEventIds:[...rival.sourceEventIds]}]});
    for(const g of episode.perTrackGrades.filter(x=>cruelty&&x.track==='CRUELTY'))
      Object.assign(g,{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
        materialMeaning:rival.materialMeaning,missingEvidence:[],sourceEventIds:[...rival.sourceEventIds],
        corroboration:[{kind:'RAID_V3_ECONOMIC_PRESSURE',sourceDetectorId:'test-raid',sourceEventIds:[...rival.sourceEventIds]}]});
    // H1 invasive persistence (p1 renews substantive pressure on p2's economy). Genuine admission,
    // including the earlier admitted C1 deed, the 300 s quiet interval and 15 min guard, is the Python suite.
    for(const g of episode.perTrackGrades.filter(x=>hostility&&x.track==='HOSTILITY'))
      Object.assign(g,{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
        materialMeaning:rival.materialMeaning,missingEvidence:[],sourceEventIds:[...rival.sourceEventIds],
        corroboration:[{kind:'RAID_V3_INVASIVE_RENEWAL',sourceDetectorId:'test-renewal',sourceEventIds:[...rival.sourceEventIds]},
          {kind:'RAID_V3_EARLIER_ADMITTED_C1',sourceDetectorId:'test-prior',sourceEventIds:[]},
          {kind:'RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE',sourceDetectorId:'test-prior',sourceEventIds:[]}]});
    episode.eligibleSourceMethods=episode.perTrackGrades.filter(g=>g.decision==='SOURCE_ADMITTED').map(g=>g.methodVersion);
    doc.sourceAdmittedCount=episode.eligibleSourceMethods.length;
    doc.projectionRevision=bindingDigest([doc.version,doc.policy,doc.producerProjectionRevision,doc.episodes]);
  }
  const r=bindSourceGrades(output,f.input.snapshot,f.input.statistics,output.compatibility.legacy.processorRevision,
    {order:{event:index,battle:index,game:1,key:'order-'+index}},1,binder());
  const change={battleId:battle,matchId:battle,gameId:'g'+index,gameGuid:'guid-'+index,eventId:event,seasonId:season,
    sourceHash:bindingDigest(['source',index]),authorityRevision:bindingDigest(['authority',index])};
  const ids=new Map(r.cards.map(c=>[c.claimId,'test-'+index+'-'+c.claimId]));
  Object.assign(r.source,change);
  for(const c of r.cards){Object.assign(c,{battleId:battle,gameId:change.gameId,sourceAuthority:change.authorityRevision,
    claimId:ids.get(c.claimId),claimRevision:bindingDigest([c.claimRevision,index])});
    c.identity.contributionKey='test-credit-'+index+'-'+c.identity.contributionKey;}
  for(const e of r.effects){Object.assign(e,{battleId:battle,gameId:change.gameId,eventId:event,sourceAuthority:change.authorityRevision});
    e.claim.claimId=ids.get(e.claim.claimId);e.claim.claimRevision=bindingDigest([e.claim.claimRevision,index]);
    e.claim.contributionKey='test-credit-'+index+'-'+e.claim.contributionKey;}
  for(const w of r.actorWitnesses){w.claimId=ids.get(w.claimId);w.battleId=battle;}
  if(gallantry){
    // Post-binding subject probe over the same bound conduct, NOT a genuine Gallantry positive.
    const owner='p1';
    r.cards=r.cards.filter(c=>c.track==='RIVALRY').map(c=>({...c,track:'GALLANTRY',
      methodVersion:HOSTED_POLICY_SPEC.admittedMethodByRule.E2E_DARING_OFFENSE}));
    r.effects=r.effects.filter(e=>e.claim.subject.track==='RIVALRY').map(e=>({...e,claim:{...e.claim,
      subject:{system:'REPUTATION',track:'GALLANTRY',playerId:owner},ruleId:'E2E_DARING_OFFENSE'}}));
    r.actorWitnesses=[];
  }
  return r;
}
export const approved=()=>SOCIAL_EVENT_CALIBRATION;
export const bind=(inputs,opportunity=()=>true,owner='p1')=>
  bindRecordingCompetition({owner,inputs,calibration:approved(),opportunity});
export const ts=n=>({toMillis:()=>n});
/** Current authoritative world: per Event an approved plan with ordered Battle slots (legacy schedule order). */
export function world(inputs,{official=false}={}){
  const byBattle=new Map(),events=new Map();
  for(const r of inputs){
    const s=r.source,list=byBattle.get(s.battleId)??[];list.push(s);byBattle.set(s.battleId,list);
    const battles=events.get(s.eventId)??[];if(!battles.includes(s.battleId))battles.push(s.battleId);events.set(s.eventId,battles);
  }
  const eventIds=[...events.keys()];
  const battles=[...byBattle].map(([battleId,items])=>({battleId,gameIds:items.map(s=>s.gameId),gameManifestComplete:true,
    sources:items.map((source,k)=>({source:{...source,outcome:{qualification:official?'OFFICIAL':'UNRESOLVED'}},
      game:{gameNumber:k+1,gameId:source.gameId}}))}));
  const occurrenceBattles=[...byBattle].map(([battleId,items])=>{
    const eventId=items[0].eventId,order=events.get(eventId);
    return {battleId,match:{eventId,seasonId:items[0].seasonId,sourceMatchPlanId:'plan-'+eventId,matchNumber:order.indexOf(battleId)+1},
      event:{seasonId:items[0].seasonId,startsAt:ts(1000*(eventIds.indexOf(eventId)+1)),approvedMatchPlanId:'plan-'+eventId,
        matchPlanStatus:'APPROVED',officialMatchIds:order,warmupMatchIds:[]},
      planId:'plan-'+eventId,plan:{status:'APPROVED',officialMatchIds:order,matches:order.map(()=>({}))},
      games:items.map((s,k)=>({gameId:s.gameId,game:{gameNumber:k+1}}))};
  });
  return {battles,occurrenceBattles};
}
export const project=(inputs,{deeds=[],enabled=true,official=false,current=world(inputs,{official}),opportunity}={})=>
  projectSocialEventProgression('p1',current,deeds,enabled,bind(inputs,opportunity));
export const directed=(result,from,to,track='RIVALRY')=>result.flatMap(g=>g.history.projections)
  .find(p=>p.subject.system==='RELATIONSHIP'&&p.subject.track===track&&p.subject.fromPlayerId===from&&p.subject.toPlayerId===to);
export const career=(result,track='GALLANTRY')=>result.flatMap(g=>g.history.projections)
  .find(p=>p.subject.system==='REPUTATION'&&p.subject.track===track&&p.subject.playerId==='p1');
export const initiative=(battle,event,significance=1)=>({kind:'CHALLENGE_INITIATIVE',battleId:battle,eventId:event,
  actorPlayerId:'p1',targetPlayerId:'p2',sourceRevision:'a'.repeat(64),significance,repeatedChallenge:false});
