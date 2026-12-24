import {
  classifyEventStrength, eventEconomyDigest, eventEliminationGoldSlotKey, eventGoldSlotKey,
  eventMainBattleGoldSlotKey, proposeEventServiceOrBye,
  type ProposedEventGold, type RatingForBounty,
} from './eventEconomy.js';
import {verifyEventEconomyBalanceSnapshot, type EventEconomyBalance} from './eventEconomyBalance.js';

const MAIN_FORMATS=['ONE_V_ONE','TWO_V_TWO','THREE_V_THREE','FOUR_V_FOUR','ASYMMETRIC_TEAM','FFA','FFA_DIPLOMACY'];

const FFA_FORMATS=['FFA','FFA_DIPLOMACY'];

export interface MainBattleGoldTerms {
  eventId: string;
  matchId: string;
  format: string;
  emperorPlayerId: string | null;
  ratingGeneration: string;
  players: readonly {playerId: string; rating: RatingForBounty | null}[];
  balance: EventEconomyBalance;
  digest: string;
}

export function mainBattleGoldTerms(input: Omit<MainBattleGoldTerms, 'digest'>): MainBattleGoldTerms {
  const balance=verifyEventEconomyBalanceSnapshot(input.balance);
  const players=[...input.players].sort((a,b)=>a.playerId.localeCompare(b.playerId));
  if(!input.eventId||!input.matchId||!MAIN_FORMATS.includes(input.format)||!/^[a-f0-9]{64}$/.test(input.ratingGeneration)||
    players.length<2||new Set(players.map(player=>player.playerId)).size!==players.length||
    players.some(player=>!player.playerId||player.rating&&(player.rating.generation!==input.ratingGeneration||
      !Number.isFinite(player.rating.value)||typeof player.rating.provisional!=='boolean'))) {
    throw new Error('Main Battle terms require an exact agreed roster and rating generation.');
  }
  const digest=eventEconomyDigest([balance.fingerprint,input.eventId,input.matchId,input.format,input.emperorPlayerId,
    input.ratingGeneration,players.map(player=>[player.playerId,player.rating?.value??null,player.rating?.provisional??null])]);
  return {...input,balance,players,digest};
}

export interface MainBattleGoldAuthority {
  winnerIds: readonly string[];
  sourceRevision: string;
  format: string;
  rosterIds: readonly string[];
  genuineParticipants: readonly string[];
  reckoningRevision?: string;
}

export function assertMainBattleGoldAgreement(terms:MainBattleGoldTerms,rosterIds:readonly string[],format:string){
  const checked=mainBattleGoldTerms(terms);
  const ids=new Set(rosterIds);
  if(checked.digest!==terms.digest||checked.format!==format||
    ids.size!==rosterIds.length||ids.size!==checked.players.length||checked.players.some(player=>!ids.has(player.playerId))){
    throw new Error('Main Battle Gold terms differ from its current roster or format.');
  }
  return checked;
}

interface ConfirmedElimination {
  matchId: string;
  fallenPlayerId: string;
  eliminatorPlayerId: string;
  authorityRevision: string;
  evidenceId: string;
}

/** Exactly one official winner of the current canonical result, with or without diplomacy. */
const soleFfaWinner=(format:string,winners:ReadonlySet<string>)=>FFA_FORMATS.includes(format)&&winners.size===1;

/** One official Battle can pay each eligible winner. The caller must select one
 * genuine service receipt per player across the entire Event. */
export function mainBattleGoldAwards(terms: MainBattleGoldTerms, authority: MainBattleGoldAuthority) {
  const checked=assertMainBattleGoldAgreement(terms,authority.rosterIds,authority.format);
  const ids=new Set(authority.rosterIds);
  const winners=new Set(authority.winnerIds);
  if(!winners.size||winners.size===ids.size||winners.size!==authority.winnerIds.length||
    [...winners,...authority.genuineParticipants].some(id=>!ids.has(id))||!/^[a-f0-9]{64}$/.test(authority.sourceRevision)){
    throw new Error('Main Battle Gold requires canonical winners and a bound recording roster.');
  }
  const {eventId,matchId,balance,emperorPlayerId}=checked;
  const evidence=eventEconomyDigest([checked.digest,authority.sourceRevision]);
  const service=[...new Set(authority.genuineParticipants)].map(playerId=>proposeEventServiceOrBye({
    eventId,playerId,evidence,eligibility:'VERIFIED_MAIN_SERVICE',policy:balance.policy,
  }));
  const imperial=emperorPlayerId&&ids.has(emperorPlayerId)&&!winners.has(emperorPlayerId)&&
    !FFA_FORMATS.includes(authority.format);
  const victory=soleFfaWinner(checked.format,winners)?balance.finalEventRewards?.soleFfaMainVictory??balance.mainVictory:balance.mainVictory;
  const victories: ProposedEventGold[]=[...winners].flatMap(playerId=>{
    const award=(component:'MAIN_VICTORY'|'MAIN_IMPERIAL_VICTORY',gold:number):ProposedEventGold=>({
      key:eventMainBattleGoldSlotKey(eventId,matchId,playerId,component),eventId,matchId,playerId,component,gold,evidence,
    });
    return [award('MAIN_VICTORY',victory),...(imperial?[award('MAIN_IMPERIAL_VICTORY',balance.mainImperialVictory)]:[])];
  });
  return {service,victories};
}

export function multiplayerWarmupAwards(terms: MainBattleGoldTerms, authority: MainBattleGoldAuthority,
  roster: readonly {playerId: string; team: number | null}[]): ProposedEventGold[] {
  const checked = assertMainBattleGoldAgreement(terms, authority.rosterIds, authority.format);
  const { balance, eventId, matchId, emperorPlayerId } = checked;
  const winners = new Set(authority.winnerIds);
  const genuine = new Set(authority.genuineParticipants);
  if (!balance.finalEventRewards || checked.format === 'ONE_V_ONE' ||
      genuine.size !== roster.length || roster.some(player => !genuine.has(player.playerId)) ||
      !winners.size || winners.size >= roster.length || winners.size !== authority.winnerIds.length ||
      [...winners].some(id => !genuine.has(id)) || !/^[a-f0-9]{64}$/.test(authority.sourceRevision)) {
    throw new Error('Multiplayer Warmup Gold requires frozen terms and genuine canonical participation.');
  }
  const ffa = FFA_FORMATS.includes(checked.format);
  const { multiplayerWarmupVictory, soleFfaWarmupVictory } = balance.finalEventRewards;
  const victory = soleFfaWinner(checked.format, winners) ? soleFfaWarmupVictory ?? multiplayerWarmupVictory : multiplayerWarmupVictory;
  const emperorTeam = roster.find(player => player.playerId === emperorPlayerId)?.team;
  const evidence = eventEconomyDigest([checked.digest, authority.sourceRevision]);
  return roster.flatMap(({playerId, team}) => {
    const awarded = (component: 'WARMUP_COMPLETION' | 'WARMUP_VICTORY' | 'IMPERIAL_PARTICIPATION', gold: number) => ({
      key: eventGoldSlotKey(eventId, playerId, component), eventId, matchId, playerId, component, gold, evidence,
    });
    const won = winners.has(playerId);
    const gold = won ? balance.policy.warmupVictoryCompletion! : balance.policy.warmupCompletion;
    const awards = [awarded('WARMUP_COMPLETION', gold)];
    if (won) {
      awards.push(awarded('WARMUP_VICTORY', victory));
      if (!ffa && emperorTeam != null && team != null && team !== emperorTeam && !winners.has(emperorPlayerId!)) {
        awards.push(awarded('IMPERIAL_PARTICIPATION', balance.policy.imperialParticipation));
      }
    }
    return awards;
  });
}

/** The Reckoning supplies qualified attribution. Lack of a qualified credit
 * produces no entitlement and can retract a previous correction. */
export function eliminationGoldAwards(terms: MainBattleGoldTerms, authority: MainBattleGoldAuthority, credits: readonly ConfirmedElimination[]): ProposedEventGold[] {
  const checked=assertMainBattleGoldAgreement(terms,authority.rosterIds,authority.format);
  if(!FFA_FORMATS.includes(authority.format)){
    throw new Error('Elimination Gold requires pinned FFA Battle terms.');
  }
  const players=new Map(checked.players.map(player=>[player.playerId,player]));
  const fallen=new Set<string>();
  const {eventId,matchId,balance}=checked;
  return credits.flatMap(credit=>{
    const victim=players.get(credit.fallenPlayerId),eliminator=players.get(credit.eliminatorPlayerId);
    if(credit.matchId!==matchId||credit.authorityRevision!==authority.reckoningRevision||!credit.authorityRevision||
      !/^[a-f0-9]{64}$/.test(credit.evidenceId)||!victim||!eliminator||
      !authority.genuineParticipants.includes(victim.playerId)||!authority.genuineParticipants.includes(eliminator.playerId)||
      victim.playerId===eliminator.playerId||fallen.has(victim.playerId))throw new Error('Invalid or conflicting elimination credit.');
    fallen.add(victim.playerId);
    const tier=classifyEventStrength(eliminator.rating,victim.rating,balance.policy.cutoff);
    const evidence = eventEconomyDigest([checked.digest,authority.sourceRevision,credit.authorityRevision,credit.evidenceId,
      victim.playerId,eliminator.playerId]);
    const award = (component: 'FFA_ELIMINATION' | 'FFA_IMPERIAL', gold: number) => ({
      key:eventEliminationGoldSlotKey(eventId,matchId,victim.playerId,component),eventId,matchId,playerId:eliminator.playerId,
      fallenPlayerId:victim.playerId,component,gold,evidence,
    });
    const imperial = victim.playerId === checked.emperorPlayerId ? balance.finalEventRewards?.ffaImperial : undefined;
    return [award('FFA_ELIMINATION',balance.elimination[tier]), ...(imperial ? [award('FFA_IMPERIAL',imperial)] : [])];
  });
}
