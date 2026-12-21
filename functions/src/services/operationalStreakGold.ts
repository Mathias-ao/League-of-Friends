import {occurrencePath} from './evidenceReader.js';
import {standaloneBattle} from '../integration/battleOccurrence.js';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {readCurrentBattleOccurrenceInputs} from '../commands/results/battleOccurrence.js';
import {eventEconomyDigest,priceCanonicalStreakBreak,type ProposedEventGold} from '../engines/eventEconomy.js';
import {verifyEventEconomyBalanceSnapshot} from '../engines/eventEconomyBalance.js';
import {planEventGoldReconciliation,type EventGoldLedgerEntry,type EventGoldRevision} from '../engines/eventGoldReconciliation.js';
import {evaluateCompetitiveStreakHistory} from '../integration/competitiveStreakHistory.js';
import type {OccurrenceBattle} from '../integration/battleOccurrence.js';
import {excludeOverlappingLegacyWarmupGold,writeEventGoldEntries} from './operationalEventGold.js';

const scopeId='OFFICIAL_COMPETITION_STREAK_GOLD_V1';
const competitionId=/^[A-Za-z0-9_-]{1,200}$/;
const fingerprint=/^[a-f0-9]{64}$/;

export function authorizedCompetitiveStreakScope(){
  const project=process.env.GCLOUD_PROJECT;
  const seasons=(process.env.AOF_EVENT_STREAK_SEASONS??'').split(',').map(value=>value.trim());
  if(!project||project!==process.env.AOF_EVENT_STREAK_PROJECT||
    (process.env.GOOGLE_CLOUD_PROJECT&&process.env.GOOGLE_CLOUD_PROJECT!==project)||
    !seasons.every(value=>competitionId.test(value))||new Set(seasons).size!==seasons.length)return null;
  let policyBySeason:unknown;
  try{policyBySeason=JSON.parse(process.env.AOF_EVENT_STREAK_AUTHORIZED_POLICIES??'null');}
  catch{return null;}
  if(!policyBySeason||typeof policyBySeason!=='object'||Array.isArray(policyBySeason))return null;
  const scopes=new Set<string>();
  for(const [seasonId,values] of Object.entries(policyBySeason)){
    if(!seasons.includes(seasonId)||!Array.isArray(values)||!values.length||
      !values.every(value=>typeof value==='string'&&fingerprint.test(value)))return null;
    for(const value of values)scopes.add(policyScope(seasonId,value));
  }
  return scopes.size?{seasons,scopes}:null;
}

const policyScope=(seasonId:string,value:string)=>seasonId+':'+value;
type Receipt=EventGoldRevision&{basis:string;seasons:string[];policyScopes:string[]};

/** Reconcile all authorized Seasons together. A correction can retire a payout
 * in one Event and create its replacement in another without a partial wallet
 * update. No input is selected from a different Firebase project. */
export async function reconcileOperationalStreakGold(){
  const approved=authorizedCompetitiveStreakScope();
  if(!approved)return;
  return db.runTransaction(async tx=>{
    const ref=db.doc('leagueState/'+scopeId);
    const [receipt,ledger,...cohorts]=await Promise.all([
      tx.get(ref),tx.get(db.collection('goldLedger').where('proposalScopeId','==',scopeId)),
      ...approved.seasons.map(async seasonId=>Promise.all([
        tx.get(db.collection('seasons').doc(seasonId)),
        tx.get(db.collection('events').where('seasonId','==',seasonId)),
        tx.get(db.collection('matches').where('seasonId','==',seasonId)),
      ])),
    ]);
    const previous=receipt.data() as Receipt|undefined;
    if(previous&&(previous.seasons.some((id,i)=>approved.seasons[i]!==id)||
      previous.policyScopes.some(value=>!approved.scopes.has(value)))){
      throw new Error('Streak correction requires authorization for the entire previously settled cohort.');
    }
    const events=new Map(cohorts.flatMap(([,rows])=>rows.docs.map(row=>[row.id,row.data()] as const)));
    const matches=new Map(cohorts.flatMap(([, ,rows])=>rows.docs.map(row=>[row.id,row.data()] as const)));
    const coverage=cohorts.every(([season])=>season.exists)&&[...events.values()].every(event=>
      [...(event.officialMatchIds??[]),...(event.warmupMatchIds??[])].every(id=>matches.has(id)));
    if(!coverage)return;
    const battles:OccurrenceBattle[]=[];
    for(const [battleId,match] of matches){
      const event=events.get(match.eventId)??null;
      // Preserve a possibly eligible roster as unresolved if its evidence fails
      // qualification. FFA can contribute current precedence evidence only.
      let input:OccurrenceBattle={battleId,match,event,plan:null,planId:null,games:[]};
      // A War Room Battle moves streaks without an Event; with none it can pay no bounty below.
      if((event||standaloneBattle(match))&&match.status==='COMPLETED'){
        try{
          input=await readCurrentBattleOccurrenceInputs(tx,battleId);
          input.occurrence=(await tx.get(db.doc(occurrencePath(battleId)))).data()??null;
        }catch(error){
          if(!(error instanceof HttpsError)||error.code!=='failed-precondition')throw error;
        }
      }
      battles.push(input);
    }
    const history=evaluateCompetitiveStreakHistory({battles,coverage:'COMPLETE'});
    if(history.coverage!=='COMPLETE')return;
    const proposals=new Map<string,ProposedEventGold[]>();
    const policyScopes=new Set(previous?.policyScopes??[]);
    for(const player of history.players){
      if(player.status!=='VERIFIED')continue;
      for(const broken of player.breaks){
        const event=events.get(broken.eventId);
        const snapshot=event?.eventEconomyBalance;
        if(!snapshot)continue;
        const scope=policyScope(event!.seasonId,snapshot.fingerprint);
        if(!approved.scopes.has(scope))continue;
        const balance=verifyEventEconomyBalanceSnapshot(snapshot);
        if(balance.teamStreakPayoutMultiplier!==0.5)continue;
        const match=matches.get(broken.battleId)!;
        const team=match.format!=='ONE_V_ONE';
        const awards=priceCanonicalStreakBreak({...broken,matchId:broken.battleId,policy:balance.policy,
          ...(team?{teamMultiplier:balance.teamStreakPayoutMultiplier}:{})});
        if(!awards.length)continue;
        policyScopes.add(scope);
        const rows=proposals.get(broken.eventId)??[];
        rows.push(...awards);
        proposals.set(broken.eventId,rows);
      }
    }
    const desired:ProposedEventGold[]=[];
    for(const [id,rows] of proposals){
      const main=rows.filter(row=>matches.get(row.matchId!)?.scoringSnapshot?.rules?.act==='MAIN');
      const warmup=rows.filter(row=>!main.includes(row));
      desired.push(...main);
      if(warmup.length){
        const legacy=await tx.get(db.collection('goldLedger').where('eventId','==',id));
        desired.push(...excludeOverlappingLegacyWarmupGold(warmup,legacy.docs.map(row=>row.data()),
          new Set(events.get(id)?.warmupMatchIds??[])));
      }
    }
    const committed=ledger.docs.map(row=>row.data() as EventGoldLedgerEntry);
    if(!previous&&!committed.length&&!desired.length)return;
    const basis=eventEconomyDigest([[...approved.seasons].sort(),desired.sort((a,b)=>a.key.localeCompare(b.key))]);
    const sourceRevision=previous?.basis===basis?previous.sourceRevision:(previous?.sourceRevision??0)+1;
    const plan=planEventGoldReconciliation({scopeId,sourceRevision,previous:previous??null,committed,desired,
      legacyWarmupEntitlement:'ABSENT'});
    if(previous?.basis===basis)return;
    const now=await writeEventGoldEntries(tx,plan.entries);
    tx.set(ref,{...plan.revision,basis,seasons:approved.seasons,policyScopes:[...policyScopes].sort(),updatedAt:now});
  });
}
