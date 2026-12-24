import type {EventTreasury as Treasury} from '../domain/league';

const labels:Record<Treasury['entries'][number]['component'],string>={
  MATCH_COMPLETION:'Battle completion',
  MATCH_WIN:'Battle victory',
  WARMUP_CHALLENGE_COMPLETION:'Warmup challenge completion',
  WARMUP_COMPLETION:'Warmup completion',
  WARMUP_VICTORY:'Warmup victory bounty',
  IMPERIAL_PARTICIPATION:'Warmup · facing the Emperor',
  STREAK_BREAK:'Streak breaker',
  MAIN_SERVICE:'Main Battle service',
  MAIN_VICTORY:'Main Battle victory',
  MAIN_IMPERIAL_VICTORY:'Main Battle · Emperor defeated',
  BYE:'Bye compensation',
  FFA_ELIMINATION:'Elimination bounty',
  FFA_IMPERIAL:'FFA Imperial Bounty',
  MERCENARY_SERVICE:'Mercenary service',
  WARMUP_PLACEMENT:'Warmup finishing place',
  MAIN_PLACEMENT:'Main Battle finishing place',
};

export function EventTreasury({treasury,ready,openMatch,illustratedPunchUp}:{illustratedPunchUp?:string;treasury?:Treasury;ready:boolean;openMatch?:(matchId:string)=>void}){
  if(!ready||!treasury)return null;
  return <section className="reward-list" aria-label="Event Gold rewards">
    <strong>{treasury.total.toLocaleString()} Gold</strong>
    {treasury.entries.length?<ul>{treasury.entries.map(entry=>{
      const label=entry.component==='WARMUP_VICTORY'&&entry.matchId===illustratedPunchUp?'Warmup victory · punching up':labels[entry.component];
      return <li key={JSON.stringify([entry.matchId,entry.component])}>
      {openMatch&&entry.matchId?<button className="text-button" onClick={()=>openMatch(entry.matchId!)}>{label}</button>:label}
      <span>{entry.amount.toLocaleString(undefined,{signDisplay:'exceptZero'})} Gold</span>
    </li>;})}</ul>:<p>No Gold has settled for you yet.</p>}
    {!!treasury.placementPending?.length&&<p>Gold for finishing places is pending until the finishing order is verified.</p>}
  </section>;
}
