import type {Transaction,Firestore} from 'firebase-admin/firestore';
import type {collectV1Sources} from '../queries/getMyCommonSocialHistory.js';
import type {HistoricalResult,LinkedHistory} from '../engines/socialV1History/history.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {linkedPath,linkedPolicy,unavailable,type LinkedPolicy} from './linkedHistoryPolicy.js';
import {collectLinkedReplay,voicePosition} from './linkedHistory.js';
import {readQualifiedEventEvidence} from './eventEvidence.js';
import {projectSocialEventProgression} from './socialEventProgression.js';

type Input=Parameters<typeof collectV1Sources>[0];
type Actor=Input['actor'];
type Frame=Awaited<ReturnType<typeof collectLinkedReplay>>;
type Candidate=NonNullable<HistoricalResult['pairCandidates']>[number];
type Direction={frame:Pick<Frame,'linkedHistory'|'times'|'anchors'>;run:()=>HistoricalResult};
const valid=(s:unknown)=>typeof s==='string'&&/^[-\w]{1,200}$/.test(s);

// A general reader grant never authorizes pair settlement. A pinned pair
// grant covers only the named accounts and the named escalation Events.
export function pairGrants(policy:LinkedPolicy,actor:Actor){
 const grants=new Map<string,{actor:Actor;events:Set<string>}>();
 if(!policy.questionCodes.includes('Q12')||!policy.bilateral)return grants;
 if(!Array.isArray(policy.bilateral))throw unavailable();
 for(const g of policy.bilateral){
  if(g?.purpose!=='PRIVATE_Q12'||g.authorizeBothHistories!==true||g.decisionRef!==policy.decisionRef||
    !Array.isArray(g.players)||g.players.length!==2||!g.players.every(p=>valid(p?.playerId)&&valid(p.authUid)&&
     policy.readers.includes(p.playerId))||!Array.isArray(g.events)||!g.events.length||!g.events.every(valid)||
    g.players[0].playerId===g.players[1].playerId||g.players[0].authUid===g.players[1].authUid)throw unavailable();
  if(!g.players.some(p=>p.playerId===actor.playerId&&p.authUid===actor.authUid))continue;
  const peer=g.players.find(p=>p.playerId!==actor.playerId)!;
  if(grants.has(peer.playerId))throw unavailable();
  grants.set(peer.playerId,{actor:peer,events:new Set(g.events)});
 }
 return grants;
}

const after=(a:number[],b:number[])=>{
 const i=a.findIndex((v,i)=>v!==b[i]);
 return i>=0&&a[i]>b[i];
};
function choice(d:Direction,c:Candidate,basis:string){
 const id=digest(['LINKED_HISTORY_1','Q12',c.owner,c.peer,[c.id,basis]]);
 const a=d.frame.linkedHistory.answers?.filter(r=>r.id===id&&r.respondent===c.owner&&
   r.status==='CURRENT'&&r.judgmentRef&&after(r.position,c.at))??[];
 if(a.length>1)throw unavailable();
 return a[0]?.choice;
}

// Re-run the allocator after each paired decision. An earlier settlement
// spends its own bank before a later opportunity can qualify. No peer
// judgment, invitation, or private prefix goes into a client response.
export function joinDirections(left:Direction,right:Direction,events:Set<string>){
 const candidates=(d:Direction)=>{
  const result=d.run();
  if(result.projections.some(p=>p.status==='PENDING'))throw unavailable();
  return (result.pairCandidates??[]).filter(c=>events.has(c.eventId)&&c.peer===(d===left?right:left).frame.linkedHistory.pairOwner);
 };
 const a=left.frame.linkedHistory,b=right.frame.linkedHistory;
 const done=new Set<string>();
 for(;;){
  const first=candidates(left),second=candidates(right);
  const c=first.find(x=>!done.has(x.id)&&second.some(y=>x.id===y.id));
  if(!c)break;
  const r=second.find(y=>y.id===c.id)!;
  if(first.filter(x=>x.id===c.id).length!==1||second.filter(x=>x.id===c.id).length!==1||
    r.peer!==c.owner||r.owner!==c.peer||r.track!==c.track)throw unavailable();
  // Q02 is private to the beneficiary. Place its interpretation on both
  // occurrence axes without copying the response into the helper's history.
  if(c.requiresAnswer||r.requiresAnswer){
   const evidence=c.requiresAnswer?c:r,other=c.requiresAnswer?right:left;
   const h=other.frame.linkedHistory;
   if(!h.peerTimes?.[evidence.revision]){
    const index=other.frame.anchors.findIndex(x=>x.battleId===c.battleId);
    (h.peerTimes??={})[evidence.revision]=voicePosition(other.frame.times,evidence.when!,index+1);
    continue;
   }
  }
  done.add(c.id);
  if(c.track==='RIVALRY'?!c.ready&&!r.ready:!c.ready||!r.ready)continue;
  const basis=digest(['Q12',c.id,...[c.prefix,r.prefix].sort()]);
  (a.decisions??={})[c.id]={basis,peerChoice:choice(right,r,basis)};
  (b.decisions??={})[c.id]={basis,peerChoice:choice(left,c,basis)};
 }
}

export async function prepareBilateral(input:Input,controller:AbortController,started:number,check:()=>void){
 const {db,env,actor}=input;
 const policy=linkedPolicy(env,(await db.doc(linkedPath).get()).data(),actor.playerId);
 const grants=pairGrants(policy,actor);
 const {collectV1Sources}=await import('../queries/getMyCommonSocialHistory.js');
 type Sources=Awaited<ReturnType<typeof collectV1Sources>>;
 const peers:Array<{other:Input;sources:Sources;events:Set<string>;recording:ReturnType<Sources['qualified']>}>=[];
 for(const grant of grants.values()){
  const other={actor:grant.actor,env,db,bucket:input.bucket,request:{},linkedPreview:true,derive:input.derive};
  const sources=await collectV1Sources(other,controller,started,check);
  if(sources.pendingSources.length)throw unavailable();
  peers.push({other,sources,events:grant.events,recording:sources.qualified(other.actor.playerId)});
 }
 return async(tx:Transaction,frame:Frame,run:Direction['run'])=>{
  if(policy.revision!==frame.policy.revision)throw unavailable();
  for(const {other,sources,events,recording} of peers){
   const {current,policy:peerPolicy,bound}=sources;
   await current.verifyIn(tx);
   const id=other.actor.playerId;
   const matches=await Promise.all(current.occurrenceBattles.map(b=>tx.get((db as Firestore).doc('matches/'+b.battleId))));
   const facts=await readQualifiedEventEvidence(tx,matches,id,{occurrenceEnabled:true,
     reckoningEnabled:env.AOF_RECKONING_V1==='enabled'});
   const peer=await collectLinkedReplay(other,tx,current,peerPolicy.revision,bound);
   await peerPolicy.revalidate(tx);
   if(peer.policy.revision!==policy.revision)throw unavailable();
   frame.expiresMs=Math.min(frame.expiresMs,peer.expiresMs);
   joinDirections({frame,run},{frame:peer,run:()=>{
    const [group]=projectSocialEventProgression(id,current,facts,true,recording,peer);
    if(group.missingBattles.length)throw unavailable();
    return group.history;
   }},events);
   check();
  }
 };
}
