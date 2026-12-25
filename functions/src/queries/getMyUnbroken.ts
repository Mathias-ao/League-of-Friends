import {declarations,occurrencePath,readEvidence} from '../services/evidenceReader.js';
/** The Unbroken (design 14 §8.1): at least four officially decided non-FFA Game victories in a Season and no
 * non-FFA defeat in it. Game-based, so a series counts each decided Game, and independent of the
 * Battle-based Gold winning streak. One evolving campaign per Season is its Chronicle commemoration: it
 * develops while the Season runs and, after a defeat or the Season's end, keeps the final valid streak.
 * Derived on every read from current evidence, so corrections rebuild it. Owner only; default off. */
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {callableOptions} from '../config/runtime.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {currentBoundGameOutcome} from '../engines/recordingMatchFacts.js';
import {createOccurrenceComparator,standaloneBattle,type OccurrenceBattle} from '../integration/battleOccurrence.js';
import {readCurrentBattleOccurrenceInputs} from '../commands/results/battleOccurrence.js';

export const UNBROKEN_ID='AR2_EPITHET_UNBROKEN';
export const UNBROKEN_WINS=RECOGNITION.epithets.AR2_EPITHET_UNBROKEN.victories;
const MAX_SEASONS=32;
type Order='BEFORE'|'AFTER'|'UNKNOWN'|'CONFLICT';
type Comparator=(a:string,b:string)=>Order;
/** Isolated server-test boundary, never callable input. */
type Ordering=(battleIds:string[])=>Promise<Comparator>;

/** Existing Battle occurrence authority; a Battle without proof is simply unordered. */
const occurrenceOrder=(database:any):Ordering=>async battleIds=>{
  const inputs:OccurrenceBattle[]=[];
  for(const battleId of battleIds){
    try{
      inputs.push(await database.runTransaction(async(tx:any)=>{
        const input=await readCurrentBattleOccurrenceInputs(tx,battleId);
        input.occurrence=(await declarations.occurrence.checked(tx.get(database.doc(occurrencePath(battleId))),tx)).data()??null;
        return input;
      }));
    }catch(error){
      if(!(error instanceof HttpsError)||error.code!=='failed-precondition')throw error;
    }
  }
  return createOccurrenceComparator(inputs);
};

export async function readMyUnbroken(database:any,playerId:string,env:NodeJS.ProcessEnv,order:Ordering=occurrenceOrder(database)){
  if(env.AOF_UNBROKEN_V1!=='v1')throw new HttpsError('failed-precondition','The Unbroken is not available yet.');
  const activeSeasonId=(await database.collection('leagueState').doc(leagueStateDocumentId).get()).data()?.activeSeasonId;
  const seasons=(await database.collection('seasons').get()).docs;
  if(seasons.length>MAX_SEASONS)throw new HttpsError('resource-exhausted','Too many Seasons to read at once.');
  const campaigns:any[]=[];
  for(const season of seasons){
    const campaign=await readSeason(database,playerId,season.id,season.data()?.status,season.id===activeSeasonId,order);
    if(campaign)campaigns.push(campaign);
  }
  campaigns.sort((a,b)=>a.seasonId.localeCompare(b.seasonId));
  return {id:UNBROKEN_ID,name:'The Unbroken',required:UNBROKEN_WINS,
    current:campaigns.find(campaign=>campaign.active)??null,
    commemorations:campaigns.filter(campaign=>campaign.commemoration),
    // Seasons whose campaign cannot yet be settled; a commemoration may exist for none of them.
    unresolvedSeasonIds:campaigns.filter(campaign=>campaign.state==='PENDING'||campaign.state==='PENDING_ORDER').map(campaign=>campaign.seasonId as string)};
}

async function readSeason(database:any,playerId:string,seasonId:string,seasonStatus:string,active:boolean,order:Ordering){
  const matches=(await database.collection('matches').where('seasonId','==',seasonId).get()).docs;
  // Per Battle: its decided Games in play order; undecided ones are only counted.
  const battles=new Map<string,Array<'W'|'L'>>();
  let pending=0;
  for(const row of matches){
    const match=row.data();
    if(match.format==='FFA'||match.opponentKind==='AI'||match.replacementMatchId||match.warmupChallenge?.mode==='SPECIAL'||
      typeof match.eventId!=='string'&&!standaloneBattle(match)||['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(match.status)||
      !match.participants?.some((p:any)=>p.playerId===playerId))continue;
    const games=(await row.ref.collection('games').get()).docs.map((game:any)=>({ref:game.ref,data:game.data()}))
      .sort((a:any,b:any)=>(a.data.gameNumber??0)-(b.data.gameNumber??0));
    for(const {ref,data} of games){
      if(['NO_CONTEST','REMAKE','CANCELLED','VOID'].includes(data.status)||!data.players?.some((p:any)=>p.playerId===playerId))continue;
      const bound=data.recordingResultBinding?.sourceHash;
      const source=typeof bound==='string'&&bound===data.activeReplayStatisticsId?
        (await readEvidence(ref,bound)).source:null;
      const outcome=currentBoundGameOutcome(data,match,source);
      if(outcome.qualification==='OFFICIAL')
        battles.set(row.id,[...(battles.get(row.id)??[]),outcome.winnerPlayerIds.includes(playerId)?'W':'L']);
      // Something happened here that is not yet decided; an unplayed Game says nothing.
      else if(data.canonicalResult||data.activeResultDisputeId||match.activeResultDisputeId||data.activeReplayStatisticsId||
        ['COMPLETED','DISPUTED','AWAITING_CONFIRMATION'].includes(data.status))pending++;
    }
  }
  const all=[...battles.values()].flat(),wins=all.filter(game=>game==='W').length,defeated=all.includes('L');
  if(!wins&&!defeated&&!pending)return null;
  // The streak a commemoration keeps: Games won before the first defeat, which needs the proven order.
  // An unresolved Game could be an earlier defeat, so nothing is claimed while one remains.
  let streak:number|null=defeated||pending?null:wins;
  if(defeated&&!pending&&wins>=UNBROKEN_WINS){
    const ids=[...battles.keys()],compare=await order(ids);
    let total=true;
    for(let i=0;i<ids.length;i++)for(let j=0;j<i;j++){
      const relation=compare(ids[i],ids[j]);
      if(relation!=='BEFORE'&&relation!=='AFTER')total=false;
    }
    if(total)streak=ids.sort((a,b)=>compare(a,b)==='BEFORE'?-1:1).flatMap(id=>battles.get(id)!).indexOf('L');
  }
  const concluded=!active&&['COMPLETED','ARCHIVED'].includes(seasonStatus);
  // After a defeat the campaign is settled only when the streak is proven, or when even every unresolved Game
  // counted as an earlier victory could not reach the requirement.
  const state=defeated?(streak===null&&wins+pending>=UNBROKEN_WINS?'PENDING_ORDER':'ENDED'):pending?'PENDING':wins>=UNBROKEN_WINS?'EARNED':'DEVELOPING';
  const kept=typeof streak==='number'&&streak>=UNBROKEN_WINS;
  return {seasonId,active,state,wins,pendingGames:pending,
    // Active eligibility: four wins, no defeat, nothing unresolved. A defeat revokes it for the Season.
    eligible:state==='EARNED',
    commemoration:kept||state==='EARNED'&&!pending?{
      streak:defeated?streak:wins,
      status:defeated?'ENDED_BY_DEFEAT':concluded?'CONCLUDED_UNDEFEATED':'DEVELOPING'}:null};
}

export const UNBROKEN_REMEMBRANCE_VERSION='AOF_UNBROKEN_REMEMBRANCE_V1' as const;
/** The Chronicle's remembrance of The Unbroken (design 14 §8.1): the same commemoration authority as the owner read,
 * one stable entry per Season (`AR2_EPITHET_UNBROKEN:<seasonId>`), keeping the final valid streak after a defeat or
 * the Season's end. It is never a catalogue entry or a second award. A read that cannot complete reports PENDING and
 * never fails the Chronicle; null when the feature is off. */
export const REMEMBRANCE_BUDGET_MS=15_000;
export async function readUnbrokenRemembrance(database:any,playerId:string,env:NodeJS.ProcessEnv,
  read:typeof readMyUnbroken=readMyUnbroken,budgetMs=REMEMBRANCE_BUDGET_MS){
  if(env.AOF_UNBROKEN_V1!=='v1')return null;
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    // The Chronicle never waits on this read beyond its budget; an expired or failed read is Pending.
    const unbroken=await Promise.race([read(database,playerId,env),
      new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('REMEMBRANCE_BUDGET')),budgetMs);})]);
    return {version:UNBROKEN_REMEMBRANCE_VERSION,
      state:(unbroken.unresolvedSeasonIds?.length?'PENDING':'AVAILABLE') as 'AVAILABLE'|'PENDING',
      remembrances:unbroken.commemorations.filter((campaign:any)=>campaign.commemoration).map((campaign:any)=>({
        id:UNBROKEN_ID+':'+campaign.seasonId,seasonId:campaign.seasonId,streak:campaign.commemoration.streak as number|null,
        status:campaign.commemoration.status as string,active:campaign.active as boolean}))};
  }catch{
    return {version:UNBROKEN_REMEMBRANCE_VERSION,state:'PENDING' as const,remembrances:[]};
  }finally{clearTimeout(timer);}
}

export const getMyUnbroken=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return readMyUnbroken(db,actor.playerId,process.env);
});
