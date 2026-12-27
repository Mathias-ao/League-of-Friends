import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {ArrowRight,ArrowUpRight,ChevronDown,Scroll} from 'lucide-react';
import {SEASON_CATEGORIES} from '../domain/seasonStatistics';
import {formatRecord,type Category,type FeaturedRecord,type StatisticsDataset} from '../domain/statistics';
import {RetainerName} from './StatisticScale';

/** A row of its own pool, such as water maps, names its condition; `pending` says why nobody can hold a record yet. */
type HallRecord=FeaturedRecord&{condition?:string|null;pending?:string|null};
type Records=StatisticsDataset['records'];
/** Featured by the league without being among its 26 records. */
const READINGS=new Set(['AR2_REC_RAID_RESPONSE','AR2_REC_BATTLE_ECO']);
/** The three ages have numerals, every other record an engraved sign of its own (`/court/records`). */
const NUMERALS:Record<string,string>={FEUDAL:'II',CASTLE:'III',IMPERIAL:'IV'};
const SIGNS:Record<string,string>={DRUSH_FLUSH:'swords',SCOUT_RUSH:'horse',ARCHER_RUSH:'bow',FC_BOOM:'hive',FISH_BOOM:'threefish',FARMS:'sheaf',VILLAGERS_20:'villager',COMMITTED_20:'tools',COMMITTED_GAME:'coins',
  RAIDS:'torches',ASSISTS:'shields',CASTLES:'castle',BATTLES:'spears',SCOUT_CONTACT:'horn',WALLS_20:'wall',MAP_EXPLORED_20:'map',FORWARD:'forward',GOLD:'chest',RELICS:'shrine',ECO_ZONES:'fields',
  APM:'gauntlet',RAID_RESPONSE:'hour',BATTLE_ECO:'hall',WIN_STREAK:'laurel',FASTEST_WIN:'swift'};

/** An engraved mark: open ink while unclaimed, a bronze seal for the Season, a gilded one for the league. */
function RecordSeal({code,state}:{code:string;state:'unclaimed'|'season'|'league'}){
  const id=code.replace(/^AR2_REC_/,'').replace(/__.*/,'');
  return <i className="record-seal" data-state={state} aria-hidden="true">{NUMERALS[id]?<b data-numeral={NUMERALS[id]}/>
    :<span style={{'--sign':`url(/court/records/${SIGNS[id]??'laurel'}.webp)`} as CSSProperties}/>}</i>;
}
const baseOf=(record:FeaturedRecord)=>record.code.replace(/__.*/,'');
const official=(record:FeaturedRecord)=>!READINGS.has(baseOf(record));
const claimed=(record:HallRecord)=>record.value!==null&&record.holders.length>0;
const free=(record:HallRecord)=>!claimed(record)&&!record.pending;
/** The ordinary rows, and the rows of a record that exists only under conditions, such as one for each map size. */
function ordinary(records:HallRecord[]){
  const plain=new Set(records.filter(record=>!record.condition).map(record=>record.code));
  return records.filter(record=>!record.condition||!plain.has(baseOf(record))&&claimed(record));
}

function Entry({record,league,quiet,openMatch}:{record:HallRecord;league?:FeaturedRecord;quiet:boolean;openMatch:(id:string)=>void}){
  const holder=record.holders[0];
  const same=!!league&&league.value!==null&&league.value===record.value&&record.holders.some(own=>league.holders.some(row=>row.playerId===own.playerId));
  const benchmark=league?.value==null?'No league record yet':same?'Also the league record':`League record ${formatRecord(league.value,league.unit)} · ${league.holders.map(row=>row.name).join(' / ')}`;
  const about=record.condition??(READINGS.has(record.code)?'Beside the 26 records':null);
  if(record.pending&&!claimed(record))return <article className="season-record unclaimed" data-quiet={quiet||undefined}><RecordSeal code={record.code} state="unclaimed"/>
    <strong>{record.name}</strong><b>Pending</b><small className="record-benchmark">{record.pending}</small></article>;
  if(!claimed(record))return <article className="season-record unclaimed" data-quiet={quiet||undefined}><RecordSeal code={record.code} state="unclaimed"/>
    <strong>{record.name}{about&&<small className="record-condition"> · {about}</small>}</strong><b><span>Unclaimed</span><span className="visually-hidden">—</span></b><small className="record-benchmark">{benchmark}</small></article>;
  const value=formatRecord(record.value!,record.unit);
  return <button type="button" className="season-record" data-quiet={quiet||undefined} disabled={!holder.matchId} onClick={()=>holder.matchId&&openMatch(holder.matchId)}
    aria-label={`${record.name}${about?`, ${about}`:''}: ${record.holders.map(row=>row.name).join(' and ')}, ${value}. ${benchmark}.${holder.matchId?' Open source Battle.':''}`}>
    <RecordSeal code={record.code} state={same?'league':'season'}/><strong>{record.name}{about&&<small className="record-condition"> · {about}</small>}</strong><em>{holder.name}{record.holders.length>1?` · ${record.holders.length} tied`:''}</em><b>{value}</b>
    {holder.matchId&&<small className="record-source">Source Battle<ArrowUpRight size={13} aria-hidden="true"/></small>}<small className="record-benchmark">{benchmark}</small></button>;
}

/** On a discipline the records take one line, and lead to their chapter. */
export function RecordLine({records,category,viewerId,open}:{records:Records;category:Category;viewerId?:string;open:()=>void}){
  const own=ordinary(records?.season??[]).filter(record=>record.tab===category&&official(record)),count=new Set(own.map(baseOf)).size;
  if(records&&!own.length)return null;
  const mine=own.filter(record=>record.holders.some(holder=>holder.playerId===viewerId)).length,unclaimed=own.filter(free).length;
  return <button type="button" className="record-line" onClick={open}>{records?<><b>{count} {count===1?'record':'records'} in {category}</b>
    <span>{[mine?`You hold ${mine}`:'You hold none',unclaimed?`${unclaimed} unclaimed`:''].filter(Boolean).join(' · ')}</span></>:<span>The records could not be loaded. The Statistics below are complete.</span>}
    <span className="record-go">See the records<ArrowRight size={16} aria-hidden="true"/></span></button>;
}

/** Every record the league keeps, chapter by chapter. Nothing is worked out here. */
export function RecordHall({records,viewerId,chapter,openMatch,openDiscipline,retry}:{records:Records;viewerId?:string;chapter:string;openMatch:(id:string)=>void;openDiscipline:(category:Category)=>void;retry:()=>void}){
  const [chosen,setChosen]=useState(''),target=useRef<HTMLElement>(null);
  useEffect(()=>{target.current?.scrollIntoView?.({block:'start'});},[chapter]);
  if(!records)return <div className="record-hall" role="alert"><header><h2>Season Records</h2><p>The records could not be loaded.</p></header><ul className="record-holders"><li><button type="button" onClick={retry}>Retry</button></li></ul></div>;
  const all=records.season as HallRecord[],main=ordinary(all),special=all.filter(record=>record.condition&&claimed(record)&&!main.includes(record));
  const holders=new globalThis.Map<string,{name:string;count:number}>();
  for(const record of main.filter(official))for(const holder of record.holders)if(claimed(record))holders.set(holder.playerId,{name:holder.name,count:(holders.get(holder.playerId)?.count??0)+1});
  const unclaimed=main.filter(record=>official(record)&&free(record)).length;
  const quiet=(record:HallRecord)=>!!chosen&&(!official(record)||(chosen==='free'?!free(record):!record.holders.some(holder=>holder.playerId===chosen)));
  const entry=(record:HallRecord)=><Entry key={record.code} record={record} league={records.league.find(row=>row.code===record.code)} quiet={quiet(record)} openMatch={openMatch}/>;
  const choose=(id:string)=>setChosen(chosen===id?'':id);
  return <div className="record-hall"><header><h2 className="records-heading">Season Records</h2><p>Official Games · equal settings · land maps</p></header>
    <ul className="record-holders" aria-label="Records held">{[...holders].sort((a,b)=>Number(b[0]===viewerId)-Number(a[0]===viewerId)||b[1].count-a[1].count||a[1].name.localeCompare(b[1].name)).map(([playerId,{name,count}])=>
      <li key={playerId}><button type="button" aria-pressed={chosen===playerId} onClick={()=>choose(playerId)}><RetainerName column={{playerId,name,viewer:playerId===viewerId,emperor:false,row:null}}/><b>{count}</b></button></li>)}
      {unclaimed>0&&<li><button type="button" aria-pressed={chosen==='free'} onClick={()=>choose('free')}>Unclaimed <b>{unclaimed}</b></button></li>}</ul>
    {[...SEASON_CATEGORIES,'Competition'].map(tab=>{const own=main.filter(record=>record.tab===tab);return own.length>0&&<section key={tab} ref={tab===chapter?target:undefined} className="record-chapter" aria-label={`${tab} records`}>
      <header><h3>{tab}</h3>{tab!=='Competition'&&<button type="button" onClick={()=>openDiscipline(tab as Category)}>Compare in {tab}<ArrowRight size={15} aria-hidden="true"/></button>}</header>
      <div className="season-record-grid">{own.map(entry)}</div></section>;})}
    {special.length>0&&<details><summary><Scroll size={17} aria-hidden="true"/>Records under other conditions ({special.length})<ChevronDown size={17} aria-hidden="true"/></summary><div className="season-record-grid">{special.map(entry)}</div></details>}
    <p className="record-note">A record is one best Game across all formats, for the Season and for the league. It needs an official result and settings that allow it. Water maps are kept apart. Ages are read from the orders and so are inferred.</p></div>;
}
