import {Fragment,useEffect,useId,useMemo,useRef,useState,type CSSProperties,type RefObject} from 'react';
import {ChevronDown,Crown} from 'lucide-react';
import type {Category,FeaturedRecord} from '../domain/statistics';
import {type SeasonDisplayMode,type SeasonMetricDefinition,type SeasonStatisticsExperience} from '../domain/seasonStatistics';
import {MIN_QUALIFIED_BATTLES,bestGame,formatBest,hasValue,qualificationStatus,readDifference,readingNote,recordOf,sharedStatus,writeFigure,writeValue,type CohortComparison,type LedgerColumn} from '../domain/statisticsReading';
import {ColumnShield,StatisticScale} from './StatisticScale';

interface TacticalFamily{label:string;ids:string[];}
const tacticalFamilies:Record<Category,TacticalFamily[]>={
  Opening:[{label:'Age Progression',ids:['feudal','castle','imperial','villagers10']},{label:'Opening Intent',ids:['buildOrderExecution','firstMilitaryUnit','commands5','scouting']},{label:'Foundations & Safety',ids:['tcIdle','earlyWalls','loom','housesBeforeFeudal','darkAgeGap','firstMiningCamp','firstLumberCamp','wallStyle']}],
  Economy:[{label:'Growth & Town Centres',ids:['villagerRequests','villagers20','townCenters','secondTC','economyBuildings']},{label:'Commitment & Farming',ids:['total','horseCollar','farmsPlaced','farmsBeforeCastle','boarsLured','ecoMilitary20']},{label:'Technology & Exchange',ids:['economyTechs','housesBuilt','marketSales','marketPurchases','tradeUnits','tributeSent','tributeReceived']}],
  Military:[{label:'Muster & Commitment',ids:['unitRequests','militaryCommitment','militaryBuildingsCastle','army10','army15','army20']},{label:'Engagements',ids:['battlesFought','battleTime','greatBattles','raidsOut','raidsIn']},{label:'Allied Action',ids:['reinforcements','cooperation','assistsOut']},{label:'Fortification & Upgrades',ids:['castles','firstCastle','militaryTechs','blacksmith30']}],
  'Map Presence':[{label:'Reach & Pressure',ids:['mapCoverage','enemySide','contact']},{label:'Footholds & Expansion',ids:['forward','forwardEco','expansions','walls','towers']},{label:'Control & Objectives',ids:['goldControl','relics','firstRelic']}],
  Execution:[{label:'Tempo',ids:['apm','firstCommand','longestInactivity']},{label:'Response',ids:['response','garrisonsDuringRaids']},{label:'Battle Control',ids:['ecoActionsFights','townBell','backToWork']}]};
const metricDisplayLabels:Record<string,string>={villagers10:'Villager Queue Estimate at 10 Minutes',commands5:'Commands by Minute 5',scouting:'Scout Command Coverage by Minute 5',villagers20:'Villager Queue Estimate at 20 Minutes',ecoMilitary20:'Economy–Military Ratio at 20 Minutes',militaryBuildingsCastle:'Military Placements before Castle Click',blacksmith30:'Supported Blacksmith Requests by Minute 30',army10:'Net Queue Commitment by Minute 10',army15:'Net Queue Commitment by Minute 15',army20:'Net Queue Commitment by Minute 20'};
export const displayMetricLabel=(metric:SeasonMetricDefinition)=>metricDisplayLabels[metric.id]??metric.label;

function metricFamilies(category:Category,metrics:SeasonMetricDefinition[]){
  const byId=new Map(metrics.map(metric=>[metric.id,metric] as const)),claimed=new Set(tacticalFamilies[category].flatMap(family=>family.ids));
  const families=tacticalFamilies[category].map(family=>({label:family.label,metrics:family.ids.flatMap(id=>byId.get(id)??[])}));
  return [...families,{label:'Further Record',metrics:metrics.filter(metric=>!claimed.has(metric.id))}].filter(family=>family.metrics.length);
}

const columnClass=(column:LedgerColumn)=>[column.viewer?'ledger-mine':'',column.emperor?'emperor':''].filter(Boolean).join(' ')||undefined;
const marker=(column:LedgerColumn)=>[column.viewer?'You':'',column.emperor?'Emperor':column.rank?`#${column.rank}`:column.viewer?'':'Unranked'].filter(Boolean).join(' · ');

function RetainerHead({column,openPlayer}:{column:LedgerColumn;openPlayer:(id:string)=>void}){
  const {row}=column;
  return <th scope="col" role="columnheader" className={columnClass(column)}><div className="ledger-retainer">
    <ColumnShield column={column}/>
    <span className="ledger-marker">{column.emperor&&<Crown size={13} aria-hidden="true"/>}{marker(column)}</span>
    <button type="button" className="ledger-name" onClick={()=>openPlayer(column.playerId)}>{column.name}</button>
    <small>{row?`${row.battles} ${row.battles===1?'Battle':'Battles'}${row.games===row.battles?'':` · ${row.games} Games`}`:'No Battles here'}</small></div></th>;
}

function MetricCell({column,metric,label,comparison,shared,engine,records,select}:{column:LedgerColumn;records?:FeaturedRecord[];metric:SeasonMetricDefinition;label:string;comparison:CohortComparison;shared:string|null;engine:SeasonStatisticsExperience;select:(playerId:string,metric:SeasonMetricDefinition)=>void}){
  const value=column.row?.values[metric.id],leader=comparison.ids.includes(column.playerId);
  const best=useMemo(()=>bestGame(engine.games,column.playerId,metric),[engine,column.playerId,metric]);
  const record=best&&recordOf(records,column.playerId,metric,best.value);
  const className=[leader?'ledger-leading':'',columnClass(column)??''].filter(Boolean).join(' ')||undefined;
  if(!hasValue(value,metric))return <td role="cell" className={className}><span className="value-empty"><span aria-hidden="true">—</span><span className="visually-hidden">Not measured</span></span></td>;
  const formatted=writeValue(value,metric),status=qualificationStatus(metric,value,comparison,column.playerId);
  const complete=value.completeBattles??0,battles=value.eligibleBattles??0,games=value.observedGames??0;
  return <td role="cell" className={className}><button type="button" className="ledger-value" aria-label={`${column.name}, ${label}: ${formatted}${best?`, ${record?'Season record '+writeFigure(best.value,metric):formatBest(best,metric)}`:''}. ${status?.detail??''} View evidence.`} onClick={()=>select(column.playerId,metric)}>
    <span className="value-line">{leader&&<span className="lead-lozenge"/>}<span className={'value-figure'+(metric.kind==='category'?' words':'')}>{metric.kind==='category'?value.text:formatted}</span></span>
    {metric.kind==='category'&&value.sharePercent!=null&&<small>{value.sharePercent.toFixed(0)}% of Battles</small>}
    {best&&<small className={'value-best'+(record?' value-record':'')}>{record?<><i aria-hidden="true"/>Record {writeFigure(best.value,metric)}</>:formatBest(best,metric)}</small>}
    {complete!==battles&&<small className="value-status">{complete} of {battles} Battles measured</small>}
    {games<value.eligibleGames&&games!==complete&&<small className="value-status">{games} of {value.eligibleGames} Games</small>}
    {!!value.excludedModels?.length&&<small className="value-status">Compatible model only</small>}
    {!!status?.short&&status.short!==shared&&<small className={leader||status.short.startsWith('Few Battles')&&complete!==battles?'visually-hidden':'value-status'}>{status.short}</small>}
  </button></td>;
}

/** The names of the columns stay in sight below the navigation while the ledger is read. */
function PinnedNames({columns,table,scroller}:{columns:LedgerColumn[];table:RefObject<HTMLTableElement|null>;scroller:RefObject<HTMLDivElement|null>}){
  const strip=useRef<HTMLDivElement>(null),[widths,setWidths]=useState<number[]>([]),[shown,setShown]=useState(false);
  useEffect(()=>{
    const head=table.current?.tHead,box=scroller.current;
    if(!head||!box||typeof ResizeObserver==='undefined')return;
    const measure=()=>setWidths([...head.rows[0].cells].map(cell=>cell.getBoundingClientRect().width));
    const follow=()=>{if(strip.current)strip.current.scrollLeft=box.scrollLeft;};
    const look=()=>{const top=strip.current?.getBoundingClientRect().top??0;setShown(head.getBoundingClientRect().bottom<top+8&&box.getBoundingClientRect().bottom>top+130);follow();};
    const observer=new ResizeObserver(measure);observer.observe(head);observer.observe(box);
    box.addEventListener('scroll',follow,{passive:true});window.addEventListener('scroll',look,{passive:true});look();
    return()=>{observer.disconnect();box.removeEventListener('scroll',follow);window.removeEventListener('scroll',look);};
  },[columns,table,scroller]);
  return <div className="ledger-pinned" data-shown={shown||undefined} aria-hidden="true"><div ref={strip} style={{'--pin':`${widths[0]??0}px`} as CSSProperties}>
    <span className="ledger-pinned-label" style={{width:widths[0]}}/>
    {columns.map((column,index)=><span key={column.playerId} className={columnClass(column)} style={{width:widths[index+1]}}>
      <ColumnShield column={column}/><b>{column.name}</b></span>)}</div></div>;
}

/** One continuous ledger. A row opens into its drawing and its method; a figure opens its evidence. */
export function ComparisonLedger({category,season,metrics,columns,engine,mode,records,select,openPlayer}:{records?:FeaturedRecord[];category:Category;season:string;metrics:SeasonMetricDefinition[];columns:LedgerColumn[];engine:SeasonStatisticsExperience;mode:SeasonDisplayMode;select:(playerId:string,metric:SeasonMetricDefinition)=>void;openPlayer:(id:string)=>void}){
  const [opened,setOpened]=useState(''),id=useId(),scroller=useRef<HTMLDivElement>(null),table=useRef<HTMLTableElement>(null),[more,setMore]=useState(false);
  const comparisons=useMemo(()=>Object.fromEntries(metrics.map(metric=>[metric.id,engine.leaderComparison(metric.id,MIN_QUALIFIED_BATTLES,mode)])),[metrics,engine,mode]);
  const families=useMemo(()=>metricFamilies(category,metrics),[category,metrics]);
  const measured=columns.filter(column=>column.row),pair=measured.length===2?measured:null,span=columns.length+(pair?1:0);
  const led=Object.values(comparisons).some(comparison=>comparison.ids.length>0);
  useEffect(()=>{
    const box=scroller.current;if(!box)return;
    const look=()=>setMore(box.scrollWidth-box.clientWidth-box.scrollLeft>4);
    look();box.addEventListener('scroll',look,{passive:true});window.addEventListener('resize',look);
    return()=>{box.removeEventListener('scroll',look);window.removeEventListener('resize',look);};
  },[columns]);
  return <section className="comparison-ledger" aria-label={`${category} statistics`} data-more={more||undefined}>
    <PinnedNames columns={columns} table={table} scroller={scroller}/>
    <div ref={scroller} className="ledger-scroll"><table ref={table} role="table" className="ledger-table" style={{'--columns':columns.length} as CSSProperties}>
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" className="ledger-corner"><div><b>{category}</b><small>{season} · {measured.length} {measured.length===1?'Retainer':'Retainers'}</small></div></th>
        {columns.map(column=><RetainerHead key={column.playerId} column={column} openPlayer={openPlayer}/>)}
        {pair&&<th scope="col" role="columnheader" className="ledger-difference"><div><b>Reading the difference</b><small>From the figures beside it</small></div></th>}</tr></thead>
      <tbody role="rowgroup">{families.map((family,index)=>{
        const shared=sharedStatus(family.metrics,columns,comparisons);
        return <Fragment key={family.label}>
          <tr role="row" className="ledger-family"><th role="rowheader" scope="rowgroup" colSpan={span+1}><div><span>{family.label}</span>
            {shared?<small>{shared.replace(/(\d)\/5 Battles/,'$1 of the 5 Battles a comparison needs')}</small>:index===0&&led?<small><i className="lead-lozenge"/> leads among Retainers with 5 measured Battles</small>:null}</div></th></tr>
          {family.metrics.map(metric=>{
            const label=displayMetricLabel(metric),open=opened===metric.id,panel=`${id}-${metric.id}`;
            const empty=!columns.some(column=>hasValue(column.row?.values[metric.id],metric));
            return <Fragment key={metric.id}><tr role="row" data-open={open||undefined} className={empty?'ledger-unmeasured':undefined}>
              <th role="rowheader" scope="row"><button type="button" className="ledger-measure" aria-expanded={open} aria-controls={open?panel:undefined} onClick={()=>setOpened(open?'':metric.id)}>
                <span><span className="measure-name">{label}</span><small>{readingNote(metric,mode)}</small></span><ChevronDown size={17} aria-hidden="true"/></button></th>
              {empty?<td role="cell" colSpan={span}><span className="ledger-awaiting">Not yet measured</span></td>:<>
                {columns.map(column=><MetricCell key={column.playerId} column={column} metric={metric} label={label} comparison={comparisons[metric.id]} shared={shared} engine={engine} records={records} select={select}/>)}
                {pair&&<td role="cell" className="ledger-difference">{readDifference(metric,mode,pair[0],pair[1],engine.games)}</td>}</>}
            </tr>{open&&<tr role="row" className="ledger-reading" id={panel}><td role="cell" colSpan={span+1}><StatisticScale metric={metric} label={label} columns={columns} mode={mode} games={engine.games} leaders={comparisons[metric.id].ids}
              difference={pair&&!empty?readDifference(metric,mode,pair[0],pair[1],engine.games):''}/></td></tr>}</Fragment>;
          })}</Fragment>;
      })}</tbody></table></div></section>;
}
