import type {BrokenRecord} from './competitiveRecords.js';
import {cardEligibility} from './gameConditions.js';
import {EVENT_SHOWCASE_CATALOGUE,EVENT_SHOWCASE_METRICS,type EventShowcaseItem,type MetricRule,type ShowcaseCategory,type ShowcaseSource,type ShowcaseTier} from './eventRoundoffCatalogue.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {EXPERIENCE_VERSION,formatRecord,formatTime,median,type GameStatistics,type PlayerMeasurement} from './statisticsExperience.js';
export * from './eventRoundoffCatalogue.js';

export interface ShowcaseMatch {
  /** Points-selected warm-ups, used only for result-based victory claims. Never filters measurements. */
  countedWarmupPlayerIds?:string[];
  matchId:string;eventId?:string|null;format?:string|null;status:string;scoringAct?:string|null;
  /** Producer-owned manifest of accepted Games, including series Games. Never inferred from uploads. */
  acceptedGameIds?:string[];
  /** Pinned before warm-up play. This recognition never changes main-event bounty points. */
  emperorPlayerIdAtApproval?:string|null;
  participants:Array<{playerId:string;team?:number|null}>;
  result?:{winningPlayerIds?:string[];revision?:number}|null;
}
export interface EventShowcaseInput {
  eventId:string;matches:ShowcaseMatch[];games:GameStatistics[];
  /** Records broken in this Event, compared with every earlier official Game. */
  brokenRecords?:readonly BrokenRecord[];
}
const entry=(id:string,tier:ShowcaseTier)=>EVENT_SHOWCASE_CATALOGUE.find(e=>e.accomplishmentId===id&&e.tier===tier)!;
const key=(g:Pick<GameStatistics,'matchId'|'gameId'>)=>`${g.matchId}\u0000${g.gameId}`;
const integer=(n:number)=>Math.round(n).toLocaleString('en-US');
const sourceSort=(a:ShowcaseSource,b:ShowcaseSource)=>a.matchId.localeCompare(b.matchId)||(a.gameId??'').localeCompare(b.gameId??'')||a.revision-b.revision;
const uniqueSources=(sources:ShowcaseSource[])=>[...new Map(sources.map(s=>[`${s.role}:${s.matchId}:${s.gameId??''}:${s.revision}`,s])).values()].sort(sourceSort);
const measured=(p:PlayerMeasurement,id:string)=>typeof p.values[id]==='number'&&Number.isFinite(p.values[id])&&p.values[id]!>=0&&!!p.models[id]&&!/unknown/i.test(p.models[id]);
const basicGame=(g:GameStatistics,resultPending:boolean)=>(g.eligible&&!g.exclusionReason||resultPending&&!g.eligible&&g.exclusionReason==='Official Game result pending')&&g.version===EXPERIENCE_VERSION&&!!g.contextKey&&!!g.gameId&&!!g.matchId&&Number.isInteger(g.revision)&&g.revision>0&&!g.evidenceTruncated&&Number.isFinite(g.durationMs)&&g.durationMs>0&&/^[a-f0-9]{64}$/i.test(g.sourceHash);
/** The method behind a measure. Building sites come from the placements, like the forward ones. */
const method=(p:PlayerMeasurement,id:string)=>p.models[['farmsPlaced','castles','townCenters'].includes(id)?'forward':id];
const allied=(g:GameStatistics,p:PlayerMeasurement)=>p.team!=null&&g.players.some(q=>q.playerId!==p.playerId&&q.team===p.team);
const resultValid=(m:ShowcaseMatch)=>Number.isInteger(m.result?.revision)&&m.result!.revision!>0&&!!m.result?.winningPlayerIds?.length&&new Set(m.result.winningPlayerIds).size===m.result.winningPlayerIds.length&&m.result.winningPlayerIds.length<m.participants.length&&m.result.winningPlayerIds.every(id=>m.participants.some(p=>p.playerId===id));
type Candidate=EventShowcaseItem&{family:string;score:number;model?:string};
const make=(id:string,tier:ShowcaseTier,category:ShowcaseCategory,players:string[],value:string,detail:string,sources:ShowcaseSource[],family:string,score=0):Candidate=>{
  const row=entry(id,tier);return {id:`${row.id}:${[...players].sort().join(',')}`,catalogueId:row.id,rank:row.rank,tier,category,emblem:row.emblem,title:row.title,value,detail,playerIds:[...players].sort(),sources:uniqueSources(sources),family,score};
};

/** What one Game shows for a measure. `judged` is what a bar asks for; null is unknown. An estimate of Villagers is
 * judged by no more than the recording proves, and nobody has decided yet how much that must be. */
function reading(id:string,g:GameStatistics,p:PlayerMeasurement,{commendations,shared}:RecognitionBalance):{shown:number;judged:number}|null{
  const facts=p.commendationFacts,value=p.values[id]!,hour=commendations.placementsWithin;
  const within=(times:number[]|null|undefined)=>times?times.filter(at=>at<=hour).length:null;
  const same=(n:number|null|undefined)=>n==null?null:{shown:n,judged:n};
  if(id==='goldControl')return value>100?null:same(value*g.players.length/100);
  if(id==='castle'||id==='imperial')return value>0&&value<=g.durationMs?same(value):null;
  if(id==='farmsPlaced')return same(facts?.farmSites);
  if(id==='castles')return same(within(facts?.castlesAtMs));
  if(id==='tributeSent')return same(facts?.tributeToAllies);
  if(id==='townCenters'){
    const placed=within(facts?.townCentersAtMs),starting=facts?.startingTownCenters;
    return placed===null||starting==null?null:same(starting+placed);
  }
  if(id==='villagers20'){
    const proven=facts?.provenVillagersBy20,needed=shared.provenVillagerShare;
    return proven==null||needed===null?null:{shown:value,judged:Math.min(value,proven/needed)};
  }
  return same(value);
}
/** Whether this Game counts for Villager muster: a Town Center used well enough until Feudal Age. Null is unknown. */
function disciplined(p:PlayerMeasurement,{commendations,shared}:RecognitionBalance):boolean|null{
  const own=p.commendationFacts?.discipline,needed=shared.provenVillagerShare;
  if(!own||needed===null)return null;
  return own.share>=shared.discipline[commendations.villagerRequestsDiscipline]&&own.proven>=needed;
}

/** Pure curation. Does not fetch, qualify raw recordings, grant awards or publish. The producer resolves accepted Game
 * manifests and source bindings before calling. A measure of the whole Event needs every Game; unknown is never zero. */
export const selectEventShowcase=(input:EventShowcaseInput,balance:RecognitionBalance):EventShowcaseItem[]=>selectShowcase(input,balance);

/** One accepted Game against the same bars, without campaign or historical claims. `resultPending`: the recording is
 * qualified and only the official result is missing. These cards describe the play, never a victory. */
export function selectBattleShowcase(input:{match:ShowcaseMatch;game:GameStatistics;resultPending?:boolean},balance:RecognitionBalance):EventShowcaseItem[]{
  if(['DISPUTED','CANCELLED','VOID','PROPOSED'].includes(input.match.status))return [];
  return selectShowcase({eventId:input.game.eventId??'',matches:[{...input.match,acceptedGameIds:[input.game.gameId]}],games:[input.game]},
    balance,{resultPending:input.resultPending===true});
}

function selectShowcase(input:EventShowcaseInput,balance:RecognitionBalance,battle?:{resultPending:boolean}):EventShowcaseItem[]{
  const candidates:Candidate[]=[],numbers=balance.commendations;
  const eventMatches=input.matches.filter(m=>(battle||m.eventId===input.eventId)&&!['CANCELLED','VOID'].includes(m.status));
  const matches=eventMatches.filter(m=>(battle||m.status==='COMPLETED')&&eventMatches.filter(q=>q.matchId===m.matchId).length===1&&m.participants.length>=2&&new Set(m.participants.map(p=>p.playerId)).size===m.participants.length);
  const matchMap=new Map(matches.map(m=>[m.matchId,m]));
  const source=(g:GameStatistics,metric:string,player:PlayerMeasurement):ShowcaseSource=>({matchId:g.matchId,gameId:g.gameId,revision:g.revision,sourceHash:g.sourceHash,model:method(player,metric),act:matchMap.get(g.matchId)?.scoringAct,role:'EVENT'});
  const resultSource=(m:ShowcaseMatch):ShowcaseSource=>({matchId:m.matchId,revision:m.result!.revision!,act:m.scoringAct,role:'EVENT'});
  const manifestValid=(m:ShowcaseMatch)=>Array.isArray(m.acceptedGameIds)&&m.acceptedGameIds.length>0&&new Set(m.acceptedGameIds).size===m.acceptedGameIds.length;
  const games=input.games.filter(g=>{
    const m=matchMap.get(g.matchId);
    return !!m&&manifestValid(m)&&m.acceptedGameIds!.includes(g.gameId)&&(battle?g.eventId===(m.eventId??null):g.eventId===input.eventId)&&basicGame(g,!!battle?.resultPending)&&(!m.format||m.format===g.format)&&input.games.filter(q=>key(q)===key(g)).length===1&&input.games.filter(q=>q.sourceHash===g.sourceHash&&key(q)!==key(g)).length===0&&g.players.length===m.participants.length&&new Set(g.players.map(p=>p.playerId)).size===g.players.length&&g.players.every(p=>m.participants.some(q=>q.playerId===p.playerId&&(q.team??null)===p.team));
  }).sort((a,b)=>key(a).localeCompare(key(b)));
  const gameMap=new Map(games.map(g=>[key(g),g]));
  const playerIds=[...new Set(eventMatches.flatMap(m=>m.participants.map(p=>p.playerId)))].sort();
  const countsForVictory=(m:ShowcaseMatch,id:string)=>m.scoringAct!=='WARMUP'||m.countedWarmupPlayerIds==null||m.countedWarmupPlayerIds.includes(id);
  const complete=(id:string)=>eventMatches.filter(m=>m.participants.some(p=>p.playerId===id)).every(m=>matchMap.has(m.matchId)&&manifestValid(m)&&m.acceptedGameIds!.every(gameId=>gameMap.has(key({matchId:m.matchId,gameId}))));
  const emperorWins=matches.filter(m=>m.scoringAct==='WARMUP'&&m.format==='ONE_V_ONE'&&m.participants.length===2&&!!m.emperorPlayerIdAtApproval&&m.participants.some(p=>p.playerId===m.emperorPlayerIdAtApproval)&&resultValid(m)&&m.result!.winningPlayerIds!.length===1&&m.result!.winningPlayerIds![0]!==m.emperorPlayerIdAtApproval&&eventMatches.filter(q=>q.scoringAct==='WARMUP'&&q.participants.some(p=>p.playerId===m.emperorPlayerIdAtApproval)).length===1);
  if(!battle&&emperorWins.length===1){const m=emperorWins[0];candidates.push(make('emperor','SPECIAL','Victory',m.result!.winningPlayerIds!,'1 duel won','Sole confirmed winner against the Emperor pinned before this designated 1v1 warm-up. Team games and FFA do not qualify.',[resultSource(m)],'emperor'));}
  const unbeaten=playerIds.filter(id=>{
    const slots=eventMatches.filter(m=>m.participants.some(p=>p.playerId===id)&&countsForVictory(m,id)&&['WARMUP','MAIN'].includes(m.scoringAct??''));
    return slots.length===2&&slots.filter(m=>m.scoringAct==='WARMUP').length===1&&slots.filter(m=>m.scoringAct==='MAIN').length===1&&slots.every(m=>matchMap.has(m.matchId)&&resultValid(m)&&m.result!.winningPlayerIds!.includes(id));
  });
  if(!battle&&unbeaten.length)candidates.push(make('unbeaten','EXCEPTIONAL','Victory',unbeaten,'2 wins · 2 Matches','Won both their designated warm-up and main Match, from confirmed result revisions.',matches.filter(m=>['WARMUP','MAIN'].includes(m.scoringAct??'')&&m.participants.some(p=>unbeaten.includes(p.playerId)&&countsForVictory(m,p.playerId))).map(resultSource),'victory'));

  const great:MetricRule={id:'greatBattles',title:'',category:'Army',emblem:'swords',family:'great-battle',judged:'TOTAL',unit:'detected Great Battles',meaning:'Great Battles taken part in.'};
  const bars={...numbers.bars,...numbers.timeBars,greatBattles:[Infinity,1,2]} as Readonly<Record<string,readonly number[]>>;
  for(const rule of [...EVENT_SHOWCASE_METRICS,great]){
    const field:Candidate[]=[];
    // A short Game says little about a pace, and an alliance must last before it is one (14b §2).
    const shortest=Math.max(rule.checkpoint??0,rule.judged==='RATE'?numbers.rateMinimumGame:0,rule.id==='tributeSent'?balance.shared.effectiveAllianceLasts:0);
    for(const id of playerIds){
      if(rule.judged!=='BEST'&&!complete(id))continue;
      let samples=games.flatMap(g=>{
        const p=g.players.find(row=>row.playerId===id);
        if(!p||rule.teamOnly&&!allied(g,p)||g.durationMs<shortest)return [];
        const status=cardEligibility(rule.id,g).status;
        return status==='SWITCHED_OFF'?[]:[{g,p,read:status==='COUNTS'&&measured(p,rule.id)?reading(rule.id,g,p,balance):null}];
      });
      if(rule.id==='villagerRequests'){
        if(samples.some(({p})=>disciplined(p,balance)===null))continue;
        samples=samples.filter(({p})=>disciplined(p,balance));
      }
      const valid=samples.flatMap(row=>row.read?[{...row,read:row.read}]:[]);
      if(!valid.length||rule.judged!=='BEST'&&valid.length!==samples.length||new Set(valid.map(({p})=>method(p,rule.id))).size!==1)continue;
      const minutes=valid.reduce((n,{g})=>n+g.durationMs/60000,0),total=valid.reduce((n,{read})=>n+read.judged,0);
      const across=battle?'In this Game':`Across ${valid.length} Game${valid.length===1?'':'s'}`;
      let value:number,shown:string,how:string,used=valid;
      if(rule.judged==='RATE'){
        value=total/minutes*numbers.rateMinutes;shown=`${value.toFixed(1)} ${rule.unit} per ${numbers.rateMinutes} min`;
        how=`${across}: ${integer(total)} in ${minutes.toFixed(1)} minutes of play.${battle?'':` Only Games of at least ${formatTime(numbers.rateMinimumGame)} count.`}`;
      }else if(rule.judged==='TOTAL'){value=total;shown=`${integer(total)} ${rule.unit}`;how=across+'.';}
      else if(rule.judged==='AVERAGE'){
        if(minutes*60000<numbers.apmMinimumPlay)continue;
        value=valid.reduce((n,{g,read})=>n+read.judged*g.durationMs/60000,0)/minutes;shown=`${value.toFixed(1)} ${rule.unit}`;how=`${across}: ${minutes.toFixed(1)} minutes of play.`;
      }else if(rule.judged==='MEDIAN'){
        const responses=valid.flatMap(({p})=>p.responseTimes);
        if(responses.length<numbers.responses||responses.some(n=>!Number.isFinite(n)||n<0))continue;
        value=median(responses)!*1000;shown=`${(value/1000).toFixed(1)} ${rule.unit}`;how=`${across}: ${responses.length} detected responses.`;
      }else{
        value=(rule.lower?Math.min:Math.max)(...valid.map(({read})=>read.judged));
        used=valid.filter(({read})=>read.judged===value);
        const best=used[0].read.shown;
        shown=rule.lower?`≈ ${formatTime(best)}`:`${rule.id==='goldControl'?best.toFixed(2):integer(best)} ${rule.unit}`;
        how=battle?'In this Game.':`Best of ${valid.length} Game${valid.length===1?'':'s'}.`;
      }
      const tier=[2,1,0].find(t=>rule.lower?value<=bars[rule.id][t]+1e-9:value>=bars[rule.id][t]-1e-9);
      if(tier===undefined)continue;
      const card=make(rule.id,(['NOTABLE','EXCEPTIONAL','EXTRAORDINARY'] as const)[tier],rule.category,[id],shown,`${how} ${rule.meaning}`,used.map(({g,p})=>source(g,rule.id,p)),rule.family,rule.lower?-value:value);
      if(battle&&rule.id==='raidsOut')card.title='Raiding pressure';
      card.model=method(valid[0].p,rule.id);field.push(card);
    }
    if(new Set(field.map(c=>c.model)).size!==1)continue;
    field.sort((a,b)=>a.rank-b.rank||b.score-a.score||a.id.localeCompare(b.id));
    candidates.push(joined(field.filter(c=>c.rank===field[0].rank&&c.score===field[0].score)));
  }

  const current=({matchId,gameId,revision,sourceHash}:BrokenRecord['games'][number])=>{const g=gameMap.get(key({matchId,gameId}));return g?.revision===revision&&g.sourceHash===sourceHash;};
  for(const row of battle?[]:input.brokenRecords??[]){
    // A corrected Game leaves its records out until they are rebuilt.
    if(!row.games.every(current))continue;
    const [id,tier]=row.scope==='LEAGUE'?['league-record','EXTRAORDINARY'] as const:row.scope==='SEASON'?['season-record','EXCEPTIONAL'] as const:['personal-best','NOTABLE'] as const;
    const family=EVENT_SHOWCASE_METRICS.find(rule=>rule.records?.includes(row.recordId))?.family??row.recordId;
    candidates.push(make(id,tier,'History',row.playerIds,formatRecord(row.value,row.unit),`${row.name}: ${formatRecord(row.value,row.unit)}. ${row.scope==='PERSONAL'?'Their own best before':'The best before'}: ${formatRecord(row.previous,row.unit)}.`,
      [...row.games.map(g=>({...g,act:matchMap.get(g.matchId)?.scoringAct,role:'EVENT' as const})),{...row.previousGame,role:'HISTORY'}],family,row.improvement));
  }
  candidates.sort((a,b)=>a.rank-b.rank||b.score-a.score||a.id.localeCompare(b.id));
  const selected:Candidate[]=[];
  // The best first, one of a kind, and for an Event no more than two of a category.
  for(const item of candidates){
    if(selected.length===(battle?4:5))break;
    if(selected.some(s=>s.family===item.family||s.catalogueId===item.catalogueId))continue;
    if(!battle&&selected.filter(s=>s.category===item.category).length>=numbers.perCategory)continue;
    selected.push(item);
  }
  return selected.map(({family:_,score:__,model:___,...item})=>item);
}
/** Players with exactly the same result share one card. */
function joined(ties:Candidate[]):Candidate{
  const playerIds=ties.flatMap(c=>c.playerIds).sort();
  return {...ties[0],id:`${ties[0].catalogueId}:${playerIds.join(',')}`,playerIds,sources:uniqueSources(ties.flatMap(c=>c.sources))};
}
