import {readEvidence} from '../services/evidenceReader.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {battleGameManifest} from '../engines/battleGameManifest.js';
import {resolveSeriesResult} from '../engines/seriesResult.js';
import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {HttpsError} from 'firebase-functions/v2/https';

type Bag=Record<string,any>;
export interface SeasonCompetitionRecord {wins:number;losses:number}
type MatchSnapshot={id:string;data:()=>Bag;ref:FirebaseFirestore.DocumentReference};
const same=(left:unknown,right:unknown)=>JSON.stringify(left)===JSON.stringify(right);

type Outcome={participants:string[];winners:Set<string>};
/** Competition W–L counts canonical Battles, independently of which warm-up
 * earns points. Reuse current official-result/series authority; never infer a
 * result from the point ledger, recording claim or cached statistics totals.
 * The Battles must come from the same transaction, whose snapshot the Games and recordings share.
 * `counted` collects the Battles that counted.
 */
export async function competitionRecords(tx:Transaction,matches:readonly MatchSnapshot[],counted?:Set<string>):Promise<Map<string,SeasonCompetitionRecord>>{
  const records=new Map<string,SeasonCompetitionRecord>();
  // Several Battles at a time, counted in their own order.
  for(let i=0;i<matches.length;i+=16)
    for(const [at,outcome] of (await Promise.all(matches.slice(i,i+16).map(match=>countedOutcome(tx,match)))).entries()){
      if(!outcome)continue;
      counted?.add(matches[i+at].id);
      for(const playerId of outcome.participants){
        const current=records.get(playerId)??{wins:0,losses:0};
        if(outcome.winners.has(playerId))current.wins++;else current.losses++;
        records.set(playerId,current);
      }
    }
  return records;
}

/** For Battles read outside a transaction: W–L is tied to the same Match revisions the caller used for points. */
export async function readSeasonCompetitionRecords(matches:MatchSnapshot[]):Promise<Map<string,SeasonCompetitionRecord>>{
  return db.runTransaction(async tx=>{
    const current=await Promise.all(matches.map(match=>tx.get(match.ref)));
    if(current.some((row,i)=>bindingDigest(row.data()??null)!==bindingDigest(matches[i].data())))
      throw new HttpsError('aborted','Season results changed during the read. Retry.');
    return competitionRecords(tx,matches);
  });
}

async function countedOutcome(tx:Transaction,snapshot:MatchSnapshot):Promise<Outcome|null>{
    const match=snapshot.data();
    if(match.status!=='COMPLETED'||match.activeResultDisputeId||
      match.context?.affectsSeasonStats!==true||match.opponentKind==='AI'||match.aiOpponent)return null;
    const aggregate=currentOfficialGameOutcome({status:'COMPLETED',players:match.participants,
      canonicalResult:match.canonicalResult},match);
    if(aggregate.qualification!=='OFFICIAL')return null;

    const gamesSnapshot=await tx.get(snapshot.ref.collection('games'));
    const games=gamesSnapshot.docs.map(doc=>({gameId:doc.id,...doc.data()} as Bag));
    let used:Bag[];
    if((match.seriesRule?.maxGames??1)>1){
      const manifest=battleGameManifest(match,games as any);
      if(!manifest.gameManifestComplete)return null;
      let resolved;
      try{resolved=resolveSeriesResult(games as any,match.seriesRule,match.participants);}
      catch{return null;}
      const revisions=Object.entries(resolved.seriesGameRevisions).sort(([a],[b])=>a.localeCompare(b));
      if(resolved.sourceGameId!==match.canonicalResult.sourceGameId||
        !same(revisions,Object.entries(match.canonicalResult.seriesGameRevisions??{}).sort(([a],[b])=>a.localeCompare(b)))||
        !same([...resolved.result.winningPlayerIds].sort(),aggregate.winnerPlayerIds))return null;
      used=games.filter(game=>Object.hasOwn(resolved.seriesGameRevisions,game.gameId));
    }else{
      const sourceId=match.canonicalResult.sourceGameId;
      // Preserve historical canonical/manual Match-only results. A named
      // missing Game or recording-bound result cannot use this compatibility.
      if(!sourceId&&games.length===0&&match.canonicalResult.source!=='RECORDING_VERIFIED')used=[];
      else{
        const game=games.find(g=>g.gameId===sourceId);
        if(!game||game.canonicalResult?.revision!==match.canonicalResult.revision||
          !same([...(game.canonicalResult?.winningPlayerIds??[])].sort(),aggregate.winnerPlayerIds))return null;
        used=[game];
      }
    }
    for(const game of used){
      if(currentOfficialGameOutcome(game,match).qualification!=='OFFICIAL')return null;
      if(game.recordingResultBinding||game.canonicalResult?.source==='RECORDING_VERIFIED'){
        const hash=game.recordingResultBinding?.sourceHash;
        if(typeof hash!=='string'||!hash||hash!==game.activeReplayStatisticsId)return null;
        const source=(await readEvidence(snapshot.ref.collection('games').doc(game.gameId),hash,tx)).source;
        const ids=Array.isArray(source?.playerMapping)?source.playerMapping.map((p:Bag)=>p.playerId):[];
        if(source?.state!=='READY'||game.replayStatisticsState!=='READY'||
          !Number.isSafeInteger(game.replayStatisticsRevision)||game.replayStatisticsRevision<1||
          source.replayStatisticsRevision!==game.replayStatisticsRevision||
          source.sourceHash!==hash||source.matchId!==snapshot.id||source.gameId!==game.gameId||
          ids.length!==match.participants.length||new Set(ids).size!==ids.length||
          ids.some((id:string)=>!match.participants.some((p:Bag)=>p.playerId===id)))return null;
      }
    }
    return {participants:match.participants.map((p:Bag)=>p.playerId),winners:new Set<string>(aggregate.winnerPlayerIds)};
}
