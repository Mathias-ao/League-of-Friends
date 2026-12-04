import {Coins} from 'lucide-react';
import type {EventTreasury as Treasury} from '../domain/league';

const labels:Record<Treasury['entries'][number]['component'],string>={
  MATCH_COMPLETION:'Battle completion',
  MATCH_WIN:'Battle victory',
  WARMUP_CHALLENGE_COMPLETION:'Stronger-opponent Warmup',
  WARMUP_COMPLETION:'Warmup completion',
  WARMUP_VICTORY:'Warmup victory bounty',
  IMPERIAL_PARTICIPATION:'Warmup Imperial Bounty',
  STREAK_BREAK:'Winning streak bounty',
  MAIN_SERVICE:'Imperial Service',
  MAIN_VICTORY:'Main Event victory',
  MAIN_IMPERIAL_VICTORY:'Main Event Imperial Bounty',
  BYE:'Bye compensation',
  FFA_ELIMINATION:'Elimination bounty',
  FFA_IMPERIAL:'FFA Imperial Bounty',
  MERCENARY_SERVICE:'Mercenary service',
};

export function EventTreasury({treasury,ready,openMatch}:{treasury?:Treasury;ready:boolean;openMatch?:(matchId:string)=>void}){
  if(!ready||!treasury)return null;
  return <section className="event-treasury" aria-label="Your Event Treasury">
    <div className="event-section-heading"><h3><Coins size={18} aria-hidden="true"/> Treasury</h3>
      <strong>{treasury.total.toLocaleString()} Gold</strong></div>
    {treasury.entries.length?<ul>{treasury.entries.map(entry=><li key={JSON.stringify([entry.matchId,entry.component])}>
      {openMatch&&entry.matchId?<button className="text-button" onClick={()=>openMatch(entry.matchId!)}>{labels[entry.component]}</button>:labels[entry.component]}
      <span>{entry.amount.toLocaleString(undefined,{signDisplay:'exceptZero'})} Gold</span>
    </li>)}</ul>:<p>No Gold has settled for you yet.</p>}
  </section>;
}
