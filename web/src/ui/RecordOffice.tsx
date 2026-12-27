import {lazy,Suspense,useEffect,useMemo,useState,type ComponentType} from 'react';
import {ArrowUpRight,BookOpen,Castle,ChevronDown,Clock,Coins,Cross,Flag,Gem,Hammer,HandHelping,RefreshCw,Scroll,Shield,Swords,Users,Wheat,type LucideIcon} from 'lucide-react';
import type {Category,StatisticsDataset} from '../domain/statistics';
import {SEASON_CATEGORIES,SeasonStatisticsExperience,seasonMetricsFor,type SeasonDisplayMode,type SeasonMetricDefinition} from '../domain/seasonStatistics';
import {ledgerColumns} from '../domain/statisticsReading';
import {formatName} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {formatRecord} from '../domain/statistics';
import type {ViewProps} from './App';
import {AofSeal} from './AofSeal';
import {ComparisonLedger} from './ComparisonLedger';
import {EvidenceDocket} from './EvidenceDocket';
import {ReckoningStatistics} from './ReckoningStatistics';
import '../season-campaign.css';
import '../record-office.css';

/** Drawn apart from the page: without them every discipline still has its name. */
const Instrument=lazy<ComponentType<{category:Category}>>(()=>import('./recordOfficeArt').then(art=>({default:art.Instrument})).catch(()=>({default:()=>null})));
const Scriptorium=lazy<ComponentType>(()=>import('./recordOfficeArt').then(art=>({default:art.Scriptorium})).catch(()=>({default:()=>null})));

const categoryHelp:Record<Category,string>={Opening:'Age progression, opening intent, early economy and defensive preparation.',Economy:'Growth, infrastructure, commitment, farming, technology and exchange.',Military:'Production, army commitment, engagements, allied action and fortification.','Map Presence':'Command reach, pressure, expansion, fortification and map objectives.',Execution:'Command tempo, inferred response behavior and control during engagements.'};

function contextLabel(key:string){
  const separator=key.indexOf(' · ');
  try{
    const config=JSON.parse(key.slice(separator+3)),maps=config.maps?.pool?.join(', ')||'Unrestricted map pool';
    const settings=Object.entries(config.additionalSettings??{}).map(([name,value])=>`${name}: ${value}`).join(', ');
    return `${formatName(key.slice(0,separator))} · ${maps}${config.recordScope?` · Battle ${config.recordScope}`:''}${settings?` · ${settings}`:''}`;
  }catch{return key;}
}
const remembered=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const remember=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{/* The choice then lasts for this visit. */}};

function useSeasonStatistics(repository:ViewProps['repository'],seasonId:string,revision:string){
  const [dataset,setDataset]=useState<StatisticsDataset|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  useEffect(()=>{
    let current=true;setDataset(null);setError('');
    repository.statisticsExperience({seasonId}).then(data=>{if(current)setDataset(data);}).catch(error=>{if(current)setError(error instanceof Error?error.message:'Statistics could not be loaded.');});
    return()=>{current=false;};
  },[repository,seasonId,revision,reload]);
  return {dataset,error,retry:()=>setReload(value=>value+1)};
}

function Disciplines({category,onChange}:{category:Category;onChange:(category:Category)=>void}){
  return <nav className="office-disciplines" aria-label="Statistics categories">{SEASON_CATEGORIES.map(item=>
    <button key={item} type="button" aria-pressed={item===category} aria-label={`${item}. ${categoryHelp[item]}`} onClick={()=>onChange(item)}>
      <Suspense fallback={<svg className="office-instrument" viewBox="0 0 72 72" aria-hidden="true"/>}><Instrument category={item}/></Suspense><span>{item}</span></button>)}</nav>;
}

const recordMarks:Record<string,string|LucideIcon>={FEUDAL:'II',CASTLE:'III',IMPERIAL:'IV',FARMS:Wheat,VILLAGERS_20:Users,COMMITTED_GAME:Coins,RAIDS:Flag,ASSISTS:HandHelping,BATTLES:Swords,FORWARD:Castle,GOLD:Gem,RELICS:Cross,APM:Clock,RAID_RESPONSE:Shield,BATTLE_ECO:Hammer};
/** An engraved mark: open ink while unclaimed, a bronze seal for the Season, a gilded one for the league. */
function RecordSeal({code,state}:{code:string;state:'unclaimed'|'season'|'league'}){
  const Mark=recordMarks[code.replace(/^AR2_REC_/,'')]??Scroll;
  return <i className="record-seal" data-state={state} aria-hidden="true">{typeof Mark==='string'?<b data-numeral={Mark}/>:<Mark strokeWidth={1.5}/>}</i>;
}

/** The three featured records of a category, as the league keeps them. Nothing is worked out here. */
function SeasonRecords({records,category,openMatch}:{records:StatisticsDataset['records'];category:Category;openMatch:(id:string)=>void}){
  const [open,setOpen]=useState(()=>remembered('aof-statistics-records')!=='closed');
  const season=records?.season.filter(record=>record.tab===category)??[];
  return <section className="office-records" aria-label={`${category} records`}>
    <h2 className="records-heading"><button type="button" aria-expanded={open} onClick={()=>{setOpen(!open);remember('aof-statistics-records',open?'closed':'open');}}>
      <span>Season Records</span><small>{records?'Official Games · equal settings · land maps':'The records could not be loaded. The Statistics below are complete.'}</small><ChevronDown size={18} aria-hidden="true"/></button></h2>
    {open&&season.length>0&&<div className="season-record-grid">{season.map(record=>{
      const league=records!.league.find(row=>row.code===record.code),holder=record.holders[0];
      const same=!!league&&league.value!==null&&league.value===record.value&&record.holders.some(own=>league.holders.some(row=>row.playerId===own.playerId));
      const benchmark=league?.value==null?'No league record yet':same?'Also the league record':
        `League record ${formatRecord(league.value,league.unit)} · ${league.holders.map(row=>row.name).join(' / ')}`;
      if(record.value===null||!holder)return <article key={record.code} className="season-record unclaimed"><RecordSeal code={record.code} state="unclaimed"/>
        <strong>{record.name}</strong><b><span>Unclaimed</span><span className="visually-hidden">—</span></b><small className="record-benchmark">{benchmark}</small></article>;
      const value=formatRecord(record.value,record.unit);
      return <button type="button" key={record.code} className="season-record" disabled={!holder.matchId} onClick={()=>holder.matchId&&openMatch(holder.matchId)} aria-label={`${record.name}: ${record.holders.map(row=>row.name).join(' and ')}, ${value}. ${benchmark}. Open source Battle.`}>
        <RecordSeal code={record.code} state={same?'league':'season'}/>
        <strong>{record.name}</strong><em>{holder.name}{record.holders.length>1?` · ${record.holders.length} tied`:''}</em><b>{value}</b>
        <small className="record-source">Source Battle<ArrowUpRight size={13} aria-hidden="true"/></small>
        <small className="record-benchmark">{benchmark}</small></button>;
    })}</div>}</section>;
}

function MethodEligibility({mode,preview,unavailableGames}:{mode:SeasonDisplayMode;preview:boolean;unavailableGames:number}){
  return <details className="office-method"><summary><BookOpen size={16} aria-hidden="true"/><span>Method &amp; eligibility</span><ChevronDown size={16} aria-hidden="true"/></summary><div>
    <p><strong>How a figure is made</strong>{mode==='perBattle'?'Per Battle gives each Battle equal weight: counts are averaged over the Games of a Battle, then across Battles. APM is weighted by the length of each Game, and raid response pools every single response. Times are medians.':'Season total adds up what can be added within this Season. Times, percentages, rates and readings at one moment keep one observation per Battle and are never summed. It is not a total across Seasons.'}</p>
    <p><strong>Who leads</strong>A leader is marked among Retainers with at least five fully measured Battles, all measured the same way. It is not a Season title. A Battle whose official result is pending may contribute measurements, but names no winner. Rows for teams need an ally on the same side.</p>
    <p><strong>What a recording proves</strong>Units queued, buildings placed and technologies requested are orders, not proof of completion. Detected raids and engagements do not prove damage or kills. A missing measurement stays missing and is never counted as zero. Different measuring methods are never averaged together.</p>
    <p><strong>Records</strong>Each record is one best Game across all formats, for the Season and for the league. It needs an official result and settings that allow it, so the filters and the Per Battle choice do not change it. Water maps hold records of their own. The ages are read from the recording’s orders and so are inferred.</p>
    {preview&&<p><strong>Illustrative preview</strong>Sample values are synthetic and exist only to exercise the presentation.</p>}
    {unavailableGames>0&&<p><strong>Coverage</strong>{unavailableGames} completed {unavailableGames===1?'Game is':'Games are'} awaiting usable statistics, so record and lead claims remain conservative.</p>}
  </div></details>;
}

/** The Imperial Record Office: five disciplines, their records, and the ledger that compares the Retainers. */
export function SeasonStatisticsView({snapshot,preview,repository,openPlayer,openMatch}:Pick<ViewProps,'snapshot'|'preview'|'repository'|'openPlayer'|'openMatch'>){
  const revision=JSON.stringify(snapshot.matches.map(match=>[match.matchId,match.status,match.result?.revision]));
  const {dataset,error,retry}=useSeasonStatistics(repository,snapshot.season?.seasonId??'unavailable',revision);
  const [category,setCategory]=useState<Category>(()=>{const stored=remembered('aof-statistics-category') as Category;return SEASON_CATEGORIES.includes(stored)?stored:'Opening';});
  const [format,setFormat]=useState('all'),[context,setContext]=useState('all'),[mode,setMode]=useState<SeasonDisplayMode>('perBattle');
  const [inspect,setInspect]=useState<{playerId:string;metric:SeasonMetricDefinition}|null>(null);
  const games=useMemo(()=>dataset?.games.filter(game=>game.affectsSeason)??[],[dataset]);
  const filtered=useMemo(()=>games.filter(game=>(format==='all'||game.format===format)&&(context==='all'||game.contextKey===context)),[games,format,context]);
  const engine=useMemo(()=>new SeasonStatisticsExperience(filtered,dataset?.games??[]),[filtered,dataset]);
  const viewerId=snapshot.viewer?.playerId;
  const columns=useMemo(()=>ledgerColumns(engine.aggregate(mode),snapshot.standings,snapshot.emperor,viewerId),[engine,mode,snapshot.standings,snapshot.emperor,viewerId]);
  const title=<h1 className="visually-hidden">Statistics</h1>;

  if(error)return <section className="record-office">{title}<div className="alert" role="alert"><span>{error}</span><button onClick={retry}>Retry</button></div></section>;
  if(!dataset)return <section className="record-office">{title}<div className="office-loading" role="status"><AofSeal variant="simple" tone="quiet" size={82} animate/><span>The scribes open the ledger…</span></div></section>;
  if(!games.length)return <section className="record-office">{title}<div className="office-unwritten"><Suspense fallback={null}><Scriptorium/></Suspense>
    <div><h2>The first page remains unwritten</h2><p>When the first eligible Battle has been analysed, the Imperial scribes begin their account of the Season.</p></div></div></section>;

  const pending=engine.games.filter(game=>!game.eligible&&game.sourceMeasurementsEligible).length;
  const contexts=[...new Set(games.filter(game=>format==='all'||game.format===format).map(game=>game.contextKey))];
  const reckoning=category==='Military'&&dataset.reckoning?.filter(battle=>format==='all'&&context==='all'||filtered.some(game=>game.matchId===battle.matchId));
  return <section className="record-office" data-wide={columns.length>8||undefined}>{title}
    <Disciplines category={category} onChange={next=>{setCategory(next);setInspect(null);remember('aof-statistics-category',next);}}/>
    <SeasonRecords records={dataset.records} category={category} openMatch={openMatch}/>
    <div className="office-tools" role="group" aria-label="Statistics controls">
      <div className="office-scope" role="group" aria-label="Statistics view">{([['perBattle','Per Battle'],['allTime','Season total']] as const).map(([id,label])=>
        <button key={id} type="button" aria-pressed={mode===id} onClick={()=>{setMode(id);setInspect(null);}}>{label}</button>)}</div>
      <div className="office-filters">
        <label><span>Format</span><select value={format} onChange={event=>{setFormat(event.target.value);setContext('all');setInspect(null);}}><option value="all">All formats</option>{[...new Set(games.map(game=>game.format))].sort().map(item=><option key={item} value={item}>{formatName(item)}</option>)}</select></label>
        <label><span>Comparison</span><select value={context} onChange={event=>{setContext(event.target.value);setInspect(null);}}><option value="all">All approved settings</option>{contexts.map(item=><option key={item} value={item}>{contextLabel(item)}</option>)}</select></label></div>
      <span className="office-count">{engine.battleCount} {engine.battleCount===1?'Battle':'Battles'} · {engine.games.length} {engine.games.length===1?'Game':'Games'}{pending>0&&<> · {pending} official result pending</>}</span>
      <button type="button" className="office-refresh" aria-label="Refresh season statistics" onClick={retry}><RefreshCw size={17}/></button>
    </div>
    <ComparisonLedger key={category} category={category} season={`Season ${numeral(snapshot.seasonPlan?.number??1)}`} metrics={seasonMetricsFor(category)} columns={columns} engine={engine} mode={mode}
      select={(playerId,metric)=>setInspect({playerId,metric})} openPlayer={openPlayer}/>
    {!!reckoning&&<div className="office-reckoning"><ReckoningStatistics battles={reckoning} names={new Map(snapshot.players.map(player=>[player.playerId,player.steamName]))} openBattle={openMatch}/></div>}
    <MethodEligibility mode={mode} preview={preview} unavailableGames={dataset.unavailableGames}/>
    {inspect&&<EvidenceDocket selection={inspect} name={columns.find(column=>column.playerId===inspect.playerId)?.name??inspect.playerId} engine={engine} mode={mode} close={()=>setInspect(null)} openMatch={openMatch}/>}
  </section>;
}
