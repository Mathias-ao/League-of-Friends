import {declarations,readEvidence} from './evidenceReader.js';
import {Timestamp,type Transaction,type DocumentSnapshot} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {eventEconomyDigest,eventGoldSlotKey, proposeOrdinaryWarmupAwards, quoteOrdinaryWarmup,
  type CompetitiveWarmupTerms,type ProposedEventGold,type RatingForBounty} from '../engines/eventEconomy.js';
import {loadEventEconomyBalance, verifyEventEconomyBalanceSnapshot} from '../engines/eventEconomyBalance.js';
import {planEventGoldReconciliation,type EventGoldLedgerEntry,type EventGoldRevision} from '../engines/eventGoldReconciliation.js';
import {verifiedFFAPlacements} from '../engines/ffaPlacements.js';
import {eliminationGoldAwards,mainBattleGoldAwards,mainBattleGoldTerms,multiplayerWarmupAwards,placementGoldAwards,placementGoldPolicy,verifiedGoldPlaces,
  type MainBattleGoldTerms} from '../engines/operationalEventGold.js';
import {committedPowerRatingBinding} from '../engines/powerRatingBinding.js';
import {currentBoundGameOutcome,currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';
import {readFinalReckoning} from './reckoningAuthority.js';
import {reviewedByeAwards} from './warmupBye.js';

type DocumentData=FirebaseFirestore.DocumentData;
export type OperationalTerms={kind:'ORDINARY_WARMUP';policyFingerprint:string;agreement:CompetitiveWarmupTerms}
  |{kind:'MAIN_BATTLE'|'MULTIPLAYER_WARMUP';policyFingerprint:string;agreement:MainBattleGoldTerms};

export function releasedEventEconomyBalance(seasonId: string){
  // A separately authorized runtime release selects a Season and the exact
  // validated policy. Existing Events never acquire a policy retroactively.
  if(process.env.AOF_EVENT_GOLD_SEASON!==seasonId||!process.env.AOF_EVENT_GOLD_FINGERPRINT)return null;
  const balance=loadEventEconomyBalance();
  if(balance.fingerprint!==process.env.AOF_EVENT_GOLD_FINGERPRINT)throw new Error('Configured Event economy release fingerprint does not match the balance file.');
  return balance;
}

function permitsSettlement(seasonId:unknown,fingerprint:string):boolean {
  if(typeof seasonId!=='string'||seasonId!==process.env.AOF_EVENT_GOLD_SEASON)return false;
  const approved=(process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS??'').split(',').map(value=>value.trim());
  return approved.every(value=>/^[a-f0-9]{64}$/.test(value))&&approved.includes(fingerprint);
}

const legacyGoldComponents=new Set(['MATCH_COMPLETION','MATCH_WIN','WARMUP_CHALLENGE_COMPLETION']);
const competingWarmupComponents=new Set(['WARMUP_COMPLETION','WARMUP_VICTORY','IMPERIAL_PARTICIPATION','STREAK_BREAK','BYE','WARMUP_PLACEMENT']);

export function excludeOverlappingLegacyWarmupGold(desired:readonly ProposedEventGold[],legacyRows:readonly DocumentData[],
  warmupIds:ReadonlySet<string>):ProposedEventGold[]{
  const entitlements=new Map<string,Map<string,number>>();
  for(const row of legacyRows){
    if(row.transactionType!=='MATCH_REWARD'||!legacyGoldComponents.has(row.component)||
      typeof row.matchId!=='string'||typeof row.playerId!=='string'||
      (!warmupIds.has(row.matchId)&&row.component!=='WARMUP_CHALLENGE_COMPLETION'))continue;
    if(typeof row.amount!=='number'||!Number.isFinite(row.amount))throw new Error('Unverifiable historical Warmup Gold.');
    const rewards=entitlements.get(row.playerId)??new Map<string,number>();
    const slot=JSON.stringify([row.matchId,row.component]);
    rewards.set(slot,(rewards.get(slot)??0)+row.amount);
    entitlements.set(row.playerId,rewards);
  }
  return desired.filter(award=>!competingWarmupComponents.has(award.component)||
    ![...(entitlements.get(award.playerId)?.values()??[])].some(amount=>amount>0));
}

export const ZERO_EVENT_BATTLE_GOLD={attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}};

function ratingSnapshot(playerId:string,league:DocumentData|undefined, player:DocumentData|undefined, generation:string):RatingForBounty|null {
  const projection=league?.powerRatingProjection;
  if(!projection?.generation||!player||!Number.isFinite(player.currentPowerRating)||
    !Number.isSafeInteger(player.powerRatingGames)||player.powerRatingGames<1||
    typeof player.provisionalRating!=='boolean'||projection.playerBindings?.[playerId]!==committedPowerRatingBinding(
      generation,playerId,player.currentPowerRating,player.powerRatingGames,player.provisionalRating)||
    player.powerRatingAlgorithmVersion!==projection.powerRatingAlgorithmVersion||
    player.powerRatingProfileId!==projection.powerRatingProfileId||player.powerRatingProfileVersion!==projection.powerRatingProfileVersion)return null;
  return {generation,value:player.currentPowerRating,provisional:player.provisionalRating};
}

function ratingGeneration(league:DocumentData|undefined){
  return league?.powerRatingProjection?.generation??eventEconomyDigest(['NO_COMMITTED_RATING_GENERATION']);
}

export function operationalWarmupTerms(input:{
  eventId:string; matchId:string; pairingId:string; emperorId:string|null; event:DocumentData;
  league:DocumentData|undefined; ids:[string,string]; players:readonly DocumentData[];
}):Extract<OperationalTerms,{kind:'ORDINARY_WARMUP'}>|null {
  if(!input.event.eventEconomyBalance)return null;
  const balance=verifyEventEconomyBalanceSnapshot(input.event.eventEconomyBalance),generation=ratingGeneration(input.league);
  const players=input.ids.map((playerId,index)=>({playerId,rating:ratingSnapshot(playerId,input.league,input.players[index],generation)})) as
    [{playerId:string;rating:RatingForBounty|null},{playerId:string;rating:RatingForBounty|null}];
  return {kind:'ORDINARY_WARMUP',policyFingerprint:balance.fingerprint,agreement:quoteOrdinaryWarmup({
    eventId:input.eventId,matchId:input.matchId,pairingRevision:input.pairingId,ratingGeneration:generation,
    emperorPlayerId:input.emperorId,players,policy:balance.policy,
  })};
}

export function operationalMainTerms(input:{
  eventId:string; matchId:string; format:string; emperorId:string|null; event:DocumentData; league:DocumentData|undefined;
  ids:string[]; players:ReadonlyMap<string,DocumentData>;
},kind:'MAIN_BATTLE'|'MULTIPLAYER_WARMUP'='MAIN_BATTLE'):OperationalTerms|null {
  if(!input.event.eventEconomyBalance)return null;
  const balance=verifyEventEconomyBalanceSnapshot(input.event.eventEconomyBalance),generation=ratingGeneration(input.league);
  if(kind==='MULTIPLAYER_WARMUP'&&!balance.finalEventRewards)return null;
  return {kind,policyFingerprint:balance.fingerprint,agreement:mainBattleGoldTerms({
    eventId:input.eventId,matchId:input.matchId,format:input.format,emperorPlayerId:input.emperorId,ratingGeneration:generation,balance,
    players:input.ids.map(playerId=>({playerId,rating:ratingSnapshot(playerId,input.league,input.players.get(playerId),generation)})),
  })};
}

export async function currentGoldAuthority(tx:Transaction,row:DocumentSnapshot,match:DocumentData) {
  const games=await tx.get(row.ref.collection('games'));
  const handles=await Promise.all(games.docs.map(async doc=>{
    const game=doc.data();
    const hash=game.activeReplayStatisticsId;
    const source=typeof hash==='string'?(await readEvidence(doc.ref,hash,tx)).source:null;
    const authenticSource=source?.state==='READY'&&game.replayStatisticsState==='READY'&&game.activeReplayStatisticsId===source?.sourceHash&&
      source?.matchId===row.id&&source?.gameId===doc.id?source:null;
    return {gameId:doc.id,game,outcome:currentBoundGameOutcome(game,match,authenticSource),
      placements:authenticSource?.qualifiedFFAPlacements,hash:authenticSource?.sourceHash,playerIds:authenticSource?.playerMapping?.map((p:{playerId:string})=>p.playerId)??[]};
  }));
  const winnerIds=currentOfficialBattleWinners(match,handles);
  if(!winnerIds?.length)return null;
  const participants:string[]=match.participants.map((p:{playerId:string})=>p.playerId);
  const admitted=Object.keys(match.canonicalResult.seriesGameRevisions??{[match.canonicalResult.sourceGameId]:match.canonicalResult.revision});
  const evidence=handles.filter(item=>admitted.includes(item.gameId)&&item.outcome.qualification==='OFFICIAL'&&item.hash&&
    item.playerIds.length===participants.length&&new Set(item.playerIds).size===participants.length&&
    item.playerIds.every((id:string)=>participants.includes(id)));
  // The same binding as Season Points: the deciding Game, its active recording and the current result revision.
  const {sourceGameId,revision}=match.canonicalResult;
  const deciding=evidence.find(item=>item.gameId===sourceGameId&&item.game.canonicalResult?.revision===revision);
  const binding=deciding&&{policy:placementGoldPolicy(match),
    sourceStatisticsId:deciding.hash!,replaySha256:deciding.hash!,rosterIds:participants,winnerIds,resultRevision:revision};
  const places=binding?verifiedGoldPlaces(deciding.placements,binding):[];
  const placements=binding?verifiedFFAPlacements(deciding.placements,binding):null;
  return {winnerIds,participants,places,placements,rosterIds:participants,sourceRevision:eventEconomyDigest([row.id,match.canonicalResult.revision,winnerIds,
    evidence.map(item=>[item.gameId,item.hash]).sort()]),replayHash:evidence[0]?.hash??null,
    genuineParticipants:evidence.length?participants:[],format:match.format as string};
}

/** Rebuild the Event's complete desired awards under one transaction. The digest
 * receipt, immutable ledger rows and existing wallet update together. */
export async function reconcileOperationalEventGold(eventId:string) {
  if(!process.env.AOF_EVENT_GOLD_SEASON||!process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS)return;
  return db.runTransaction(async tx=>{
    const eventRef=db.collection(collections.events).doc(eventId);
    const event=(await tx.get(eventRef)).data();
    if(!event?.eventEconomyBalance||!permitsSettlement(event.seasonId,event.eventEconomyBalance.fingerprint))return;
    const balance=verifyEventEconomyBalanceSnapshot(event.eventEconomyBalance);
    const receiptRef=eventRef.collection('economy').doc('settlement');
    const [receipt,matches,ledger,byes]=await Promise.all([
      tx.get(receiptRef),tx.get(db.collection(collections.matches).where('eventId','==',eventId)),
      tx.get(db.collection(collections.goldLedger).where('eventId','==',eventId)),
      balance.finalEventRewards?tx.get(eventRef.collection('warmupByes')):null,
    ]);
    const previous=receipt.data() as (EventGoldRevision&{basis:string})|undefined;
    const eligible=new Map(matches.docs.filter(row=>row.data().eventEconomyTerms).map(row=>[row.id,row]));
    const desired:ProposedEventGold[]=[];
    const service=new Map<string,ProposedEventGold>();
    for(const row of [...eligible.values()].sort((first,second)=>first.id.localeCompare(second.id))) {
      const match=row.data(),terms=match.eventEconomyTerms as OperationalTerms;
      if(terms.policyFingerprint!==balance.fingerprint||terms.agreement.eventId!==eventId||terms.agreement.matchId!==row.id){
        throw new Error('Battle terms are inconsistent with the Event economy policy.');
      }
      if(match.status!=='COMPLETED'||!match.canonicalResult||match.activeResultDisputeId||match.replacementMatchId)continue;
      const isMain=terms.kind==='MAIN_BATTLE';
      const officialIds=isMain?event.officialMatchIds:event.warmupMatchIds;
      if(!officialIds?.includes(row.id)||match.seasonId!==event.seasonId)continue;
      const authority=await currentGoldAuthority(tx,row,match);
      if(!authority)continue;
      if(terms.kind==='ORDINARY_WARMUP'){
        if(!authority.replayHash||authority.participants.length!==2||authority.winnerIds.length!==1)continue;
        const awards=proposeOrdinaryWarmupAwards(terms.agreement,{eventId,matchId:row.id,
          participants:[authority.participants[0],authority.participants[1]],winnerId:authority.winnerIds[0],
          resultRevision:match.canonicalResult.revision,sourceHash:authority.replayHash});
        if(!match.mercenary)desired.push(...awards);
        else{
          const {mercenaryPlayerId,assistedPlayerId}=match.mercenary;
          const authorization=(await declarations.roundTable.checked(tx.get(declarations.roundTable.collection(eventRef).doc(terms.agreement.pairingRevision)),tx)).data();
          const agreedAt=authorization?.agreedAt;
          const agreementProof=agreedAt instanceof Timestamp
            ? match.mercenary.agreedAt instanceof Timestamp&&agreedAt.isEqual(match.mercenary.agreedAt)&&
              [mercenaryPlayerId,assistedPlayerId].every(id=>authorization?.acceptedAtByPlayer?.[id] instanceof Timestamp)
              ? ['MUTUAL_CONSENT',agreedAt.toMillis()] : null
            : authorization?.authorisedAt instanceof Timestamp&&authorization.authorisedBy===match.mercenary.authorisedBy
              ? [authorization.authorisedBy,authorization.authorisedAt.toMillis()] : null;
          if(!balance.finalEventRewards||mercenaryPlayerId===assistedPlayerId||
            !authority.participants.includes(mercenaryPlayerId)||!authority.participants.includes(assistedPlayerId)||
            !agreementProof||authorization?.status!=='ACCEPTED'||!authorization.mercenary||
            authorization.matchId!==row.id||authorization.challengerPlayerId!==mercenaryPlayerId||
            authorization.guestPlayerId!==assistedPlayerId||
            authorization.economyTerms?.agreement?.digest!==terms.agreement.digest)continue;
          desired.push(...awards.filter(award=>award.playerId===assistedPlayerId),{
            key:eventGoldSlotKey(eventId,mercenaryPlayerId,'MERCENARY_SERVICE'),eventId,matchId:row.id,
            playerId:mercenaryPlayerId,component:'MERCENARY_SERVICE',gold:balance.finalEventRewards.mercenaryService,
            evidence:eventEconomyDigest([terms.agreement.digest,authority.sourceRevision,authorization.formalMatchId,
              ...agreementProof]),
          });
        }
      } else if(terms.agreement.balance.fingerprint!==balance.fingerprint){
        throw new Error('Frozen Battle economy differs from the Event policy.');
      } else if(terms.kind==='MULTIPLAYER_WARMUP'){
        if(!authority.replayHash)continue;
        desired.push(...multiplayerWarmupAwards(terms.agreement,authority,match.participants));
      } else {
        const awards=mainBattleGoldAwards(terms.agreement,authority);
        for(const row of awards.service)if(!service.has(row.playerId))service.set(row.playerId,row);
        desired.push(...awards.victories);
      }
      if(terms.kind!=='ORDINARY_WARMUP')
        desired.push(...placementGoldAwards(terms.agreement,authority,isMain?'MAIN':'WARMUP',authority.places));
      if(terms.kind!=='ORDINARY_WARMUP'&&balance.finalEventRewards&&authority.genuineParticipants.length){
        const ceremony=await readFinalReckoning(tx,event,row);
        if(ceremony?.eliminations.length){
          desired.push(...eliminationGoldAwards(terms.agreement,{...authority,
            reckoningRevision:ceremony.view.revision!},ceremony.eliminations));
        }
      }
    }
    desired.push(...service.values());
    if(byes)desired.push(...reviewedByeAwards(eventId,event,balance,matches.docs,byes.docs,Date.now()));
    const scopeId=eventEconomyDigest(['EVENT',eventId]);
    const historic=new Map<string,number>();
    const committed:EventGoldLedgerEntry[]=[];
    for(const doc of ledger.docs){
      const row=doc.data();
      if(row.proposalScopeId===scopeId){committed.push(row as EventGoldLedgerEntry);continue;}
      if(eligible.has(row.matchId)&&row.transactionType==='MATCH_REWARD'&&
        ['MATCH_COMPLETION','MATCH_WIN','WARMUP_CHALLENGE_COMPLETION'].includes(row.component)){
        historic.set(row.matchId,(historic.get(row.matchId)??0)+Math.abs(Number(row.amount??0)));
      }
    }
    if([...historic.values()].some(amount=>amount>0))throw new Error('Legacy Gold cannot share a Battle with the new economy.');
    const warmupIds=new Set<string>(event.warmupMatchIds??[]);
    for(const row of matches.docs){
      if(row.data().scoringSnapshot?.rules?.act==='WARMUP'||row.data().warmupChallenge)warmupIds.add(row.id);
    }
    const payable=excludeOverlappingLegacyWarmupGold(desired,ledger.docs.map(doc=>doc.data()),warmupIds);
    if(!previous&&!payable.length&&!committed.length)return;
    const basis=eventEconomyDigest([balance.fingerprint,[...payable].sort((a,b)=>a.key.localeCompare(b.key))]);
    const revision=previous?.basis===basis?previous.sourceRevision:(previous?.sourceRevision??0)+1;
    // The complete Event ledger was checked by player before proposing payable awards.
    const plan=planEventGoldReconciliation({scopeId,sourceRevision:revision,previous:previous??null,committed,
      desired:payable,legacyWarmupEntitlement:'ABSENT'});
    if(previous?.basis===basis)return;
    const now=await writeEventGoldEntries(tx,plan.entries);
    tx.set(receiptRef,{...plan.revision,basis,updatedAt:now});
  });
}

export async function writeEventGoldEntries(tx:Transaction,entries:readonly EventGoldLedgerEntry[]) {
  const deltas=new Map<string,number>();
  for(const entry of entries)deltas.set(entry.playerId,(deltas.get(entry.playerId)??0)+entry.amount);
  if(entries.length+deltas.size+1>500)throw new Error('Event Gold settlement exceeds one transaction.');
  const wallets=await Promise.all([...deltas].map(async([id,delta])=>{
    const snapshot=await tx.get(db.collection(collections.players).doc(id));
    const balance=Number(snapshot.data()?.goldBalance??0)+delta;
    if(!snapshot.exists||!Number.isFinite(balance)||Math.abs(balance)>Number.MAX_SAFE_INTEGER)throw new Error('Invalid Event Gold wallet.');
    return {snapshot,balance};
  }));
  const now=Timestamp.now();
  for(const entry of entries)tx.create(db.collection(collections.goldLedger).doc(entry.idempotencyKey),{
    ...entry,matchId:entry.matchId??null,createdAt:now,
  });
  for(const {snapshot,balance} of wallets)tx.update(snapshot.ref,{goldBalance:balance,updatedAt:now});
  return now;
}
