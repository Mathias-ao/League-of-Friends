import {useMemo,useState,type CSSProperties,type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';
import type {Category} from '../domain/statistics';
import {AGES,ARMS,armyMix,mapReach,percentages,raidHours,villagerGrowth} from '../domain/disciplineGraphs';
import {remember,remembered} from '../domain/remember';
import {seasonMetric,type SeasonStatisticsExperience} from '../domain/seasonStatistics';
import {MIN_QUALIFIED_BATTLES,contributingGames,hasValue,scaleTicks,writeFigure,type LedgerColumn} from '../domain/statisticsReading';
import {RetainerName,ScaleLanes} from './StatisticScale';

type Props={columns:LedgerColumn[];engine:SeasonStatisticsExperience};
interface Graph{title:string;about:string;note:string;body:ReactNode}
const left=(share:number)=>`${(100*share).toFixed(2)}%`;

/** Three Ages side by side, each on its own clock, so that a single fast Game stands out as clearly as the median. */
function AgeRace({columns,engine}:Props):Graph|null{
  const ages=AGES.map(seasonMetric).flatMap(metric=>{
    const lanes=new Map(columns.flatMap(column=>{const value=column.row?.values[metric.id];return hasValue(value,metric)?[[column.playerId,{median:value.value!,games:contributingGames(engine.games,column.playerId,metric,value)}] as const]:[];}));
    const all=[...lanes.values()].flatMap(lane=>[lane.median,...lane.games.map(game=>game.value!)]);
    if(!all.length)return [];
    const ticks=scaleTicks(Math.min(...all),Math.max(...all),metric),span=ticks.at(-1)!-ticks[0];
    return [{metric,lanes,ticks,fastest:Math.min(...[...lanes.values()].flatMap(lane=>lane.games.map(game=>game.value!))),at:(value:number)=>left((value-ticks[0])/span)}];
  });
  const retainers=columns.filter(column=>ages.some(age=>age.lanes.has(column.playerId)));
  if(!ages.length)return null;
  return {title:'The Race through the Ages',about:'Every Game a small mark, the median a lozenge, the fastest measured Game ringed',note:'Read from the orders, so inferred. Each Age has its own clock.',
    body:<div className="age-race" style={{'--ages':ages.length} as CSSProperties}>
      <div className="age-lane age-names"><span/>{ages.map(({metric})=><h3 key={metric.id}>{metric.label.replace(' Age','')}</h3>)}</div>
      {retainers.map(column=><div key={column.playerId} className="age-lane"><RetainerName column={column}/>{ages.map(({metric,lanes,ticks,fastest,at})=>{
        const lane=lanes.get(column.playerId);
        return <span key={metric.id} className="scale-track" data-age={metric.id}>{ticks.map(tick=><i key={tick} className="scale-tick" style={{left:at(tick)}}/>)}
          {!lane?<em>Not measured</em>:<>{lane.games.map(({game,value})=><i key={game.matchId+game.gameId} className="scale-game" data-fastest={value===fastest||undefined} style={{left:at(value!)}}/>)}
            <i className="scale-mark" style={{left:at(lane.median)}}/><b style={{left:at(lane.median)}}><span className="visually-hidden">{metric.label}, median </span>{writeFigure(lane.median,metric)}</b>
            {lane.games.some(game=>game.value===fastest)&&<small style={{left:at(fastest)}}><span className="visually-hidden">Fastest Game </span>{writeFigure(fastest,metric)}</small>}</>}</span>;
      })}</div>)}
      <div className="age-lane age-clock" aria-hidden="true"><span/>{ages.map(({metric,ticks,at})=><span key={metric.id} className="scale-track">{ticks.map(tick=><small key={tick} style={{left:at(tick)}}>{writeFigure(tick,metric)}</small>)}</span>)}</div></div>};
}

/** One line for each Retainer. The viewer and the Emperor stand out; a name brings any other forward. */
function GrowthLines({lines}:{lines:{column:LedgerColumn;line:number[]}[]}){
  const [chosen,setChosen]=useState(''),minutes=Math.max(...lines.map(({line})=>line.length))-1;
  const ticks=scaleTicks(0,Math.max(...lines.flatMap(({line})=>line)),seasonMetric('villagers20')),top=ticks.at(-1)!,step=minutes>30?10:5;
  const kind=(column:LedgerColumn)=>chosen===column.playerId?'chosen':column.viewer?'viewer':column.emperor?'emperor':undefined;
  return <div className="growth"><div className="growth-field" aria-hidden="true">
    {ticks.map(tick=><small key={tick} className="growth-level" style={{bottom:left(tick/top)}}><span>{tick}</span></small>)}
    {Array.from({length:Math.floor(minutes/step)+1},(_,index)=><small key={index} className="growth-minute" style={{left:left(index*step/minutes)}}>{index*step}{index?' min':''}</small>)}
    <svg viewBox="0 0 1000 300" preserveAspectRatio="none">{[...lines].sort((a,b)=>Number(!!kind(a.column))-Number(!!kind(b.column))||Number(chosen===a.column.playerId)-Number(chosen===b.column.playerId)).map(({column,line})=>
      <polyline key={column.playerId} data-kind={kind(column)} points={line.map((count,minute)=>`${(1000*minute/minutes).toFixed(1)},${(300-300*count/top).toFixed(1)}`).join(' ')}/>)}</svg></div>
    <ul>{[...lines].sort((a,b)=>b.line.at(-1)!-a.line.at(-1)!).map(({column,line})=><li key={column.playerId}><button type="button" aria-pressed={chosen===column.playerId} data-kind={kind(column)}
      onClick={()=>setChosen(chosen===column.playerId?'':column.playerId)}><RetainerName column={column}/><b>{Math.round(line.at(-1)!)}<small> at {line.length-1} min</small></b></button></li>)}</ul></div>;
}
function VillageGrowth({columns,engine}:Props):Graph|null{
  const lines=columns.flatMap(column=>{const growth=villagerGrowth(engine.games,column);return growth?[{column,line:growth.line}]:[];});
  return lines.length?{title:'The Growth of the Villages',about:'Villagers requested by each minute, on average',note:'Requested, not proven to be made; lost Villagers are not subtracted. A line ends where fewer than half of the Games lasted.',body:<GrowthLines lines={lines}/>}:null;
}

function ArmsAndRaids({columns,engine}:Props):Graph|null{
  const mixes=columns.flatMap(column=>{const mix=armyMix(engine.games,column);return mix?[{column,share:percentages(mix.share)}]:[];});
  const raids=columns.flatMap(column=>{const hours=raidHours(engine.games,column);return hours?[{column,hours}]:[];});
  if(!mixes.length&&!raids.length)return null;
  const windows=Math.max(0,...raids.map(({hours})=>hours.length)),most=Math.max(.01,...raids.flatMap(({hours})=>hours.map(value=>value??0)));
  return {title:'What they field, and when they strike',about:'',note:'Units ordered and raids detected; neither proves losses',body:<div className="graph-pair">
    {mixes.length>0&&<div><h3>The army they order</h3>{mixes.map(({column,share})=><div key={column.playerId} className="graph-row"><RetainerName column={column}/><span className="army-mix">{share.map((percent,index)=>percent>0&&
      <span key={index} data-arm={index} style={{flexGrow:percent}}><span className="visually-hidden">{ARMS[index][0]} </span><b data-narrow={percent<9||undefined}>{percent}%</b></span>)}</span></div>)}
      <p className="graph-key">{ARMS.map(([name],index)=>mixes.some(({share})=>share[index]>0)&&<span key={name}><i className="arm" data-arm={index}/>{name}</span>)}</p></div>}
    {raids.length>0&&<div style={{'--windows':windows} as CSSProperties}><h3>Raids begun in each five minutes, per Game</h3>{raids.map(({column,hours})=><div key={column.playerId} className="graph-row"><RetainerName column={column}/><span className="raid-hours">{hours.map((value,index)=>value===null?<span key={index}/>:
      <b key={index} style={{'--heat':(value/most).toFixed(2)} as CSSProperties}><span className="visually-hidden">{index*5} to {index*5+5} minutes </span>{value===0?'0':value<.05?'<0.1':value.toFixed(1)}</b>)}</span></div>)}
      <div className="graph-row raid-axis" aria-hidden="true"><span/><span className="raid-hours">{Array.from({length:windows},(_,index)=><small key={index}>{index*5}</small>)}</span></div></div>}
  </div>};
}

/** Where the way to the opponent is a given share walked: the borders of the zones, in tenths of that way. */
const border=(share:number)=>{
  const a=share-.5,points:string[]=[];
  for(let beside=-10.5;beside<=10.5;beside+=.5){const b=Math.sqrt(.25-a*a);points.push(`${(5+10*Math.sign(a)*Math.abs(a)*Math.sqrt(1+(beside/10/b)**2)).toFixed(2)} ${beside.toFixed(1)}`);}
  return points;
};
const HOME=border(.35),ENEMY=border(.65),REACH=10.5;
const homeZone=`M-12 -11L${HOME.join('L')}L-12 11z`,enemyZone=`M22 -11L${ENEMY.join('L')}L22 11z`;
function ReachMap({reach,id}:{reach:NonNullable<ReturnType<typeof mapReach>>;id:string}){
  const most=Math.max(...reach.cells.map(cell=>cell[2])),field=`reach-${id.replace(/\W/g,'')}`;
  return <svg viewBox="-6 -11 22 22" aria-hidden="true"><defs><clipPath id={field}><path d={`M5 ${-REACH}L${5+REACH} 0L5 ${REACH}L${5-REACH} 0z`}/></clipPath></defs>
    <g clipPath={`url(#${field})`}><path className="zone-neutral" d="M-6 -11h22v22h-22z"/><path className="zone-home" d={homeZone}/><path className="zone-enemy" d={enemyZone}/>
      {reach.cells.map(([along,beside,weight])=><rect key={along+'/'+beside} x={along*10-.5} y={beside*10-.5} width="1.02" height="1.02" fillOpacity={(.14+.8*Math.sqrt(weight/most)).toFixed(2)}/>)}
      <path className="zone-border" d={`M${HOME.join('L')}M${ENEMY.join('L')}`}/></g>
    <path className="map-edge" d={`M5 ${-REACH}L${5+REACH} 0L5 ${REACH}L${5-REACH} 0z`}/>
    <path className="town own" d="M-1 .9V-.4L0-1.3 1-.4V.9z"/><path className="town other" d="M9 .9V-.9h.5v.5h.3v-.5h.4v.5h.3v-.5h.5V.9z"/></svg>;
}
const zones=['home','neutral','enemy'] as const;
function MapReach({columns,engine}:Props):Graph|null{
  const maps=columns.flatMap(column=>{const reach=mapReach(engine.games,column);return reach?[{column,reach,share:percentages(zones.map(zone=>reach[zone]))}]:[];});
  return maps.length?{title:'The Reach across the Map',about:'The share of orders given in each zone, and where',note:'Where orders were given, not what was seen or held',body:<>
    <ul className="reach-maps" tabIndex={0} aria-label="A map for each Retainer">{maps.map(({column,reach,share})=><li key={column.playerId}><RetainerName column={column}/><ReachMap reach={reach} id={column.playerId}/>
      <span className="reach-shares">{zones.map((zone,index)=><span key={zone} data-zone={zone}><b>{share[index]}%</b><small>{zone==='home'?'Home':zone==='neutral'?'Neutral':'Enemy'}</small></span>)}</span></li>)}</ul>
    <p className="graph-key">Home is the first 35% of the way to the nearest opponent’s starting Town Centre, enemy the last 35%, neutral the ground between. Darker means more orders.</p></>}:null;
}

function Tempo({columns,engine}:Props):Graph|null{
  const scales=['apm','response'].map(seasonMetric).filter(metric=>columns.some(column=>hasValue(column.row?.values[metric.id],metric)));
  if(!scales.length)return null;
  return {title:'Tempo and Answer',about:'Every Game a small mark, the average a lozenge',note:'APM tells how busy a hand is, not how good',body:<div className="graph-pair">{scales.map(metric=><div key={metric.id}>
    <h3>{metric.id==='apm'?'Average APM of a Game':'Time to answer a raid (median)'}</h3>
    <ScaleLanes metric={metric} columns={columns} mode="perBattle" games={engine.games} leaders={engine.leaderComparison(metric.id,MIN_QUALIFIED_BATTLES).ids}/></div>)}</div>};
}

const graphs:Record<Category,(props:Props)=>Graph|null>={Opening:AgeRace,Economy:VillageGrowth,Military:ArmsAndRaids,'Map Presence':MapReach,Execution:Tempo};

/** The signature graph of a discipline. Without evidence for it there is no graph, and the ledger follows at once. */
export function DisciplineGraph({category,columns,engine}:Props&{category:Category}){
  const [open,setOpen]=useState(()=>remembered('aof-statistics-graph')!=='closed');
  const graph=useMemo(()=>graphs[category]({columns,engine}),[category,columns,engine]);
  if(!graph)return null;
  return <section className="office-graph" aria-label={graph.title}>
    <h2><button type="button" aria-expanded={open} onClick={()=>{setOpen(!open);remember('aof-statistics-graph',open?'closed':'open');}}><span>{graph.title}</span><small>{graph.about}</small><ChevronDown size={18} aria-hidden="true"/></button></h2>
    {open&&<>{graph.body}<p className="graph-note">{graph.note}</p></>}</section>;
}
