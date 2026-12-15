import {aggregateReckoningStatistics,type ReckoningBattleStatistics} from '../../../functions/src/engines/reckoningStatistics';

export function ReckoningStatistics({battles,names,playerId,openBattle}:{
  battles:readonly ReckoningBattleStatistics[];
  names:ReadonlyMap<string,string>;
  playerId?:string;
  openBattle?:(id:string)=>void;
}) {
  const rows=aggregateReckoningStatistics(battles).filter(row=>!playerId||row.playerId===playerId);
  if(!rows.length)return null;
  const name=(id:string)=>names.get(id)??'Retainer';
  return <section aria-label="Free-for-all military statistics">
    <h4>Free-for-all Military Statistics</h4>
    <p>Elimination credit comes from qualified elimination testimony. Rates use reviewed Battles or established survival only.</p>
    <div className="sx-table-scroll" tabIndex={0} aria-label="Free-for-all statistics comparison"><table className="sx-table">
      <thead><tr><th scope="col">Retainer</th><th scope="col">Confirmed eliminations</th>
        <th scope="col">Per reviewed Battle</th><th scope="col">Most in a reviewed Battle</th>
        <th scope="col">Times eliminated</th><th scope="col">Survival rate</th><th scope="col">Reviewed Battles</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.playerId}>
        <th scope="row">{name(row.playerId)}</th><td>{row.eliminations??'Pending'}</td>
        <td>{row.eliminationsPerReviewedBattle?.toFixed(2)??'Pending'}</td><td>{row.mostEliminations??'Pending'}</td>
        <td>{row.timesEliminated??'Pending'}</td>
        <td>{row.survivalRate===null?'Pending':`${Math.round(row.survivalRate*100)}% (${row.knownSurvival}/${row.eligibleBattles} established)`}</td>
        <td>{row.reviewedBattles}/{row.eligibleBattles}</td>
      </tr>)}</tbody>
    </table></div>
    {rows.some(row=>row.headToHead.length>0)&&<details><summary>Head-to-head eliminations</summary><ul>
      {rows.flatMap(row=>row.headToHead.map(entry=><li key={JSON.stringify([row.playerId,entry.opponentId,entry.matchId])}>
        {name(row.playerId)} eliminated {name(entry.opponentId)} {openBattle&&<button type="button" className="text-button"
          onClick={()=>openBattle(entry.matchId)}>Open Battle</button>}
      </li>))}
    </ul></details>}
  </section>;
}
