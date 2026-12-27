import {cardEligibility,conflictDecision,honourEligibility,type honourGroups} from './gameConditions.js';
import {showsMilitaryActivity,type HonourFacts,type MeasuringMethod,type PlayerHonourFacts} from './honourFacts.js';
import {drushFlushAt} from './openings.js';
import type {Evidence} from './recordingEvidence.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {COMPETITIVE_RECORDS,FEATURED_READINGS} from './recognitionCatalogue.js';
import type {GameStatistics,PlayerMeasurement} from './statisticsExperience.js';

export const COMPETITIVE_RECORDS_VERSION='AOF_COMPETITIVE_RECORDS_V2';

/** A record compares Games in one pool only (14b §3). Every record keeps land and water apart, and two split further. */
export type RecordPool='LAND'|'WATER'|`LAND_MAP_${number}`|`WATER_MAP_${number}`|'LAND_EXTRA_VILLAGERS'|'WATER_EXTRA_VILLAGERS'|'SEASON_RESULTS';
export interface RecordHolder {playerId:string;value:number;matchId:string|null;gameId:string|null}
export interface RecordStanding {
  schemaVersion:typeof COMPETITIVE_RECORDS_VERSION;
  /** The identity, plus the pool where it is not the ordinary one. */
  code:string;recordId:string;pool:RecordPool;name:string;tab:string;direction:'MIN'|'MAX';unit:string;
  value:number;holders:RecordHolder[];
  /** Only where a War Room contest holds it, alone or with others: what the Events alone give, for the time before the Grand Opening. */
  beforeOpening?:Pick<RecordStanding,'value'|'holders'>|null;
}
/** An official Game with its measures. */
export interface RecordGame {game:GameStatistics;facts:HonourFacts}

type Bag=Record<string,any>;
type Group=typeof honourGroups[number];
interface Reading {value:number;pool?:string}
interface Rule {unit:string;groups:Group[];/** The Statistic it is read from. */statistic?:string;
  /** Otherwise the methods of its measures. */methods?:MeasuringMethod[];
  read:(own:{player:PlayerMeasurement;facts:PlayerHonourFacts;game:GameStatistics;all:HonourFacts;balance:RecognitionBalance})=>Evidence<Reading|null>}

const pending=(reason:string)=>({status:'PENDING' as const,value:null,reason});
/** Null: the player did not do this, which is no record and nothing unknown. */
const known=(value:number|null,pool?:string):Evidence<Reading|null>=>({status:'QUALIFIED',value:value===null?null:{value,...(pool?{pool}:{})}});
const seconds=(ms:number)=>Math.round(ms)/1000;
const round=(value:number)=>Math.round(value*100)/100;
const from=<T>(evidence:Evidence<T>,read:(value:T)=>Evidence<Reading|null>)=>evidence.status==='PENDING'?evidence:read(evidence.value);

/** A measured Statistic. Without a value it is unavailable, never zero. */
const statistic=(id:string,unit:string,groups:Group[],convert:(value:number,own:Parameters<Rule['read']>[0])=>number=value=>value):Rule=>({unit,groups,statistic:id,
  read:own=>{
    const value=own.player.values[id];
    return typeof value==='number'?known(value===0?null:round(convert(value,own))):pending(own.player.unavailable[id]??'Not measured.');
  }});
/** The real time, with whatever a civilization saves on the research (owner, 25 December 2026). */
const age=(name:'feudal'|'castle'|'imperial'):Rule=>({methods:['HONOUR'],unit:'seconds',groups:['Age times'],
  read:({facts})=>from(facts.ages,({[name]:own})=>!own||own.reached===false?known(null):
    own.arrivalAtMs===null||own.reached===null?pending('RESEARCH_TIME_UNKNOWN'):known(seconds(own.arrivalAtMs)))});
const nth=(evidence:Evidence<number[]>,count:number)=>from(evidence,times=>known(times.length>=count?seconds(times[count-1]):null));

const RULES:Readonly<Record<string,Rule>>={
  AR2_REC_DRUSH_FLUSH:{methods:['HONOUR','OPENING'],unit:'seconds',groups:['Openings','Early military'],read:own=>{
    const at=drushFlushAt(own);
    return at===null?pending('ROUTE_UNREAD'):known(at===false?null:seconds(at));
  }},
  AR2_REC_SCOUT_RUSH:{methods:['OPENING'],unit:'seconds',groups:['Openings','Early military'],read:({facts,balance})=>nth(facts.scouts,balance.records.drushAndRushUnits)},
  AR2_REC_ARCHER_RUSH:{methods:['OPENING'],unit:'seconds',groups:['Openings','Early military'],read:({facts,balance})=>nth(facts.archers,balance.records.drushAndRushUnits)},
  AR2_REC_FEUDAL:age('feudal'),AR2_REC_CASTLE:age('castle'),AR2_REC_IMPERIAL:age('imperial'),
  AR2_REC_FC_BOOM:{methods:['HONOUR','OPENING'],unit:'seconds',groups:['Openings'],read:({facts,balance})=>from(facts.ages,ages=>from(facts.townCentersPlacedAtMs,placed=>{
    if(!ages.castle)return known(null);
    if(ages.castle.arrivalAtMs===null)return pending('RESEARCH_TIME_UNKNOWN');
    const needed=balance.records.fastCastleBoomTownCenters;
    return known(ages.castle.reached&&placed.length>=needed?
      seconds(Math.max(ages.castle.arrivalAtMs,[...placed].sort((a,b)=>a-b)[needed-1])):null);
  }))},
  AR2_REC_FISH_BOOM:{methods:['OPENING'],unit:'seconds',groups:['Openings'],read:({facts,balance})=>nth(facts.fishingShips,balance.records.fishBoomFishingShips)},
  AR2_REC_FARMS:{methods:['PLACEMENTS'],unit:'Farms',groups:['Totals and rates'],read:({facts})=>from(facts.farmSites,value=>known(value||null))},
  AR2_REC_VILLAGERS_20:{statistic:'villagers20',unit:'Villagers',groups:['Early economy'],read:({player,all})=>{
    const value=player.values.villagers20,usual=all.usualVillagers[player.playerId];
    if(typeof value!=='number')return pending(player.unavailable.villagers20??'Not measured.');
    return usual==null?pending('STARTING_VILLAGERS_UNKNOWN'):known(value,usual>3?'EXTRA_VILLAGERS':undefined);
  }},
  AR2_REC_COMMITTED_20:{methods:['REQUESTS'],unit:'resources',groups:['Early economy'],read:({facts})=>from(facts.resourcesBy20,value=>known(value||null))},
  AR2_REC_COMMITTED_GAME:statistic('total','resources',['Totals and rates']),
  AR2_REC_RAIDS:statistic('raidsOut','raids',[]),
  AR2_REC_ASSISTS:{...statistic('assistsOut','assists',[]),read:own=>own.all.fixedTeams?statistic('assistsOut','assists',[]).read(own):known(null)},
  AR2_REC_CASTLES:{methods:['PLACEMENTS'],unit:'Castles',groups:['Totals and rates'],read:({facts})=>from(facts.castleSites,value=>known(value||null))},
  AR2_REC_BATTLES:statistic('battlesFought','engagements',[]),
  AR2_REC_SCOUT_CONTACT:{methods:['HONOUR'],unit:'seconds',groups:['Scouting'],read:({facts,all})=>from(facts.scoutArrivalAtMs,at=>
    all.mapTiles===null?pending('MAP_SIZE_UNKNOWN'):known(at===null?null:seconds(at),'MAP_'+all.mapTiles))},
  AR2_REC_WALLS_20:{methods:['HONOUR'],unit:'tiles',groups:['Early economy'],read:({facts})=>from(facts.wallTilesBy20,value=>known(value||null))},
  AR2_REC_MAP_EXPLORED_20:{methods:['HONOUR'],unit:'% of the map',groups:['Scouting'],read:({facts})=>from(facts.groundPercentBy20,value=>known(value||null))},
  AR2_REC_FORWARD:statistic('forward','placements',[]),
  AR2_REC_GOLD:statistic('goldControl','× equal share',['Totals and rates'],(value,{game})=>value*game.players.length/100),
  AR2_REC_RELICS:{statistic:'relics',unit:'% of the relics',groups:['Totals and rates'],read:own=>own.all.relicsOnMap===null?pending('RELICS_ON_MAP_UNKNOWN'):
    own.all.relicsOnMap===0?known(null):statistic('relics','',[],value=>100*value/own.all.relicsOnMap!).read(own)},
  AR2_REC_ECO_ZONES:statistic('expansions','zones',[]),
  AR2_REC_APM:statistic('apm','APM',[]),
  // A median of a few answers says little, so it needs as many as the Commendation (14b §4).
  AR2_REC_RAID_RESPONSE:{unit:'s',groups:[],statistic:'response',read:({player,balance})=>{
    const value=player.values.response;
    return typeof value!=='number'?pending(player.unavailable.response??'Not measured.'):
      known(player.responseTimes.length>=balance.commendations.responses?round(value):null);
  }},
  AR2_REC_BATTLE_ECO:statistic('ecoActionsFights','actions',[]),
  AR2_REC_FASTEST_WIN:{methods:['OPENING'],unit:'seconds',groups:['Early economy'],read:({player,facts,game,all,balance})=>{
    if(game.format==='FFA'||!game.winnerPlayerIds?.includes(player.playerId))return known(null);
    // A boosted ally helped to win it.
    const handicaps=game.winnerPlayerIds.map(id=>all.players.find(row=>row.playerId===id)?.handicapPercent??null);
    if(handicaps.some(percent=>percent!==null&&percent>100))return known(null);
    if(handicaps.includes(null))return pending('HANDICAP_UNREAD');
    const losers=game.players.map(row=>row.playerId).filter(id=>!game.winnerPlayerIds!.includes(id));
    return from(facts.militaryActivity,rows=>showsMilitaryActivity(rows,balance,losers)?known(seconds(game.durationMs)):
      // Activity is stored for the first 40 minutes, so a longer Game may hide it.
      game.durationMs>40*60_000?pending('TIME_NOT_COVERED'):known(null));
  }},
};
const ALL=[...COMPETITIVE_RECORDS,...FEATURED_READINGS];

/** The record values of one Game: a reading, null for "did not do this", or why it is Pending or left out. */
export function readGameRecords({game,facts}:RecordGame,balance:RecognitionBalance):{recordId:string;playerId:string;model:string;reading:Evidence<Reading|null>}[]{
  if(!game.eligible||game.format==='AI_WARMUP')return [];
  const count=game.players.length,groups=honourEligibility(game.gameConditions,count),water=conflictDecision(game.gameConditions,count);
  const terrain=water.status==='COUNTS'?'LAND':water.status==='SWITCHED_OFF'&&water.setting==='water map'?'WATER':null;
  const rows=[];
  for(const {id} of ALL){
    const rule=RULES[id];
    if(!rule)continue;
    const decisions=[...rule.groups.map(group=>groups[group]),...(rule.statistic&&!rule.groups.length?[cardEligibility(rule.statistic,game)]:[])];
    if(decisions.some(decision=>decision.status==='SWITCHED_OFF'))continue;
    const minimum=(balance.records.minimumGame as Readonly<Record<string,number>>)[id]??0;
    if(game.durationMs<minimum)continue;
    for(const player of game.players){
      const own=facts.players.find(row=>row.playerId===player.playerId);
      // Only the player who got the boost had an advantage (02). The others' records count as usual.
      if(own&&own.handicapPercent!==null&&own.handicapPercent>100)continue;
      let reading:Evidence<Reading|null>=!own?pending('EVIDENCE_NOT_RECORDED'):decisions.some(decision=>decision.status==='PENDING')?pending('SETTING_UNREAD'):
        terrain===null?pending('WATER_UNKNOWN'):own.handicapPercent===null?pending('HANDICAP_UNREAD'):
        rule.read({player,facts:own,game,all:facts,balance});
      if(reading.status==='QUALIFIED'&&reading.value)reading={status:'QUALIFIED',value:{value:reading.value.value,
        pool:reading.value.pool?terrain+'_'+reading.value.pool:terrain!}};
      const methods=(rule.methods??[]).map(name=>facts.methods[name]);
      const model=rule.statistic?player.models[rule.statistic]??'unknown':methods.includes('unknown')?'unknown':methods.join('+');
      rows.push({recordId:id,playerId:player.playerId,model,reading});
    }
  }
  return rows;
}

function standing(recordId:string,pool:RecordPool,rows:readonly RecordHolder[],unit:string):RecordStanding{
  const {name,tab,best}=ALL.find(row=>row.id===recordId)!;
  const value=(best==='LOWEST'?Math.min:Math.max)(...rows.map(row=>row.value));
  const holders=new Map<string,RecordHolder>();
  // Every exact tie shares the record. A player's earliest Game with that value stands for them.
  for(const row of rows)if(row.value===value&&!holders.has(row.playerId))holders.set(row.playerId,row);
  return {schemaVersion:COMPETITIVE_RECORDS_VERSION,code:pool==='LAND'||pool==='SEASON_RESULTS'?recordId:recordId+'__'+pool,
    recordId,pool,name:named(name,pool),tab,direction:best==='LOWEST'?'MIN':'MAX',unit,value,
    holders:[...holders.values()].sort((a,b)=>a.playerId<b.playerId?-1:1)};
}
const named=(name:string,pool:RecordPool)=>{const condition=poolCondition(pool);return condition?`${name} (${condition})`:name;};
/** What sets a pool apart, in the words every player reads. Empty for the ordinary one. */
export function poolCondition(pool:RecordPool):string{
  const size=/_MAP_(\d+)$/.exec(pool)?.[1];
  return [pool.startsWith('WATER')?'water maps':'',size?`${size}-tile map`:'',pool.endsWith('EXTRA_VILLAGERS')?'extra starting Villagers':''].filter(Boolean).join(', ');
}

const veiled=(record:RecordStanding,events:RecordStanding|null):RecordStanding=>JSON.stringify(events)===JSON.stringify(record)?record:
  {...record,beforeOpening:events&&{value:events.value,holders:events.holders}};
/** What everyone may know of a stored record: the only answer for the Statistics, a profile and a player's own choice. Null: not
 * that anybody holds it. What a War Room contest brought stays unmentioned until the Grand Opening. */
export const recordShown=(row:Pick<RecordStanding,'value'|'holders'|'beforeOpening'>,warRoomOpen:boolean)=>
  warRoomOpen||row.beforeOpening===undefined?{value:row.value,holders:row.holders??[]}:row.beforeOpening;

/** The current records of one scope. `games` holds each canonical Game once; anything not proven is simply absent. */
export function buildCompetitiveRecords(games:readonly RecordGame[],balance:RecognitionBalance):RecordStanding[]{
  const ordered=[...games].sort((a,b)=>a.game.orderAtMs-b.game.orderAtMs||
    (a.game.matchId+'\0'+a.game.gameId<b.game.matchId+'\0'+b.game.gameId?-1:1));
  const pools=new Map<string,{recordId:string;pool:RecordPool;rows:(RecordHolder&{model:string;contest:boolean})[]}>();
  for(const entry of ordered)for(const {recordId,playerId,model,reading} of readGameRecords(entry,balance)){
    if(reading.status==='PENDING'||!reading.value||model==='unknown')continue;
    const pool=reading.value.pool as RecordPool,key=recordId+' '+pool;
    const found=pools.get(key)??{recordId,pool,rows:[]};
    pools.set(key,found);
    found.rows.push({playerId,value:reading.value.value,matchId:entry.game.matchId,gameId:entry.game.gameId,model,contest:entry.game.eventId===null});
  }
  return [...pools.values()].map(({recordId,pool,rows})=>{
    // Values of different measuring methods are never compared (07). The method of the latest Game counts.
    const of=(games:typeof rows)=>standing(recordId,pool,games.filter(row=>row.model===games.at(-1)!.model).map(({model:_,contest:_contest,...row})=>row),RULES[recordId].unit);
    const record=of(rows),events=rows.filter(row=>!row.contest);
    if(events.length===rows.length)return record;
    return veiled(record,events.length?of(events):null);
  }).sort((a,b)=>a.code<b.code?-1:1);
}

/** A record beaten in one Event, against every earlier official Game of the league, the Season or the player.
 * The first value of a kind beats nothing, and equal is not better. */
export interface BrokenRecord {
  scope:'LEAGUE'|'SEASON'|'PERSONAL';recordId:string;name:string;unit:string;value:number;previous:number;
  /** How much better, as a share of the earlier value. */
  improvement:number;
  playerIds:string[];games:RecordSource[];previousGame:RecordSource;
}
export interface RecordSource {matchId:string;gameId:string;revision:number;sourceHash:string}
/** A personal breakthrough is at least a tenth better than the player's best of three or more earlier Games. */
const BREAKTHROUGH={improvement:.1,earlierGames:3};

/** The records each Event broke, by Event. An Event is compared with the Games before its first one, never with its own. */
export function recordsBrokenByEvent(games:readonly RecordGame[],balance:RecognitionBalance):Map<string,BrokenRecord[]>{
  type Row={game:GameStatistics;playerId:string;value:number};
  const pools=new Map<string,{recordId:string;pool:RecordPool;rows:Row[]}>(),starts=new Map<string,number>();
  for(const entry of games){
    const {game}=entry;
    if(game.eventId)starts.set(game.eventId,Math.min(game.orderAtMs,starts.get(game.eventId)??Infinity));
    for(const {recordId,playerId,model,reading} of readGameRecords(entry,balance)){
      if(reading.status==='PENDING'||!reading.value||model==='unknown')continue;
      const pool=reading.value.pool as RecordPool,key=[recordId,pool,model].join(' ');
      const found=pools.get(key)??{recordId,pool,rows:[]};
      pools.set(key,found);found.rows.push({game,playerId,value:reading.value.value});
    }
  }
  const broken=new Map<string,BrokenRecord[]>();
  const identity=({matchId,gameId,revision,sourceHash}:GameStatistics):RecordSource=>({matchId,gameId,revision,sourceHash});
  for(const {recordId,pool,rows} of pools.values()){
    const definition=ALL.find(row=>row.id===recordId)!,lower=definition.best==='LOWEST';
    const best=(own:readonly Row[])=>(lower?Math.min:Math.max)(...own.map(row=>row.value));
    for(const eventId of new Set(rows.map(row=>row.game.eventId))){
      if(!eventId)continue;
      const now=rows.filter(row=>row.game.eventId===eventId),before=rows.filter(row=>row.game.orderAtMs<starts.get(eventId)!);
      const compare=(scope:BrokenRecord['scope'],own:Row[],earlier:Row[])=>{
        if(!own.length||!earlier.length)return;
        const value=best(own),previous=best(earlier),improvement=(lower?previous-value:value-previous)/previous;
        if(!(improvement>0)||scope==='PERSONAL'&&(improvement<BREAKTHROUGH.improvement-1e-12||
          new Set(earlier.map(row=>row.game.matchId+'/'+row.game.gameId)).size<BREAKTHROUGH.earlierGames))return;
        const holders=[...new Map(own.filter(row=>row.value===value).map(row=>[row.playerId,row])).values()];
        broken.set(eventId,[...broken.get(eventId)??[],{scope,recordId,name:named(definition.name,pool),unit:RULES[recordId].unit,value,previous,improvement,
          playerIds:holders.map(row=>row.playerId).sort(),
          games:[...new Map(holders.map(row=>[row.game.matchId+'/'+row.game.gameId,identity(row.game)])).values()],
          previousGame:identity(earlier.find(row=>row.value===previous)!.game)}]);
      };
      compare('LEAGUE',now.filter(row=>row.game.affectsLifetime),before.filter(row=>row.game.affectsLifetime));
      for(const seasonId of new Set(now.map(row=>row.game.seasonId)))if(seasonId){
        const inSeason=(row:Row)=>row.game.affectsSeason&&row.game.seasonId===seasonId;
        compare('SEASON',now.filter(inSeason),before.filter(inSeason));
      }
      for(const playerId of new Set(now.map(row=>row.playerId)))
        compare('PERSONAL',now.filter(row=>row.playerId===playerId),before.filter(row=>row.playerId===playerId));
    }
  }
  return broken;
}

/** The longest run of Battle wins inside one Season, from the settled win and loss Statistics of one or several.
 * `eventLongestWinStreak` stands where War Room contests changed a player's run: what it is without them. */
export function winStreakRecord(rows:readonly Bag[]):RecordStanding[]{
  const of=(streak:(row:Bag)=>unknown)=>{
    const best=rows.flatMap(row=>{const value=streak(row);return typeof row.playerId==='string'&&typeof value==='number'&&Number.isSafeInteger(value)&&value>=2?[{playerId:row.playerId as string,value,matchId:null,gameId:null}]:[];});
    return best.length?standing('AR2_REC_WIN_STREAK','SEASON_RESULTS',best,'wins'):null;
  };
  const record=of(row=>row.longestWinStreak),events=of(row=>row.eventLongestWinStreak??row.longestWinStreak);
  // A contest can also have ended a run, so the Events alone may hold more. Without any run there is no row to keep it.
  return record?[veiled(record,events)]:[];
}
