import type {LinkedHistory,HistoricalChapter,StrictTreacheryInput} from '../engines/socialV1History/history.js';
import type {QualifiedEventEvidence} from './eventEvidence.js';
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {sharedRecording} from './linkedHistoryPolicy.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {alliances,attacks,kingAttacks} from '../engines/recordingEvidence.js';

type Game=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>['battles'][number]['sources'][number];
type Bag=Record<string,any>;
const time=(x:any)=>Number.isSafeInteger(x)&&x>=0;

// Never promote a kill order to a kill. The independent EX1 resolver must
// have established the loss of this specific king and its attribution.
// These are separate from accepted Reckoning credit and attack evidence.
export function strictMeasurements(raw:Bag){
 const p=alliances(raw),q=attacks(raw),k=kingAttacks(raw);
 if(p.status!=='QUALIFIED'||q.status!=='QUALIFIED'||k.status!=='QUALIFIED'||
    raw.deedEvidence.coverage?.limits?.length!==0||![p.value,q.value,k.value].every(Array.isArray))return null;
 return {alliances:p.value,attacks:q.value,kings:k.value};
}

// A purpose-specific approved reference is only a pin on an independent
// resolver's output. No declaration, client input or administrator verdict
// can supply a missing proof or override an unconfirmed recording method.
export function qualifyStrict(game:Game,chapter:HistoricalChapter,b:LinkedHistory['battles'][number],
 facts:readonly QualifiedEventEvidence[],proof:Bag):StrictTreacheryInput|null{
 const {source:s,statistics}=game;
 const data=statistics.strictMeasurements,order=chapter.order;
 if(!data||!order||chapter.state!=='READY'||chapter.sourceAuthority!==s.authorityRevision||
   s.outcome.qualification!=='OFFICIAL'||!b.settled||!b.officialMain||b.battleId!==s.battleId||b.eventId!==s.eventId||
   proof?.version!=='EX1_KING_LOSS_1'||proof.status!=='SOURCE_ADMITTED'||proof.recording!==sharedRecording(s)||
   proof.result!==b.result||!proof.incidentId||!proof.lossRevision||!proof.associationRevision||
   proof.mode!=='REGICIDE_DIPLOMACY'||!proof.modeRevision||!proof.identityRevision||
   proof.kingLost!==true||proof.individualResponsibility!==true||!time(proof.kingInstanceId)||
   !time(proof.lossAtMs)||!time(proof.lossOrdinal)||!time(statistics.scope?.observedUntilMs)||
   proof.lossAtMs>statistics.scope.observedUntilMs)return null;
 const {actor,victim}=proof;
 const slot=(id:string)=>s.roster.find(p=>p.playerId===id)?.replaySlot;
 const a=slot(actor),v=slot(victim);
 if(!a||!v||a===v||![actor,victim].every(p=>b.humans.includes(p))||
   !facts.some(f=>f.battleId===s.battleId&&f.eventId===s.eventId&&f.kind==='RECKONING_ELIMINATION'&&
    f.actorPlayerId===actor&&f.targetPlayerId===victim&&f.sourceRevision===proof.reckoningRevision))return null;
 const periods=data.alliances.filter((p:Bag)=>p.playerIds?.length===2&&p.playerIds.includes(a)&&p.playerIds.includes(v)&&
   p.break?.sourceEventId===proof.breakEventId);
 if(periods.length!==1)return null;
 const p=periods[0],r=p.break;
 if(!time(p.fromMs)||!time(r.atMs)||r.atMs-p.fromMs<600000||!Array.isArray(p.actedOn)||
   !p.actedOn.some((x:Bag)=>x.kind==='TRIBUTE'&&x.sourceEventId&&[a,v].includes(x.byPlayerId)&&
    time(x.atMs)&&x.atMs>p.fromMs&&x.atMs<r.atMs)||
   !r.sourceEventId||r.byPlayerId!==a||r.newStance!=='ENEMY'||r.otherStance!=='ALLY'||
   r.alliedAgainAtMs!==null||!time(r.operationOrdinal)||r.operationOrdinal>=proof.lossOrdinal)return null;
 const aftermath=data.attacks.filter((x:Bag)=>x.attackId===proof.aftermathId&&x.attackerPlayerId===a&&
   x.victimPlayerId===v&&time(x.operationOrdinal)&&x.operationOrdinal>r.operationOrdinal&&
   x.operationOrdinal<proof.lossOrdinal&&time(x.startedAtMs)&&x.startedAtMs>r.atMs&&
   x.startedAtMs<proof.lossAtMs&&x.attackOrders>0&&x.leftOutOrders===0&&x.unreadTargetOrders===0);
 if(!proof.aftermathId||aftermath.length!==1||!r.breaker?.attacksAfter?.includes(proof.aftermathId)||
   !data.kings.some((x:Bag)=>x.kingInstanceId===proof.kingInstanceId&&x.ownerPlayerId===v&&x.playerId===a&&
    x.attacks?.some((k:Bag)=>time(k.startedAtMs)&&k.startedAtMs>aftermath[0].startedAtMs&&
     k.startedAtMs<proof.lossAtMs&&k.orders>0)))return null;
 const revision=digest([proof,b.emperor??null,order.key]);
 return {battleId:s.battleId,eventId:s.eventId,gameId:s.gameId,sourceAuthority:s.authorityRevision,
  incidentId:proof.incidentId,incidentRevision:revision,qualifierVersion:proof.version,
  victimPlayerId:victim,responsiblePlayerId:actor,qualifiedByStrictResolver:true,
  strictProofRef:{kind:'STRICT_PROOF',id:proof.incidentId,revision,digest:digest(proof)},
  victimJudgment:'PENDING',bindingVictimJudgmentRef:null,
  strictGates:{effectiveMutualAlliance:true,unilateralRupture:true,orderedHostility:true,kingLoss:true,
    responsibility:true,associatedIncident:true,eligibleModeAndIdentity:true},
  historicalPosition:{order:'ORDERED',leagueOrderKey:order.key,gameNumber:order.game,
    recordingAtMs:proof.lossAtMs,operationOrdinal:proof.lossOrdinal}};
}
