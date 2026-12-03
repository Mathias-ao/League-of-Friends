const rewardComponents=['MATCH_COMPLETION','MATCH_WIN','WARMUP_CHALLENGE_COMPLETION'] as const;
type RewardComponent=(typeof rewardComponents)[number];
type TreasuryEntry={matchId:string;component:RewardComponent;amount:number};

export function eventTreasury(ledger:readonly Record<string,unknown>[],eventId:string,playerId:string,eventMatchIds:ReadonlySet<string>) {
  const earnings=new Map<string,Map<RewardComponent,number>>();
  for(const entry of ledger){
    if(entry.eventId!==eventId||entry.playerId!==playerId||entry.transactionType!=='MATCH_REWARD'||
      typeof entry.matchId!=='string'||!eventMatchIds.has(entry.matchId)||
      typeof entry.amount!=='number'||!Number.isFinite(entry.amount))continue;
    const component=rewardComponents.find(value=>value===entry.component);
    if(!component)continue;
    const rewards=earnings.get(entry.matchId)??new Map<RewardComponent,number>();
    rewards.set(component,(rewards.get(component)??0)+entry.amount);
    earnings.set(entry.matchId,rewards);
  }
  const entries:TreasuryEntry[]=[];
  for(const [matchId,rewards] of [...earnings].sort(([first],[second])=>first.localeCompare(second))){
    for(const component of rewardComponents){
      const amount=rewards.get(component);
      if(amount)entries.push({matchId,component,amount});
    }
  }
  return {total:entries.reduce((sum,entry)=>sum+entry.amount,0),entries};
}
