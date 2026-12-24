import {prepareEventEconomyBalance} from '../../lib/engines/eventEconomyBalance.js';

/** The policy in config/economy-balance.json before 24 December 2026, as Events froze it. Never update these amounts. */
export const FINAL_EVENT_1_FINGERPRINT='2fe94e792ee822c28406f2fa43e08ec9752f345e675db1aa5b1de35f0c060afc';
export const finalEvent1Values=()=>({
  policy:{contract:'AOF_EVENT_ECONOMY_PROPOSAL_V1',policyId:'FINAL_EVENT_1',status:'PROPOSED',cutoff:100,
    warmupCompletion:5,warmupVictoryCompletion:10,
    victory:{PUNCHING_UP:30,EQUAL:20,PUNCHING_DOWN:10,NEUTRAL:20},
    streak:[{minimumWins:3,gold:10},{minimumWins:5,gold:20},{minimumWins:7,gold:30}],
    imperialParticipation:10,mainService:20,bye:10},
  teamStreakPayoutMultiplier:0.5,mainVictory:50,mainImperialVictory:10,
  elimination:{PUNCHING_UP:20,EQUAL:15,PUNCHING_DOWN:10,NEUTRAL:15},
  handicapPrices:{'110':150,'120':300},
  finalEventRewards:{multiplayerWarmupVictory:20,mercenaryService:10,ffaImperial:40},
});
export const finalEvent1=()=>prepareEventEconomyBalance(finalEvent1Values());
