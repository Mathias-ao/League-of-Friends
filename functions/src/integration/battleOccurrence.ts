/** Source-current actual-play chronology. No scheduled/arrival timestamp is an occurrence witness.
 * Pure shared evidence contract for #139 and future optional private Chronicle.
 * Approval records are written only through the separate authenticated command.
 */
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {isolatedStagingProject} from '../config/stagingProject.js';
/** One exact-EU, default-OFF authority for writing AND reading actual order. */
export function battleOccurrenceEvidenceEnabled(env:NodeJS.ProcessEnv):boolean{
 return env.AOF_BATTLE_OCCURRENCE_V1==='source-v1'&&!!isolatedStagingProject(env,false);
}
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {battleGameManifest} from '../engines/battleGameManifest.js';
import {resolveSeriesResult} from '../engines/seriesResult.js';

type Bag=Record<string,any>;
export const BATTLE_OCCURRENCE_VERSION='AOF_CANONICAL_BATTLE_OCCURRENCE_1' as const;
export type OccurrenceGame={gameId:string;game:Bag;source?:{
  sourceHash:string;gameGuid:string;mappingDigest:string;provenanceDigest:string;publicationAtMs:number|null}|null};
export interface OccurrenceBattle {
 battleId:string;match:Bag;event:Bag|null;plan:Bag|null;planId:string|null;
 games:OccurrenceGame[];occurrence?:Bag|null;
 /** The War Room contract that names a standalone Battle; it stands where an Event Battle has its Event. */
 contract?:Bag|null;
}
export type GameBounds={gameId:string;notBeforeMs:number;notAfterMs:number};
export type ReviewedPrecedence={battleId:string;sourceBinding:string;revision:number};
export type VerifiedOccurrence={battleId:string;binding:string;revision:number;
 startMs:number;endMs:number;bounds:GameBounds[];precedes:ReviewedPrecedence[]};
const id=(v:any):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
const ms=(v:any)=>Number.isSafeInteger(v)&&v>0;
const sorted=(a:string[])=>[...a].sort();
const equal=(a:any,b:any)=>bindingDigest(a)===bindingDigest(b);
/** A War Room Battle belongs to no Event; its challenge is its one equivalent occasion. */
export const standaloneBattle=(m:any):boolean=>!!m&&m.eventId==null&&id(m.warRoomContractId);
export const occasionId=(m:any):any=>standaloneBattle(m)?m.warRoomContractId:m?.eventId;
/** The only part of a contract that bears on its Battle's source; correspondence, fee and status do not. */
export const contractIdentity=(contract:Bag|null|undefined)=>contract?{matchId:contract.matchId??null,
 issuerPlayerId:contract.issuerPlayerId??null,opponentPlayerId:contract.opponentPlayerId??null}:null;
/** Identity only. A later invalidated contract still leaves a genuine Battle with its own history. */
export function contractNamesBattle(battleId:string,m:Bag,contract:Bag|null|undefined):boolean{
 return standaloneBattle(m)&&contract?.matchId===battleId&&Array.isArray(m.participants)&&m.participants.length===2&&
  equal(sorted(m.participants.map((p:Bag)=>p.playerId)),sorted([contract!.issuerPlayerId,contract!.opponentPlayerId]));
}
/** Only a trusted immutable READY source's own server-created receipt
 * qualifies as an upper bound for play. Ordinary AUTO writes uploadedAt on
 * the READY source; reviewed native publication writes publication.publishedAt.
 * Candidate/journal timestamps, result times and raw replay headers are never
 * substituted. Missing or unrecognised receipts remain null. */
export function sourceBoundReadyReceiptMillis(source:Bag|null|undefined,
 matchId:string,gameId:string,sourceHash:string):number|null{
 if(source?.state!=='READY'||source.matchId!==matchId||
    source.gameId!==gameId||source.sourceHash!==sourceHash||
    !/^[a-f0-9]{64}$/.test(sourceHash))return null;
 const trusted=(value:any):number|null=>{
  try{const n=value?.toMillis?.();return Number.isSafeInteger(n)&&n>0?n:null;}
  catch{return null;}
 };
 const ordinary=source.ordinaryUploadVersion==='AOF_NATIVE_PLAYER_UPLOAD_V1'
   ?trusted(source.uploadedAt):null;
 const reviewed=source.publication?.version&&source.publication?.publicationId
   ?trusted(source.publication.publishedAt):null;
 const known=[ordinary,reviewed].filter((n):n is number=>n!==null);
 return known.length?Math.min(...known):null;
}

const list=(v:any)=>Array.isArray(v)&&v.every(id)&&new Set(v).size===v.length;
export function canonicalOccurrenceGames(b:OccurrenceBattle):OccurrenceGame[]|null{
 const m=b.match,e=b.event;
 const standalone=standaloneBattle(m);
 if(!id(b.battleId)||!m||!id(m.seasonId)||
  (standalone?!contractNamesBattle(b.battleId,m,b.contract):!e||!id(m.eventId)||e.seasonId!==m.seasonId)||
  m.opponentKind==='AI'||m.replacementMatchId||m.activeResultDisputeId||m.status!=='COMPLETED'||
  !Array.isArray(m.participants)||m.participants.length<2||m.participants.length>8||
  m.participants.some((p:Bag)=>!id(p?.playerId))||
  new Set(m.participants.map((p:Bag)=>p.playerId)).size!==m.participants.length)return null;
 const isWarmup=m.scoringSnapshot?.rules?.act==='WARMUP';
 // An Event may legitimately have warmups before any MAIN plan has been
 // approved, or MAINs before optional warmups exist. Missing *other-class*
 // registration is an empty list, not a fabricated plan requirement.
 if(!standalone){
 if(!list(e!.officialMatchIds??[])||!list(e!.warmupMatchIds??[]))return null;
 const membership=[e!.officialMatchIds??[],e!.warmupMatchIds??[]]
  .filter((a:any)=>a.includes(b.battleId));
 if(membership.length!==1||Boolean(e!.warmupMatchIds?.includes(b.battleId))!==isWarmup)return null;
 if(!isWarmup&&(m.sourceMatchPlanId!==b.planId||e!.approvedMatchPlanId!==b.planId||
  e!.matchPlanStatus!=='APPROVED'||b.plan?.status!=='APPROVED'||
  !list(b.plan?.officialMatchIds)||!equal(e!.officialMatchIds,b.plan!.officialMatchIds)||
  !Array.isArray(b.plan?.matches)||b.plan!.matches.length!==b.plan!.officialMatchIds.length||
  !Number.isSafeInteger(m.matchNumber)||m.matchNumber<1||
  b.plan!.officialMatchIds[m.matchNumber-1]!==b.battleId))return null;
 }
 if(!Array.isArray(b.games)||!b.games.length||new Set(b.games.map(g=>g.gameId)).size!==b.games.length)return null;
 const manifest=battleGameManifest(m,b.games.map(g=>({...g.game,gameId:g.gameId} as any)));
 if(!manifest.gameManifestComplete)return null;
 const needed=b.games.filter(g=>manifest.knownGameIds.includes(g.gameId)).sort((a,b)=>a.game.gameNumber-b.game.gameNumber);
 if(needed.length!==manifest.knownGameIds.length||needed.some((g,i)=>g.game.gameNumber!==i+1||
  g.game.status!=='COMPLETED'||g.game.activeResultDisputeId||
  currentOfficialGameOutcome(g.game,m).qualification!=='OFFICIAL'||!g.source||
  !/^[a-f0-9]{64}$/.test(g.source.sourceHash)||g.game.activeReplayStatisticsId!==g.source.sourceHash||
  typeof g.source.gameGuid!=='string'||!g.source.gameGuid||
  typeof g.source.mappingDigest!=='string'||!g.source.mappingDigest||
  !/^[a-f0-9]{64}$/.test(g.source.provenanceDigest??'')||
  !Array.isArray(g.game.players)||!equal(sorted(g.game.players.map((p:Bag)=>p.playerId)),sorted(m.participants.map((p:Bag)=>p.playerId)))))return null;
 if(m.seriesRule?.maxGames===1&&m.canonicalResult?.winningPlayerIds&&
  !equal(sorted(m.canonicalResult.winningPlayerIds),
    sorted(currentOfficialGameOutcome(needed[0].game,m).winnerPlayerIds)))return null;
 if(m.seriesRule?.maxGames>1){
  try{const winner=resolveSeriesResult(b.games.map(g=>({...g.game,gameId:g.gameId} as any)),m.seriesRule,m.participants);
    if(!m.canonicalResult||!equal(winner.seriesGameRevisions,m.canonicalResult.seriesGameRevisions)||
      winner.sourceGameId!==m.canonicalResult.sourceGameId||
      !equal(sorted(winner.result.winningPlayerIds),sorted(m.canonicalResult.winningPlayerIds)))return null;
  }catch{return null;}
 }else if(m.seriesRule?.maxGames!==1||needed.length!==1)return null;
 return needed;
}
/** Stable current authority: subject IDs, native Game identity, accepted result and roster,
 * independent of Firestore document IDs' lexical order or submission times. */
export function occurrenceSourceBinding(b:OccurrenceBattle):string|null{
 const needed=canonicalOccurrenceGames(b);if(!needed)return null;
 return bindingDigest([BATTLE_OCCURRENCE_VERSION,b.battleId,b.match.eventId,b.match.seasonId,
  b.match.format,b.match.seriesRule,b.match.scoringSnapshot?.rules?.act,
  sorted(b.match.participants.map((p:Bag)=>p.playerId)),b.match.canonicalResult??null,
  b.planId,b.event?.approvedMatchPlanId??null,
  needed.map(g=>[g.gameId,g.game.gameNumber,g.game.canonicalResult,g.game.players,
    g.source!.sourceHash,g.source!.gameGuid,g.source!.mappingDigest,g.source!.provenanceDigest,
    g.source!.publicationAtMs]),
  // Appended only when present, so existing Event approvals keep their binding.
  ...(standaloneBattle(b.match)?[b.match.warRoomContractId]:[])]);
}
/** Presence, approval and binding all fail closed. A receipt is only an upper bound;
 * the stored lower bound must have been independently attested/reviewed. */
export function verifiedOccurrence(b:OccurrenceBattle):VerifiedOccurrence|null{
 const binding=occurrenceSourceBinding(b),o=b.occurrence;
 if(!binding||!o||o.version!==BATTLE_OCCURRENCE_VERSION||o.status!=='APPROVED'||
  o.battleId!==b.battleId||o.sourceBinding!==binding||
  !Number.isSafeInteger(o.revision)||o.revision<1||!Array.isArray(o.bounds))return null;
 const needed=canonicalOccurrenceGames(b)!;
 if(o.bounds.length!==needed.length||o.proof?.kind!=='MUTUAL_PARTICIPANTS'&&o.proof?.kind!=='ADMIN_REVIEWED')return null;
 const bounds:GameBounds[]=[];
 for(let i=0;i<needed.length;i++){
  const g=needed[i],p=o.bounds[i];
  if(p?.gameId!==g.gameId||!ms(p.notBeforeMs)||!ms(p.notAfterMs)||p.notBeforeMs>=p.notAfterMs||
    (o.proof.kind==='MUTUAL_PARTICIPANTS'&&g.source!.publicationAtMs===null)||
    g.source!.publicationAtMs!==null&&ms(g.source!.publicationAtMs)&&p.notAfterMs>g.source!.publicationAtMs!)return null;
  if(i&&bounds[i-1].notAfterMs>=p.notBeforeMs)return null;
  bounds.push({gameId:g.gameId,notBeforeMs:p.notBeforeMs,notAfterMs:p.notAfterMs});
 }
 if(!Array.isArray(o.precedes)||o.precedes.some((v:any)=>!v||!id(v.battleId)||
  v.battleId===b.battleId||!/^[a-f0-9]{64}$/.test(v.sourceBinding??'')||
  !Number.isSafeInteger(v.revision)||v.revision<1)||
  new Set(o.precedes.map((v:any)=>v.battleId)).size!==o.precedes.length)return null;
 return {battleId:b.battleId,binding,revision:o.revision,startMs:bounds[0].notBeforeMs,
  endMs:bounds.at(-1)!.notAfterMs,bounds,precedes:o.precedes.map((v:any)=>({
    battleId:v.battleId,sourceBinding:v.sourceBinding,revision:v.revision}))};
}
export type OccurrenceComparison='BEFORE'|'AFTER'|'UNKNOWN'|'CONFLICT';
/** Transitive strict proof, including attested before edges. No total ranking is stored.
 * Inconsistent intervals, cycles and equal boundaries are deliberately not sorted. */
export function compareOccurrence(a:string,b:string,all:OccurrenceBattle[]):OccurrenceComparison{
 return createOccurrenceComparator(all)(a,b);
}

/** Batch readers reuse the same proof graph for their comparisons. */
export function createOccurrenceComparator(all:readonly OccurrenceBattle[]){
 const proven=new Map(all.map(x=>[x.battleId,verifiedOccurrence(x)]));
 const ids=[...proven.keys()].filter(k=>proven.get(k));
 const edges=new Map(ids.map(k=>[k,new Set<string>()]));
 for(const x of ids)for(const y of ids){
  if(x===y)continue;
  const l=proven.get(x)!,r=proven.get(y)!;
  if(l.endMs<r.startMs)edges.get(x)!.add(y);
 }
 for(const x of ids)for(const edge of proven.get(x)!.precedes){
  const y=edge.battleId,target=proven.get(y);
  // A predecessor proof is never carried across a corrected/reapproved target.
  if(!target||target.binding!==edge.sourceBinding||target.revision!==edge.revision)continue;
  edges.get(x)!.add(y);
 }
 // A transitive path through a contradictory SCC is not an
 // independent play-order proof. Remove only contaminated components:
 // unrelated conflicts must never veto a separately sound comparison.
 let serial=0;
 const discovered=new Map<string,number>(),low=new Map<string,number>();
 const stack:string[]=[],live=new Set<string>(),contaminated=new Set<string>();
 const visit=(id:string)=>{
  discovered.set(id,serial);low.set(id,serial);serial++;stack.push(id);live.add(id);
  for(const next of edges.get(id)??[]){
   if(!discovered.has(next)){visit(next);low.set(id,Math.min(low.get(id)!,low.get(next)!));}
   else if(live.has(next))low.set(id,Math.min(low.get(id)!,discovered.get(next)!));
  }
  if(low.get(id)===discovered.get(id)){
   const component:string[]=[];let node:string;
   do{node=stack.pop()!;live.delete(node);component.push(node);}while(node!==id);
   if(component.length>1||edges.get(id)?.has(id))
    for(const member of component)contaminated.add(member);
  }
 };
 for(const id of ids)if(!discovered.has(id))visit(id);
 const reach=(from:string,to:string)=>{
  const seen=new Set<string>(),queue=[from];
  while(queue.length){const head=queue.shift()!;for(const next of edges.get(head)??[]){
    if(contaminated.has(next))continue;
    if(next===to)return true;if(!seen.has(next)){seen.add(next);queue.push(next);}
  }}return false;
 };
 return (a:string,b:string):OccurrenceComparison=>{
  if(a===b||!proven.get(a)||!proven.get(b))return 'UNKNOWN';
  if(contaminated.has(a)||contaminated.has(b))return 'CONFLICT';
  const ab=reach(a,b),ba=reach(b,a);
  return ab&&ba?'CONFLICT':ab?'BEFORE':ba?'AFTER':'UNKNOWN';
 };
}
/** The third *consecutive* distinct official canonical 1v1 Battle loss to the same counterpart (design 11
 * Q01), never an offer. A verified win against that counterpart ends a run; the next loss starts a new one,
 * and a further loss in an uninterrupted run is not another third. Missing source/result/relative order is
 * not evidence of a non-loss, and an unplaced win could sit inside a run, so it also keeps the claim closed. */
export function qualifyThreeBattleLosses(battles:OccurrenceBattle[],respondentPlayerId:string){
  type Loss={battleId:string;opponentPlayerId:string;sourceBinding:string;gameKeys:string[];occurrenceDigest:string};
 const losses:Loss[]=[],wins:Loss[]=[],possible=new Map<string,Set<string>>();
 // Caller must supply a complete authenticated current cohort. A repeated
 // Battle or GUID in respondent-relevant 1v1 evidence cannot become another
 // independent loss. Duplicates wholly outside the respondent's cohort cannot
 // veto unrelated proven history.
 if(new Set(battles.map(b=>b.battleId)).size!==battles.length)return [];
 const owners=new Map<string,string>(),duplicateBattles=new Set<string>();
 for(const b of battles){
  if(!b.match?.participants?.some((p:Bag)=>p.playerId===respondentPlayerId)||
    b.match?.format!=='ONE_V_ONE')continue;
  for(const g of b.games)if(g.source?.gameGuid){
   const old=owners.get(g.source.gameGuid);
   if(old&&old!==b.battleId){duplicateBattles.add(old);duplicateBattles.add(b.battleId);}
   else owners.set(g.source.gameGuid,b.battleId);
  }
 }
 for(const b of battles){
  if(!b.match?.participants?.some((p:Bag)=>p.playerId===respondentPlayerId))continue;
  const players=b.match.participants;
  if(b.match.format!=='ONE_V_ONE'||!Array.isArray(players)||players.length!==2)continue;
  const opponent=players.find((p:Bag)=>p.playerId!==respondentPlayerId)?.playerId;
  if(!id(opponent))continue;
  // Officially void, cancelled, AI or replaced matches cannot be a Battle
  // loss. They are not an "unknown earlier defeat" veto.
  if(['VOID','CANCELLED','REPLACED'].includes(b.match.status)||
     b.match.replacementMatchId||b.match.opponentKind==='AI')continue;
  const uncertain=()=>{const set=possible.get(opponent)??new Set<string>();set.add(b.battleId);possible.set(opponent,set);};
  if(duplicateBattles.has(b.battleId)){uncertain();continue;}
  const needed=canonicalOccurrenceGames(b),binding=occurrenceSourceBinding(b);
  if(!needed||!binding){uncertain();continue;}
  const winners=b.match.seriesRule.maxGames===1?
    currentOfficialGameOutcome(needed[0].game,b.match).winnerPlayerIds:
    b.match.canonicalResult?.winningPlayerIds;
  if(!Array.isArray(winners)||winners.length!==1){uncertain();continue;}
  const occ=verifiedOccurrence(b);
  if(!occ){uncertain();continue;}
  const row={battleId:b.battleId,opponentPlayerId:opponent,sourceBinding:binding,
    gameKeys:needed.map(g=>g.gameId+':'+g.source!.sourceHash+':'+g.source!.gameGuid),
    occurrenceDigest:bindingDigest([occ.binding,occ.revision,occ.bounds,occ.precedes])};
  if(winners[0]===respondentPlayerId){wins.push(row);continue;}
  if(winners[0]===opponent)losses.push({battleId:b.battleId,opponentPlayerId:opponent,
    sourceBinding:binding,gameKeys:needed.map(g=>g.gameId+':'+g.source!.sourceHash+':'+g.source!.gameGuid),
    occurrenceDigest:bindingDigest([occ.binding,occ.revision,occ.bounds,occ.precedes])});
 }
 const results:Array<{respondentPlayerId:string;opponentPlayerId:string;anchorBattleId:string;
  witnessBattleIds:string[];qualification:'THIRD_LOSS_SOURCE_QUALIFIED';revision:string}>=[];
 for(const opponent of new Set(losses.map(l=>l.opponentPlayerId))){
  const mine=losses.filter(l=>l.opponentPlayerId===opponent),contests=[...mine,...wins.filter(w=>w.opponentPlayerId===opponent)];
  if(mine.length<3||(possible.get(opponent)?.size??0)>0)continue;
  // An anchor is a loss that ends exactly three uninterrupted losses. Everything before it must be placed
  // in a total order; later Battles need only be AFTER it, so overlapping later ones invent no history.
  for(const anchor of mine){
   const before:Loss[]=[],after:Loss[]=[];
   let unresolved=false;
   for(const other of contests){
    if(other.battleId===anchor.battleId)continue;
    const relation=compareOccurrence(other.battleId,anchor.battleId,battles);
    if(relation==='BEFORE')before.push(other);
    else if(relation==='AFTER')after.push(other);
    else unresolved=true;
   }
   if(unresolved||before.length<2)continue;
   for(let i=0;i<before.length&&!unresolved;i++)for(let j=0;j<i;j++){
    const order=compareOccurrence(before[i].battleId,before[j].battleId,battles);
    if(order!=='BEFORE'&&order!=='AFTER'){unresolved=true;break;}
   }
   if(unresolved)continue;
   const ordered=before.sort((a,b)=>compareOccurrence(a.battleId,b.battleId,battles)==='BEFORE'?-1:1);
   const lost=new Set(mine.map(l=>l.battleId));
   let run=1;
   for(let i=ordered.length-1;i>=0&&lost.has(ordered[i].battleId);i--)run++;
   if(run!==3)continue;
   const trio=[...ordered.slice(-2),anchor];
   const ending=ordered[ordered.length-3];
   // Bind the run, the win that began it, and the Battles after it, so a later correction is noticed.
   results.push({respondentPlayerId,opponentPlayerId:opponent,anchorBattleId:anchor.battleId,
    witnessBattleIds:trio.map(l=>l.battleId),qualification:'THIRD_LOSS_SOURCE_QUALIFIED',
    revision:bindingDigest([BATTLE_OCCURRENCE_VERSION,respondentPlayerId,opponent,
      trio.map(l=>[l.battleId,l.sourceBinding,l.gameKeys,l.occurrenceDigest]),
      ending?[ending.battleId,ending.sourceBinding,ending.occurrenceDigest]:null,
      after.map(l=>[l.battleId,l.sourceBinding,l.occurrenceDigest]).sort((a,b)=>a[0].localeCompare(b[0]))])});
  }
 }
 return results.sort((a,b)=>a.anchorBattleId.localeCompare(b.anchorBattleId));
}
