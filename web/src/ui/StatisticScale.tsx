import type {CSSProperties} from 'react';
import {pigment} from '../domain/bannerColour';
import type {SeasonDisplayMode,SeasonMetricDefinition} from '../domain/seasonStatistics';
import {contributingGames,hasValue,isTotal,missingReason,scaleTicks,writeFigure,writeValue,type LedgerColumn} from '../domain/statisticsReading';
import type {GameStatistics} from '../domain/statistics';
import {HeraldicShield} from './RetainerPortrait';

type Games=ReturnType<typeof contributingGames>;
/** The shield needs identity and name only, also for a Retainer who has left the standing. */
export const ColumnShield=({column}:{column:LedgerColumn})=><HeraldicShield player={{playerId:column.playerId,steamName:column.name} as Parameters<typeof HeraldicShield>[0]['player']}/>;
export const RetainerName=({column}:{column:LedgerColumn})=><span className={'scale-name'+(column.viewer?' mine':'')}><ColumnShield column={column}/><span>{column.name}</span></span>;

/** Choices, each as wide as the share of Games it was seen in. */
function Choices({games}:{games:Games}){
  const counts=[...games.reduce((map,game)=>map.set(game.text!,(map.get(game.text!)??0)+1),new Map<string,number>())].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return <span className="scale-choices">{counts.map(([choice,count])=><span key={choice} style={{flexGrow:count}}>{choice}<b>{count}</b></span>)}</span>;
}

/** Every Retainer on one shared scale: single Games as small marks, the figure of the ledger as the lozenge. */
export function ScaleLanes({metric,columns,mode,games,leaders}:{metric:SeasonMetricDefinition;columns:LedgerColumn[];mode:SeasonDisplayMode;games:GameStatistics[];leaders:string[]}){
  const total=isTotal(metric,mode),time=metric.unit==='ms'&&!total,choice=metric.kind==='category';
  const lanes=columns.map(column=>({column,value:column.row?.values[metric.id],games:contributingGames(games,column.playerId,metric,column.row?.values[metric.id])}));
  const present=lanes.filter(lane=>hasValue(lane.value,metric)),missing=lanes.filter(lane=>!hasValue(lane.value,metric));
  if(metric.leader)present.sort((a,b)=>(a.value!.value!-b.value!.value!)*(metric.leader==='min'?1:-1));
  const marks=total||choice?[]:present.flatMap(lane=>lane.games.map(game=>game.value!)),all=[...marks,...present.flatMap(lane=>lane.value!.value??[])];
  // Times begin where the first one falls; amounts always begin at zero, so a bar is as long as its figure.
  const low=time?Math.min(...all):Math.min(0,...all),high=Math.max(...all),ticks=!choice&&all.length?scaleTicks(low,high,metric):[];
  const from=ticks[0],to=ticks.at(-1)!,at=(value:number)=>`${(100*(value-from)/((to-from)||1)).toFixed(2)}%`;
  return <div className="scale-lanes">
    {present.map(({column,value,games:own})=><div key={column.playerId} className="scale-lane" data-leader={leaders.includes(column.playerId)||undefined}><RetainerName column={column}/>
      {choice?<Choices games={own}/>:<><span className="scale-track" style={{'--field':pigment(column.playerId)[0],'--at':at(value!.value!)} as CSSProperties} aria-hidden="true">
        {ticks.map(tick=><i key={tick} className="scale-tick" style={{left:at(tick)}}/>)}{!time&&<i className="scale-bar"/>}
        {!total&&own.map(({game,value:single})=><i key={game.matchId+game.gameId} className="scale-game" style={{left:at(single!)}}/>)}<i className="scale-mark"/></span>
        <b>{writeValue(value!,metric)}</b></>}</div>)}
    {ticks.length>0&&<div className="scale-lane scale-axis" aria-hidden="true"><span/><span className="scale-track">{ticks.map(tick=><small key={tick} style={{left:at(tick)}}>{writeFigure(tick,metric)}</small>)}</span><span/></div>}
    {missing.map(({column})=><div key={column.playerId} className="scale-lane scale-missing"><RetainerName column={column}/><span>{missingReason(games,column.playerId,metric)}</span></div>)}
  </div>;
}

/** The drawing beneath an opened row, beside its method. */
export function StatisticScale({metric,label,columns,mode,games,leaders,difference}:{metric:SeasonMetricDefinition;label:string;columns:LedgerColumn[];mode:SeasonDisplayMode;games:GameStatistics[];leaders:string[];difference:string}){
  const total=isTotal(metric,mode),measured=columns.some(column=>hasValue(column.row?.values[metric.id],metric));
  return <div className="statistic-scale">
    <div className="scale-method"><p>{metric.hint}.{metric.eligibility==='team'&&!/team/i.test(metric.hint)?' Only Games with an ally count.':''}{mode==='allTime'&&metric.kind==='number'?total?' Added up over the Season.':' This figure cannot be added up, so it stays as it is per Battle.':''}</p>{difference&&<p className="scale-difference">{difference}</p>}
      {metric.kind!=='category'&&measured&&<p className="scale-key">{!total&&<span><i className="scale-game"/>One Game</span>}<span><i className="scale-mark"/>{total?'Season total':metric.aggregation==='median'?'Median':'Mean'}</span>{metric.leader&&!total&&<span>{metric.leader==='min'?metric.unit==='ms'?'Further left is faster':'Lower is better':'Further right is higher'}</span>}</p>}</div>
    <ScaleLanes metric={metric} columns={columns} mode={mode} games={games} leaders={leaders}/><span className="visually-hidden">{label}</span></div>;
}
