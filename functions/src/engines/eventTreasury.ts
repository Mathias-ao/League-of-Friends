const legacyComponents=['MATCH_COMPLETION','MATCH_WIN','WARMUP_CHALLENGE_COMPLETION'] as const;
const eventComponents=['WARMUP_COMPLETION','WARMUP_VICTORY','IMPERIAL_PARTICIPATION','STREAK_BREAK',
  'WARMUP_PLACEMENT','MAIN_SERVICE','MAIN_VICTORY','MAIN_IMPERIAL_VICTORY','MAIN_PLACEMENT','BYE','FFA_ELIMINATION','FFA_IMPERIAL','MERCENARY_SERVICE'] as const;
const rewardComponents=[...legacyComponents,...eventComponents];
type RewardComponent=(typeof rewardComponents)[number];
export type TreasuryEntry={matchId:string|null;component:RewardComponent;amount:number};

export function eventTreasury(ledger:readonly Record<string,unknown>[],eventId:string,playerId:string,eventMatchIds:ReadonlySet<string>) {
  const earnings=new Map<string|null,Map<RewardComponent,number>>();
  for(const entry of ledger){
    if(entry.eventId!==eventId||entry.playerId!==playerId||
      typeof entry.amount!=='number'||!Number.isFinite(entry.amount))continue;
    const components=entry.transactionType==='MATCH_REWARD'?legacyComponents:
      entry.transactionType==='EVENT_ECONOMY_PROPOSAL'?eventComponents:[];
    const component=components.find(value=>value===entry.component);
    if(!component)continue;
    const eventReward=component==='MAIN_SERVICE'||component==='BYE';
    const matchId=eventReward?null:entry.matchId;
    if(eventReward?(entry.matchId!=null):typeof matchId!=='string'||!eventMatchIds.has(matchId))continue;
    if(matchId!==null&&typeof matchId!=='string')continue;
    const rewards=earnings.get(matchId)??new Map<RewardComponent,number>();
    rewards.set(component,(rewards.get(component)??0)+entry.amount);
    earnings.set(matchId,rewards);
  }
  const entries:TreasuryEntry[]=[];
  for(const [matchId,rewards] of [...earnings].sort(([first],[second])=>(first??'').localeCompare(second??''))){
    for(const component of rewardComponents){
      const amount=rewards.get(component);
      if(amount)entries.push({matchId,component,amount});
    }
  }
  return {total:entries.reduce((sum,entry)=>sum+entry.amount,0),entries};
}
