import {lazy,Suspense,useEffect,useMemo,useState,type ComponentType} from 'react';
import {BookOpen,ChevronDown,RefreshCw} from 'lucide-react';
import type {Category,StatisticsDataset} from '../domain/statistics';
import {SEASON_CATEGORIES,SeasonStatisticsExperience,seasonMetricsFor,type SeasonDisplayMode,type SeasonMetricDefinition} from '../domain/seasonStatistics';
import {contextLabel,gameComparison,ledgerColumns,reviewLabel} from '../domain/statisticsReading';
import {formatName} from '../domain/league';
import {remember,remembered} from '../domain/remember';
import {numeral} from '../domain/pastSeasons';
import type {ViewProps} from './App';
import {AofSeal} from './AofSeal';
import {ComparisonLedger} from './ComparisonLedger';
import {DisciplineGraph} from './DisciplineGraph';
import {EvidenceDocket} from './EvidenceDocket';
import {RecordHall,RecordLine} from './RecordHall';
import {ReckoningStatistics} from './ReckoningStatistics';
import '../season-campaign.css';
import '../record-office.css';

/** Drawn apart from the page: without them every discipline still has its name. */
const Instrument=lazy<ComponentType<{name:Room}>>(()=>import('./recordOfficeArt').then(art=>({default:art.Instrument})).catch(()=>({default:()=>null})));
const Scriptorium=lazy<ComponentType>(()=>import('./recordOfficeArt').then(art=>({default:art.Scriptorium})).catch(()=>({default:()=>null})));

const categoryHelp:Record<Category,string>={Opening:'Age progression, opening intent, early economy and defensive preparation.',Economy:'Growth, infrastructure, commitment, farming, technology and exchange.',Military:'Production, army commitment, engagements, allied action and fortification.','Map Presence':'Command reach, pressure, expansion, fortification and map objectives.',Execution:'Command tempo, inferred response behavior and control during engagements.'};

function useSeasonStatistics(repository:ViewProps['repository'],seasonId:string,revision:string){
  const [dataset,setDataset]=useState<StatisticsDataset|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  useEffect(()=>{
    let current=true;setDataset(null);setError('');
    repository.statisticsExperience({seasonId}).then(data=>{if(current)setDataset(data);}).catch(error=>{if(current)setError(error instanceof Error?error.message:'Statistics could not be loaded.');});
    return()=>{current=false;};
  },[repository,seasonId,revision,reload]);
  return {dataset,error,retry:()=>setReload(value=>value+1)};
}

type Room=Category|'Records';
const ROOMS:readonly Room[]=[...SEASON_CATEGORIES,'Records'];
function Disciplines({room,onChange}:{room:Room;onChange:(room:Room)=>void}){
  return <nav className="office-disciplines" aria-label="Statistics categories">{ROOMS.map(item=>
    <button key={item} type="button" aria-pressed={item===room} aria-label={`${item}. ${item==='Records'?'Every record of the Season and the league, and who holds it.':categoryHelp[item]}`} onClick={()=>onChange(item)}>
      <Suspense fallback={<svg className="office-instrument" viewBox="0 0 72 72" aria-hidden="true"/>}><Instrument name={item}/></Suspense><span>{item}</span></button>)}</nav>;
}

function MethodEligibility({mode,preview,unavailableGames}:{mode:SeasonDisplayMode;preview:boolean;unavailableGames:number}){
  return <details className="office-method"><summary><BookOpen size={16} aria-hidden="true"/><span>Method &amp; eligibility</span><ChevronDown size={16} aria-hidden="true"/></summary><div>
    <p><strong>How a figure is made</strong>{mode==='perBattle'?'Per Battle gives each Battle equal weight: counts are averaged over the Games of a Battle, then across Battles. APM is weighted by the length of each Game, and raid response pools every single response. Times are medians.':'Season total adds up what can be added within this Season. Times, percentages, rates and readings at one moment keep one observation per Battle and are never summed. It is not a total across Seasons.'}</p>
    <p><strong>Who leads</strong>A leader is marked among Retainers with at least five fully measured Battles, all measured the same way. It is not a Season title. A Game under review is left out until its result is official, unless you include it; a Game played on another map than the announced never joins. Rows for teams need an ally on the same side.</p>
    <p><strong>What a recording proves</strong>Units queued, buildings placed and technologies requested are orders, not proof of completion. Detected raids and engagements do not prove damage or kills. A missing measurement stays missing and is never counted as zero. Different measuring methods are never averaged together.</p>
    {preview&&<p><strong>Illustrative preview</strong>Sample values are synthetic and exist only to exercise the presentation.</p>}
    {unavailableGames>0&&<p><strong>Coverage</strong>{unavailableGames} completed {unavailableGames===1?'Game is':'Games are'} awaiting usable statistics, so record and lead claims remain conservative.</p>}
  </div></details>;
}

/** The Imperial Record Office: five disciplines with the ledger that compares the Retainers, and the hall of records */
export function SeasonStatisticsView({snapshot,preview,repository,openPlayer,openMatch}:Pick<ViewProps,'snapshot'|'preview'|'repository'|'openPlayer'|'openMatch'>){
  const revision=JSON.stringify(snapshot.matches.map(match=>[match.matchId,match.status,match.result?.revision]));
  const {dataset,error,retry}=useSeasonStatistics(repository,snapshot.season?.seasonId??'unavailable',revision);
  const [room,setRoom]=useState<Room>(()=>{const stored=remembered('aof-statistics-category') as Room;return ROOMS.includes(stored)?stored:'Opening';}),[chapter,setChapter]=useState('');
  const [format,setFormat]=useState('all'),[context,setContext]=useState('all'),[mode,setMode]=useState<SeasonDisplayMode>('perBattle');
  const [inspect,setInspect]=useState<{playerId:string;metric:SeasonMetricDefinition}|null>(null);
  // Settled Games alone are compared. What is under review waits beside them; a Game on another map never joins.
  const [reviewed,setReviewed]=useState(false);
  const season=useMemo(()=>dataset?.games.filter(game=>game.affectsSeason)??[],[dataset]);
  const waiting=useMemo(()=>season.filter(game=>['AWAITING_REVIEW','OTHER_MAP'].includes(gameComparison(game))),[season]);
  const games=useMemo(()=>season.filter(game=>{const state=gameComparison(game);return state==='SETTLED'||reviewed&&state==='AWAITING_REVIEW';}),[season,reviewed]);
  const filtered=useMemo(()=>games.filter(game=>(format==='all'||game.format===format)&&(context==='all'||game.contextKey===context)),[games,format,context]);
  const engine=useMemo(()=>new SeasonStatisticsExperience(filtered,dataset?.games??[]),[filtered,dataset]);
  const viewerId=snapshot.viewer?.playerId;
  const columns=useMemo(()=>ledgerColumns(engine.aggregate(mode),snapshot.standings,snapshot.emperor,viewerId),[engine,mode,snapshot.standings,snapshot.emperor,viewerId]);
  const enter=(next:Room,from='')=>{setRoom(next);setChapter(from);setInspect(null);remember('aof-statistics-category',next);};
  const title=<h1 className="visually-hidden">Statistics</h1>;

  if(error)return <section className="record-office">{title}<div className="alert" role="alert"><span>{error}</span><button onClick={retry}>Retry</button></div></section>;
  if(!dataset)return <section className="record-office">{title}<div className="office-loading" role="status"><AofSeal variant="simple" tone="quiet" size={82} animate/><span>The scribes open the ledger…</span></div></section>;
  const review=waiting.length>0&&<details className="office-review"><summary>{waiting.length} {waiting.length===1?'Game':'Games'} under review<ChevronDown size={16} aria-hidden="true"/></summary><div>
    <p>Until the result is official, {waiting.length===1?'it is':'they are'} compared with nothing.</p>
    {waiting.some(game=>gameComparison(game)==='AWAITING_REVIEW')&&<label><input type="checkbox" checked={reviewed} onChange={event=>{setReviewed(event.target.checked);setContext('all');setInspect(null);}}/>Include Games under review on the announced map</label>}
    <ul>{waiting.map(game=><li key={game.matchId+game.gameId}><button type="button" onClick={()=>openMatch(game.matchId)}>{reviewLabel(game)}</button></li>)}</ul></div></details>;
  if(!games.length)return <section className="record-office">{title}<div className="office-unwritten"><Suspense fallback={null}><Scriptorium/></Suspense>
    <div><h2>The first page remains unwritten</h2><p>When the first eligible Battle has been analysed, the Imperial scribes begin their account of the Season.</p></div></div>{review}</section>;

  const disciplines=<Disciplines room={room} onChange={next=>enter(next)}/>;
  if(room==='Records')return <section className="record-office">{title}{disciplines}
    <RecordHall records={dataset.records} viewerId={viewerId} chapter={chapter} openMatch={openMatch} openDiscipline={enter} retry={retry}/></section>;

  const category=room;
  const contexts=[...new Set(games.filter(game=>format==='all'||game.format===format).map(game=>game.contextKey))];
  const reckoning=category==='Military'&&dataset.reckoning?.filter(battle=>format==='all'&&context==='all'||filtered.some(game=>game.matchId===battle.matchId));
  return <section className="record-office" data-wide={columns.length>8||undefined}>{title}
    {disciplines}
    <RecordLine records={dataset.records} category={category} viewerId={viewerId} open={()=>enter('Records',category)}/>
    <div className="office-tools" role="group" aria-label="Statistics controls">
      <div className="office-scope" role="group" aria-label="Statistics view">{([['perBattle','Per Battle'],['allTime','Season total']] as const).map(([id,label])=>
        <button key={id} type="button" aria-pressed={mode===id} onClick={()=>{setMode(id);setInspect(null);}}>{label}</button>)}</div>
      <div className="office-filters">
        <label><span>Format</span><select value={format} onChange={event=>{setFormat(event.target.value);setContext('all');setInspect(null);}}><option value="all">All formats</option>{[...new Set(games.map(game=>game.format))].sort().map(item=><option key={item} value={item}>{formatName(item)}</option>)}</select></label>
        <label><span>Comparison</span><select value={context} onChange={event=>{setContext(event.target.value);setInspect(null);}}><option value="all">All approved settings</option>{contexts.map(item=><option key={item} value={item}>{contextLabel(item,games)}</option>)}</select></label></div>
      <span className="office-count">{engine.battleCount} {engine.battleCount===1?'Battle':'Battles'} · {engine.games.length} {engine.games.length===1?'Game':'Games'}</span>
      <button type="button" className="office-refresh" aria-label="Refresh season statistics" onClick={retry}><RefreshCw size={17}/></button>
    </div>
    {review}
    <DisciplineGraph category={category} columns={columns} engine={engine}/>
    <ComparisonLedger key={category} category={category} season={`Season ${numeral(snapshot.seasonPlan?.number??1)}`} metrics={seasonMetricsFor(category)} columns={columns} engine={engine} mode={mode} records={dataset.records?.season}
      select={(playerId,metric)=>setInspect({playerId,metric})} openPlayer={openPlayer}/>
    {!!reckoning&&<div className="office-reckoning"><ReckoningStatistics battles={reckoning} names={new Map(snapshot.players.map(player=>[player.playerId,player.steamName]))} openBattle={openMatch}/></div>}
    <MethodEligibility mode={mode} preview={preview} unavailableGames={dataset.unavailableGames}/>
    {inspect&&<EvidenceDocket selection={inspect} name={columns.find(column=>column.playerId===inspect.playerId)?.name??'Unknown player'} engine={engine} mode={mode} close={()=>setInspect(null)} openMatch={openMatch}/>}
  </section>;
}
