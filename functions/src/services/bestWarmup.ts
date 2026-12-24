import {seasonIsClosed} from './seasonLock.js';
import {readEvidence} from './evidenceReader.js';
import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {POINT_UNITS,storedSeasonPoints} from '../engines/seasonPoints.js';
import {currentBoundGameOutcome,currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {BEST_WARMUP_POLICY} from '../engines/eventWarmupChallenge.js';

export {BEST_WARMUP_POLICY};
export const CHALLENGE_GOLD_COMPONENT='WARMUP_CHALLENGE_COMPLETION';

export function warmupCandidate(matchId:string,gameId:string,match:any,game:any,source:any) {
  if(match.warmupScoringPolicy!==BEST_WARMUP_POLICY||match.status!=='COMPLETED'||match.activeResultDisputeId||
     match.scoringResultRevision!==match.canonicalResult?.revision||match.canonicalResult?.sourceGameId!==gameId)return null;
  const outcome=currentOfficialGameOutcome(game,match);
  if(outcome.qualification!=='OFFICIAL'||JSON.stringify(outcome.winnerPlayerIds)!==JSON.stringify([...(match.canonicalResult.winningPlayerIds??[])].sort()))return null;
  const hash=game.activeReplayStatisticsId;
  const recorded=source?.state==='READY'&&game.replayStatisticsState==='READY'&&source.sourceHash===hash&&
    source.matchId===matchId&&source.gameId===gameId;
  // Unsupported Special formats can be scored after explicit Emperor review.
  // An existing recording binding must still be honored. This authorizes only
  // the official competitive result and never constructs a Statistics source.
  const reviewedSpecial=match.warmupChallenge?.mode==='SPECIAL'&&!game.recordingResultBinding&&
    ['ADMIN_RESOLVED','ADMIN_CORRECTED'].includes(outcome.source);
  if(!recorded&&!reviewedSpecial)return null;
  const mercenary=match.mercenary as {mercenaryPlayerId:string;formalMatchId:string}|undefined;
  const playerIds:string[]=match.participants.map((p:{playerId:string})=>p.playerId);
  const mapped:string[]=Array.isArray(source?.playerMapping)?source.playerMapping.map((p:{playerId:string})=>p.playerId):[];
  const genuine=recorded&&game.canonicalResult?.revision===match.canonicalResult.revision&&mapped.length===playerIds.length&&
    new Set(mapped).size===playerIds.length&&mapped.every(id=>playerIds.includes(id))&&
    currentBoundGameOutcome(game,match,source).qualification==='OFFICIAL';
  if(mercenary&&!genuine)return null;
  return {matchId,playerIds,winnerIds:outcome.winnerPlayerIds as string[],genuine,
    revision:match.canonicalResult.revision as number,sourceHash:(recorded?hash:`reviewed:${game.canonicalResult.revision}`) as string,
    ...(mercenary?{mercenary}:{})};
}

export function desiredChallengeGold(match:any,candidate:ReturnType<typeof warmupCandidate>) {
  const challenge=match.warmupChallenge;
  return candidate?.playerIds.includes(challenge?.chooserPlayerId)&&Number.isInteger(challenge?.completionGold)&&
    challenge.completionGold>0&&challenge.completionGold<=3?challenge.completionGold as number:0;
}

type Candidate={matchId:string;playerIds:string[];winnerIds:string[];revision:number;sourceHash:string;genuine?:boolean;
  mercenary?:{mercenaryPlayerId:string;formalMatchId:string}};
export function selectBestWarmups(candidates:Candidate[]) {
  const selected=new Map<string,{matchId:string;win:boolean;revision:number;sourceHash:string}>();
  const byMatch=new Map(candidates.map(candidate=>[candidate.matchId,candidate]));
  for(const match of [...candidates].sort((a,b)=>Number(!!a.mercenary)-Number(!!b.mercenary)||a.matchId.localeCompare(b.matchId)))for(const id of match.playerIds) {
    const win=match.winnerIds.includes(id),old=selected.get(id);
    if(match.mercenary?.mercenaryPlayerId===id){
      const formal=byMatch.get(match.mercenary.formalMatchId);
      if(!win||!formal?.genuine||formal.mercenary||!formal.playerIds.includes(id)||formal.winnerIds.includes(id))continue;
    }
    if(!old||win&&!old.win)selected.set(id,{matchId:match.matchId,win,revision:match.revision,sourceHash:match.sourceHash});
  }
  return selected;
}
/** Event-owned ledger, one participation and at most one win per player.
 * Recomputed from current accepted recordings on every relevant change. Reading
 * all candidates in one transaction prevents two simultaneous wins double paying. */
export async function reconcileBestWarmups(eventId:string) {
  return db.runTransaction(async tx=>{
    const ref=db.collection('events').doc(eventId),event=(await tx.get(ref)).data();
    if(event?.warmupPolicy?.scoringPolicy!==BEST_WARMUP_POLICY||!event.seasonId)return;
    if(await seasonIsClosed(row=>tx.get(row),event.seasonId))return;
    const [matches,ledger,selections,goldLedger]=await Promise.all([
      tx.get(db.collection('matches').where('eventId','==',eventId)),tx.get(db.collection('leaguePointLedger').where('eventId','==',eventId)),
      tx.get(ref.collection('warmupSelections')),
      tx.get(db.collection('goldLedger').where('eventId','==',eventId).where('component','==',CHALLENGE_GOLD_COMPONENT)),
    ]);
    const candidates=[];
    for(const row of matches.docs) {
      const match=row.data();
      if(match.warmupScoringPolicy!==BEST_WARMUP_POLICY||match.status!=='COMPLETED'||match.activeResultDisputeId||match.scoringResultRevision!==match.canonicalResult?.revision)continue;
      const gameId=match.canonicalResult?.sourceGameId;if(typeof gameId!=='string')continue;
      const gameRef=row.ref.collection('games').doc(gameId),game=(await tx.get(gameRef)).data();
      const hash=game?.activeReplayStatisticsId,source=typeof hash==='string'?(await readEvidence(gameRef,hash,tx)).source:null;
      const candidate=warmupCandidate(row.id,gameId,match,game,source);
      if(candidate)candidates.push(candidate);
    }
    const best=selectBestWarmups(candidates),ids=[...new Set([...best.keys(),...selections.docs.map(d=>d.id),...ledger.docs.filter(d=>d.data().eventWarmup===true).map(d=>d.data().playerId)])];
    const candidateById=new Map(candidates.map(candidate=>[candidate.matchId,candidate]));
    const goldChanges=matches.docs.flatMap(row=>{
      const match=row.data(),playerId=match.warmupChallenge?.chooserPlayerId;
      if(typeof playerId!=='string')return [];
      const entries=goldLedger.docs.filter(entry=>entry.data().matchId===row.id&&entry.data().playerId===playerId);
      const candidate=candidateById.get(row.id)??null;
      const amount=desiredChallengeGold(match,candidate)-entries.reduce((sum,entry)=>sum+Number(entry.data().amount??0),0);
      return amount?[{matchId:row.id,challengeId:match.warmupChallenge.challengeId,playerId,amount,revision:candidate?.revision??null,pass:entries.length+1}]:[];
    });
    const goldPlayers=[...new Set<string>(goldChanges.map(change=>change.playerId))];
    const [standings,balances]=await Promise.all([
      Promise.all(ids.map(id=>tx.get(db.collection('seasons').doc(event.seasonId).collection('standings').doc(id)))),
      Promise.all(goldPlayers.map(id=>tx.get(db.collection('players').doc(id)))),
    ]);
    const now=Timestamp.now();
    for(const change of goldChanges){
      const entry=db.collection('goldLedger').doc(change.matchId+'_'+CHALLENGE_GOLD_COMPONENT+'_P'+change.pass);
      tx.create(entry,{playerId:change.playerId,amount:change.amount,transactionType:'MATCH_REWARD',component:CHALLENGE_GOLD_COMPONENT,
        eventId,matchId:change.matchId,challengeId:change.challengeId,achievementId:null,sourceVersion:change.revision,
        correction:change.pass>1,reversalOfEntryId:null,idempotencyKey:entry.id,createdAt:now});
    }
    balances.forEach(balance=>{
      const delta=goldChanges.filter(change=>change.playerId===balance.id).reduce((sum,change)=>sum+change.amount,0);
      tx.update(balance.ref,{goldBalance:Number(balance.data()?.goldBalance??0)+delta,updatedAt:now});
    });
    ids.forEach((playerId,i)=>{
      const selected=best.get(playerId)??null,previous=selections.docs.find(d=>d.id===playerId)?.data(),token=createHash('sha256').update(JSON.stringify(selected)).digest('hex');
      if(previous?.token===token)return;
      const pass=Number(previous?.pass??0)+1;
      const rows=ledger.docs.filter(d=>d.data().eventWarmup===true&&d.data().playerId===playerId).map(d=>d.data());
      const points=storedSeasonPoints(matches.docs.find(d=>d.id===selected?.matchId)?.data().scoringSnapshot?.rules).warmup;
      let deltaUnits=0;
      for(const component of ['MATCH_COMPLETION','MATCH_WIN']) {
        // Clear each old source independently; rebind the desired net award to
        // the selected recording so disputes mask precisely that source.
        const nets=new Map<string,number>();
        for(const row of rows.filter(r=>r.component===component))nets.set(row.sourceMatchId,(nets.get(row.sourceMatchId)??0)+Number(row.amountUnits??0));
        if(selected&&!nets.has(selected.matchId))nets.set(selected.matchId,0);
        for(const [sourceMatchId,current] of nets) {
          const desired=selected?.matchId===sourceMatchId?(component==='MATCH_COMPLETION'?points.participation*POINT_UNITS:selected.win?points.victory*POINT_UNITS:0):0;
          const amountUnits=desired-current;if(!amountUnits)continue;
          const entry=db.collection('leaguePointLedger').doc(eventId+'_BEST_W_'+playerId+'_P'+pass+'_'+component+'_'+sourceMatchId);
          tx.create(entry,{eventId,seasonId:event.seasonId,playerId,matchId:null,sourceMatchId,eventWarmup:true,act:'WARMUP',component,amountUnits,amount:amountUnits/POINT_UNITS,sourceVersion:selected?.revision??null,idempotencyKey:entry.id,createdAt:now});deltaUnits+=amountUnits;
        }
      }
      const oldParticipation=rows.filter(r=>r.component==='MATCH_COMPLETION').reduce((n,r)=>n+Number(r.amountUnits??0),0)>0;
      const oldWin=rows.filter(r=>r.component==='MATCH_WIN').reduce((n,r)=>n+Number(r.amountUnits??0),0)>0;
      const standing=standings[i].data()??{},units=Number(standing.leaguePointUnits??Number(standing.leaguePoints??0)*POINT_UNITS)+deltaUnits;
      tx.set(standings[i].ref,{playerId,leaguePointUnits:units,leaguePoints:units/POINT_UNITS,warmupsPlayed:Number(standing.warmupsPlayed??0)+Number(!!selected)-Number(oldParticipation),warmupWins:Number(standing.warmupWins??0)+Number(!!selected?.win)-Number(oldWin),updatedAt:now},{merge:true});
      tx.set(ref.collection('warmupSelections').doc(playerId),{playerId,selected,token,pass,updatedAt:now});
    });
  });
}
