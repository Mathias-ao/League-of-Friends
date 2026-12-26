export type LivingAffinity='DORMANT'|'OCCASIONAL'|'PRACTISED'|'FAVOURED';
export type LivingHistoryPlayer={
  version:'AOF_LIVING_HISTORY_PLAYER_V1';
  ownerPlayerId:string;
  selectedIdentityId:string;
  identities:Array<{id:string;name:string;affinityBand:LivingAffinity|null}>;
  /** Owner only: what later Battles say beside the words of the First Inscription. Empty while nothing is established. */
  laterPlay:Array<{axis:string;text:string;throughMs:number}>;
  personality:{status:'VEILED'}|{status:'REVEALED';
    /** Owner only: some value shown here still holds a small declared part, so it is not purely measured. */
    includesDeclaration:boolean;sliders:Array<{
    axis:'PROSPEROUS_MILITARIST'|'CAUTIOUS_DARING'|'TRADITIONALIST_INNOVATOR'|'SETTLER_EXPANSIONIST';
    labels:readonly [string,string];
    status:'DEVELOPING'|'CONTEXT_LIMITED'|'READY';
    /** The published value (08 §10.5): after the evidence gate, and with a small declared part until ten comparable Battles. */
    value:number|null;
    maturity:'DEVELOPING'|'EARLY_TENDENCY'|'EMERGING'|'ESTABLISHED'|'MATURE';
    tendency:'STRONG_LEFT'|'LEANING_LEFT'|'MIXED'|'LEANING_RIGHT'|'STRONG_RIGHT'|null;
    comparableBattles:number;
    variable:boolean;
  }>};
};
