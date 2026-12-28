import {formatSeasonRecord,formatSeasonValue,seasonMetricEligible,type SeasonAggregatePlayer,type SeasonAggregateValue,type SeasonDisplayMode,type SeasonMetricDefinition,type SeasonStatisticsExperience} from './seasonStatistics';
import type {FeaturedRecord,GameStatistics} from './statistics';
import {formatName,type PlayerRecord} from './league';

/** How the Record Office puts measurements into words and order. It measures and qualifies nothing itself. */
type TextPlayer=GameStatistics['players'][number]&{seasonText?:Record<string,string|null>};
export type CohortComparison=ReturnType<SeasonStatisticsExperience['leaderComparison']>;
export const MIN_QUALIFIED_BATTLES=5;

export interface LedgerColumn{playerId:string;name:string;rank?:number;row:SeasonAggregatePlayer|null;emperor:boolean;viewer:boolean;}

/** The viewer, the Emperor, then the standing from first to last. Whoever has nothing in the selection comes last. */
export function ledgerColumns(rows:SeasonAggregatePlayer[],standings:PlayerRecord[],emperor:PlayerRecord|null,viewerId?:string):LedgerColumn[]{
  const byId=new Map(rows.map(row=>[row.playerId,row] as const)),known=new Map<string,LedgerColumn>();
  const add=(player:{playerId:string;steamName:string;rank?:number})=>known.has(player.playerId)||known.set(player.playerId,{playerId:player.playerId,name:byId.get(player.playerId)?.name??player.steamName,
    rank:player.playerId===emperor?.playerId?undefined:player.rank,row:byId.get(player.playerId)??null,emperor:player.playerId===emperor?.playerId,viewer:player.playerId===viewerId});
  if(emperor)add(emperor);
  standings.forEach(add);
  [...rows].sort((a,b)=>a.name.localeCompare(b.name)).forEach(row=>add({playerId:row.playerId,steamName:row.name}));
  const place=(column:LedgerColumn)=>column.viewer?0:!column.row?3:column.emperor?1:2;
  return [...known.values()].sort((a,b)=>place(a)-place(b));
}

export const hasValue=(value:SeasonAggregateValue|undefined,metric:SeasonMetricDefinition):value is SeasonAggregateValue=>
  !!value&&(metric.kind==='category'?value.text!==null:value.value!==null);

/** One player's measurement of a metric in one Game, and why it is missing. */
export function gameMetricValue(game:GameStatistics,playerId:string,metric:SeasonMetricDefinition){
  const player=game.players.find(candidate=>candidate.playerId===playerId) as TextPlayer|undefined;
  if(!player)return null;
  return metric.kind==='category'?{player,text:player.seasonText?.[metric.id]??null,value:null}:{player,text:null,value:player.values[metric.id]??null};
}

/** The best accepted Game of one player. Two measuring methods never share a best. */
export function bestGame(games:GameStatistics[],playerId:string,metric:SeasonMetricDefinition):{value:number;model:string}|null{
  if(metric.kind!=='number'||!metric.record)return null;
  const found=games.filter(game=>game.eligible).flatMap(game=>{
    const result=gameMetricValue(game,playerId,metric),model=result?.player.models[metric.id];
    return result&&typeof result.value==='number'&&Number.isFinite(result.value)&&model&&model!=='unknown'&&seasonMetricEligible(metric,game,result.player)?[{value:result.value,model}]:[];
  });
  if(!found.length||new Set(found.map(item=>item.model)).size!==1)return null;
  return {value:(metric.record==='max'?Math.max:Math.min)(...found.map(item=>item.value)),model:found[0].model};
}
/** "Best" is said only where the league holds one direction to be better. */
export const bestWord=(metric:SeasonMetricDefinition)=>metric.leader?'Best':metric.record==='min'?'Earliest':metric.unit==='ms'?'Longest':metric.unit==='percent'||metric.id==='apm'?'Highest':'Most';

/** The single Games behind a displayed figure: same player, same method, same Battles. */
export function contributingGames(games:GameStatistics[],playerId:string,metric:SeasonMetricDefinition,value:SeasonAggregateValue|undefined){
  return games.flatMap(game=>{
    const result=gameMetricValue(game,playerId,metric);
    if(!result||!value?.contributingBattleIds?.includes(game.matchId)||!seasonMetricEligible(metric,game,result.player)||
      (result.player.models[metric.id]||'unknown')!==value.selectedModel)return [];
    return result.text!==null||result.value!==null?[{game,text:result.text,value:result.value}]:[];
  });
}
/** Why a player has no figure, in the words of the recordings themselves. */
export function missingReason(games:GameStatistics[],playerId:string,metric:SeasonMetricDefinition):string{
  const own=games.flatMap(game=>gameMetricValue(game,playerId,metric)?.player??[]);
  if(!own.length)return 'No Game in this selection';
  return [...new Set(own.map(player=>player.unavailable[metric.id]).filter(Boolean))].join(' ')||'Not measured in these Games';
}

/** A measured value, a complete Battle, and a comparable peer leader are three distinct claims. */
export function qualificationStatus(metric:SeasonMetricDefinition,value:SeasonAggregateValue|undefined,comparison:CohortComparison,playerId:string):{short:string;detail:string}|null{
  if(!metric.leader||metric.kind!=='number'||!value||value.value===null)return null;
  const complete=value.completeBattles??0;
  if(!value.selectedModel||value.selectedModel==='unknown')
    return {short:'Insufficient coverage',detail:'Insufficient coverage — the measurement method is not verified. No qualified comparison is possible.'};
  if(complete===0)
    return {short:'Insufficient coverage',detail:'Insufficient coverage — 0 of 5 complete comparable Battles. The observed Game measurement stays visible but is not compared.'};
  if(complete<MIN_QUALIFIED_BATTLES)
    return {short:`Few Battles · ${complete}/5`,detail:`Few Battles — ${complete} of 5 complete comparable Battles. The source-backed value is visible but does not qualify for leadership.`};
  if(comparison.qualifiedPlayers>=2&&comparison.model&&comparison.model!==value.selectedModel)
    return {short:'Different model cohort',detail:`Different model cohort — displayed qualified peers use ${comparison.model}; your ${complete} complete Battles use ${value.selectedModel}, a different measurement model, and cannot be ranked against that cohort. Other compatible peers may exist.`};
  if(comparison.qualifiedPlayers<2)
    return {short:'No comparable peers',detail:`Insufficient coverage — No compatible qualified peer group is established for ${value.selectedModel}. Your ${complete} complete Battles remain visible.`};
  if(!comparison.ids.length)
    return {short:'Qualified tie',detail:`Qualified tie — ${comparison.qualifiedPlayers} qualified players have the same value; no distinct cohort leader is marked. Absolute Season leader not declared.`};
  if(comparison.ids.includes(playerId))
    return {short:'Cohort leader',detail:`Verified cohort leader — best among ${comparison.qualifiedPlayers} qualified players using ${value.selectedModel}. Absolute Season leader not declared.`};
  return {short:'',detail:`Qualified comparison — among ${comparison.qualifiedPlayers} qualified players using ${value.selectedModel}. Not the cohort leader; absolute Season leadership is not declared.`};
}
/** A notice of few Battles that holds for most ranked figures of a family is said once, above it. Exceptions keep their own. */
export function sharedStatus(metrics:SeasonMetricDefinition[],columns:LedgerColumn[],comparisons:Record<string,CohortComparison>):string|null{
  const all=metrics.flatMap(metric=>columns.flatMap(column=>qualificationStatus(metric,column.row?.values[metric.id],comparisons[metric.id],column.playerId)?.short??[]));
  const counts=new Map<string,number>();for(const short of all)if(short.startsWith('Few Battles'))counts.set(short,(counts.get(short)??0)+1);
  const most=[...counts].sort((a,b)=>b[1]-a[1])[0];
  return most&&most[1]>1&&most[1]>all.length/2?most[0]:null;
}

export const isTotal=(metric:SeasonMetricDefinition,mode:SeasonDisplayMode)=>mode==='allTime'&&metric.allTime==='sum';
/** How a row is worked out, and how sure the recording is of it. */
export function readingNote(metric:SeasonMetricDefinition,mode:SeasonDisplayMode):string{
  const way=metric.kind==='category'?'Most frequent':isTotal(metric,mode)?'Total':metric.aggregation==='median'?'Median':'Mean';
  const sure=/inferred|reconstructed/i.test(metric.hint)||metric.label.includes('≈')?'inferred':/estimate/i.test(metric.hint)||/estimate/i.test(metric.label)?'estimate':/score/i.test(metric.hint)&&metric.leader?'score':null;
  return sure?`${way} · ${sure}`:way;
}

const spans=new Set(['tcIdle','darkAgeGap','longestInactivity','battleTime']);
const seconds=(value:number)=>value<60?`${value} second${value===1?'':'s'}`:`${Math.floor(value/60)} min${value%60?` ${value%60} s`:''}`;
/** The distance between two figures as they are displayed, so the sentence never contradicts the table. */
function distance(own:number,other:number,metric:SeasonMetricDefinition):string|null{
  if(metric.unit==='ms'){
    const gap=Math.round(own/1000)-Math.round(other/1000);
    return gap?`${seconds(Math.abs(gap))} ${gap<0?spans.has(metric.id)?'shorter':'earlier':spans.has(metric.id)?'longer':'later'}`:null;
  }
  const digits=metric.unit==='ratio'?2:metric.unit==='number'&&Math.max(Math.abs(own),Math.abs(other))>=1000?0:1,gap=Number((Number(own.toFixed(digits))-Number(other.toFixed(digits))).toFixed(digits));
  if(!gap)return null;
  if(metric.unit==='seconds')return `${Math.abs(gap)} seconds ${gap<0?'shorter':'longer'}`;
  return `${Math.abs(gap).toLocaleString('en-GB')}${metric.unit==='percent'?' points':''} ${gap<0?'lower':'higher'}`;
}
/** One plain sentence about two Retainers. It compares only what the same method measured in full. */
export function readDifference(metric:SeasonMetricDefinition,mode:SeasonDisplayMode,own:LedgerColumn,other:LedgerColumn,games:GameStatistics[]):string{
  const a=own.row?.values[metric.id],b=other.row?.values[metric.id],who=own.viewer?'Your':own.name+'’s';
  if(!hasValue(a,metric)&&!hasValue(b,metric))return '';
  if(!hasValue(a,metric)||!hasValue(b,metric))return `Measured for ${(hasValue(a,metric)?own:other).name} only.`;
  if(metric.kind==='category')return a.text===b.text?'The same choice.':'Different choices.';
  if(a.selectedModel!==b.selectedModel||a.selectedModel==='unknown')return 'Measured in two different ways, so not compared.';
  if([a,b].some(value=>!value.completeBattles||value.completeBattles!==value.eligibleBattles))return 'Not measured in every Battle, so not yet compared.';
  const way=isTotal(metric,mode)?'total':metric.aggregation==='median'?'median':'mean',gap=distance(a.value!,b.value!,metric);
  const bestA=bestGame(games,own.playerId,metric),bestB=bestGame(games,other.playerId,metric);
  const bestGap=bestA&&bestB&&bestA.model===a.selectedModel&&bestB.model===a.selectedModel?distance(bestA.value,bestB.value,metric):null;
  const turned=bestGap&&gap&&Math.sign(bestA!.value-bestB!.value)!==Math.sign(a.value!-b.value!);
  const sentence=gap?`${who} ${way} is ${gap}.`:`The same ${way}.`;
  return turned?`${sentence} ${own.viewer?'Your':'The'} ${bestWord(metric).toLowerCase()} Game is ${bestGap}.`:sentence;
}
/** Figures from a thousand on are written with a separator and without a decimal. */
const large=(value:number|null,metric:SeasonMetricDefinition)=>metric.unit==='number'&&value!==null&&Math.abs(value)>=1000?Math.round(value).toLocaleString('en-GB'):null;
export const writeFigure=(value:number,metric:SeasonMetricDefinition)=>large(value,metric)??formatSeasonRecord(value,metric);
export const writeValue=(value:SeasonAggregateValue,metric:SeasonMetricDefinition)=>large(value.value,metric)??formatSeasonValue(value,metric);
export const formatBest=(best:{value:number},metric:SeasonMetricDefinition)=>`${bestWord(metric)} ${writeFigure(best.value,metric)}`;

/** Round marks for a shared scale. Times fall on whole seconds and minutes. */
export function scaleTicks(low:number,high:number,metric:SeasonMetricDefinition):number[]{
  const span=Math.max(high-low,metric.unit==='ms'?1000:1e-6),raw=span/4;
  const step=metric.unit==='ms'?[1,2,5,10,15,30,60,120,300,600,900,1800].map(value=>value*1000).find(value=>value>=raw)??3600000:
    (power=>[1,2,2.5,5,10].map(value=>value*power).find(value=>value>=raw*.999)!)(10**Math.floor(Math.log10(raw)));
  const first=Math.floor(low/step+1e-9),last=Math.ceil(high/step-1e-9);
  return Array.from({length:Math.max(1,last-first)+1},(_,index)=>Number(((first+index)*step).toPrecision(12)));
}

/** The records that rest on the same measure as a row of the ledger. */
const recordMeasures:Record<string,string>={feudal:'FEUDAL',castle:'CASTLE',imperial:'IMPERIAL',farmsPlaced:'FARMS',villagers20:'VILLAGERS_20',total:'COMMITTED_GAME',raidsOut:'RAIDS',assistsOut:'ASSISTS',castles:'CASTLES',battlesFought:'BATTLES',forward:'FORWARD',expansions:'ECO_ZONES',apm:'APM',response:'RAID_RESPONSE',ecoActionsFights:'BATTLE_ECO'};
/** The Season record a player holds with this very figure. A different figure is never called the record, even for its holder. */
export function recordOf(records:FeaturedRecord[]|undefined,playerId:string,metric:SeasonMetricDefinition,best:number):FeaturedRecord|null{
  const record=records?.find(row=>row.code==='AR2_REC_'+recordMeasures[metric.id]);
  if(!record||record.value===null||!record.holders.some(holder=>holder.playerId===playerId))return null;
  const held=metric.unit==='ms'?record.value*1000:record.value;
  return writeFigure(held,metric)===writeFigure(best,metric)?record:null;
}

/** The settings Games are compared under, by the map they were really played on. */
export function contextLabel(key:string,games:readonly GameStatistics[]=[]):string{
  const separator=key.indexOf(' · ');
  try{
    const config=JSON.parse(key.slice(separator+3)),pool:string[]=config.maps?.pool??[],alone=config.recordScope&&games.find(game=>game.contextKey===key);
    const map=pool.join(', ')||(config.recordScope?'Map not proven'+(alone&&alone.orderAtMs>0?' · '+new Date(alone.orderAtMs).toLocaleDateString(undefined,{day:'numeric',month:'short'}):''):'Any map');
    const settings=Object.entries(config.additionalSettings??{}).map(([name,value])=>`${name}: ${value}`).join(', ');
    return `${formatName(key.slice(0,separator))} · ${map}${settings?` · ${settings}`:''}`;
  }catch{return key;}
}
/** Whether a Game may stand beside others. Only a settled one does; one under review joins when the reader asks for it, and never on another map than the announced. */
export type GameComparison='SETTLED'|'AWAITING_REVIEW'|'OTHER_MAP'|'EXCLUDED';
export const gameComparison=(game:GameStatistics):GameComparison=>game.comparison??(game.eligible?'SETTLED':game.sourceMeasurementsEligible&&game.exclusionReason==='Official Game result pending'?'AWAITING_REVIEW':'EXCLUDED');
/** What a Game left out of the comparison is waiting for. */
export function reviewLabel(game:GameStatistics):string{
  const map=game.playedMap;
  return [formatName(game.format),map?.name??'Map not proven','under review',gameComparison(game)==='OTHER_MAP'&&map?.announced?.length?map.announced.join(' or ')+' required':null].filter(Boolean).join(' · ');
}
