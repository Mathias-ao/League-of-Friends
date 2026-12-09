/** Server-only First Inscription declaration mapping (design 11 section 3.3). The catalogue and passage live in
 * firstInscriptionCatalogue.ts, which the web bundle may import; this module must never be imported by the web client. A
 * DECLARED leaning is a dated, attributed self-description kept separate from measured Personality (design 08): no number,
 * no midpoint, and an uncertain answer is UNSETTLED, never BALANCED. */
import {FIRST_INSCRIPTION_PROMPT_IDS,type Answers,type PromptId} from './firstInscriptionCatalogue.js';
export * from './firstInscriptionCatalogue.js';
export const DECLARED_PERSONALITY_VERSION='AOF_DECLARED_PERSONALITY_V1';
export type Axis='PROSPEROUS_MILITARIST'|'CAUTIOUS_DARING'|'TRADITIONALIST_INNOVATOR'|'SETTLER_EXPANSIONIST';
export type Leaning='FIRST_POLE'|'BALANCED'|'SECOND_POLE'|'UNSETTLED';
const AXES:Partial<Record<PromptId,Axis>>={
  priorities:'PROSPEROUS_MILITARIST',
  beyondSettlements:'CAUTIOUS_DARING',
  forces:'TRADITIONALIST_INNOVATOR',
  domain:'SETTLER_EXPANSIONIST'
};
const LEANINGS:Partial<Record<PromptId,Record<string,Leaning>>>={
  priorities:{PROSPERITY_FIRST:'FIRST_POLE',BALANCED_PREPARATION:'BALANCED',MILITARY_INITIATIVE:'SECOND_POLE',DEPENDS_ON_CIRCUMSTANCES:'UNSETTLED'},
  beyondSettlements:{SECURE_EXISTING_HOLDINGS:'FIRST_POLE',ADVANCE_ON_FAVOURABLE_OPPORTUNITY:'BALANCED',EARLY_DARING_COMMITMENT:'SECOND_POLE',NO_SETTLED_APPROACH:'UNSETTLED'},
  forces:{FAMILIAR_PROVEN_ARMIES:'FIRST_POLE',ADAPT_FAMILIAR_FOUNDATION:'BALANCED',EXPERIMENT:'SECOND_POLE',NO_PARTICULAR_PREFERENCE:'UNSETTLED'},
  domain:{CONCENTRATED_HEARTLAND:'FIRST_POLE',GRADUAL_EXPANSION:'BALANCED',DISTRIBUTED_SETTLEMENTS:'SECOND_POLE',DEPENDS_ON_BATTLEFIELD:'UNSETTLED'}
};
/** Declared, dated, attributed self-description. Not a measured value. */
export function declaredPersonality(answers:Answers){
  return {version:DECLARED_PERSONALITY_VERSION,kind:'DECLARED' as const,axes:FIRST_INSCRIPTION_PROMPT_IDS.filter(id=>AXES[id]).map(id=>({
    axis:AXES[id]!,leaning:(LEANINGS[id]?.[answers[id]??'']??'UNSETTLED') as Leaning}))};
}
