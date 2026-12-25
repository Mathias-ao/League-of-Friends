import {readGameRecords,type RecordGame} from './competitiveRecords.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import type {EventHonour} from './eventHonours.js';
import {TROPHIES} from './recognitionCatalogue.js';

/** The two trophies of 14 §7. Each has one holder at a time within one Season, and the next Season starts anew. */
export const TROPHIES_VERSION='AOF_TROPHIES_V1';
interface Deed {playerId:string;matchId:string;gameId:string;atMs:number}
/** `score`: the player's own standing after this deed. A higher one is better. */
interface Step extends Deed {score:number}
export interface Possession extends Deed {
  /** When the trophy came to them. `atMs` is the deed itself. */
  fromMs:number;
  score:number;
}
export interface TrophyStanding {
  schemaVersion:typeof TROPHIES_VERSION;trophyId:string;name:string;
  /** Every holder in turn. The last one whose time has come holds it. */
  possessions:Possession[];
}

/** Who held it, one after another. Nothing is claimed before `opensMs`. Equal is not better: a holder keeps it, and
 * without one it stays unclaimed until somebody stands alone. */
function possessions(steps:readonly Step[],opensMs:number):Possession[]{
  const held:Possession[]=[],best=new Map<string,Step>();
  const moment=(step:Step)=>step.atMs<=opensMs?'':step.matchId+'/'+step.gameId;
  steps.forEach((step,i)=>{
    if(step.score>(best.get(step.playerId)?.score??-Infinity))best.set(step.playerId,step);
    // Deeds of one Game are judged together, and so is everything before the trophy opens.
    if(i+1<steps.length&&moment(steps[i+1])===moment(step))return;
    const top=Math.max(...[...best.values()].map(row=>row.score)),leaders=[...best.values()].filter(row=>row.score===top),holder=held.at(-1);
    if(leaders.some(row=>row.playerId===holder?.playerId)){
      // The same holder, perhaps with a better deed.
      held[held.length-1]={...best.get(holder!.playerId)!,fromMs:holder!.fromMs};
    }else if(leaders.length===1)held.push({...leaders[0],fromMs:Math.max(step.atMs,opensMs)});
  });
  return held;
}
const standing=(trophyId:string,rows:Possession[]):TrophyStanding=>({schemaVersion:TROPHIES_VERSION,trophyId,name:TROPHIES.find(row=>row.id===trophyId)!.name,possessions:rows});
/** Who holds it at a time, or held it when its Season ended. */
export const holderAt=(trophy:Pick<TrophyStanding,'possessions'>|undefined,atMs:number)=>trophy?.possessions.filter(row=>row.fromMs<=atMs).at(-1)??null;

/** The Fast Castle Trophy (14 §7.1). `games`: one Season's official Games. The times are those of the Castle Age record,
 * on every official map with a standard start. Nobody comes to hold it after the Season closed. */
export function buildFastCastleTrophy(games:readonly RecordGame[],balance:RecognitionBalance,closedAtMs=Infinity):TrophyStanding{
  const id='AR2_TROPHY_SWIFT_ASCENT',bars=balance.trophies[id];
  const all=[...games].sort((a,b)=>a.game.orderAtMs-b.game.orderAtMs||(a.game.matchId+'\0'+a.game.gameId<b.game.matchId+'\0'+b.game.gameId?-1:1))
    .flatMap(entry=>readGameRecords(entry,balance).flatMap(({recordId,playerId,model,reading})=>recordId==='AR2_REC_CASTLE'&&model!=='unknown'&&reading.status==='QUALIFIED'&&reading.value?
      [{playerId,model,matchId:entry.game.matchId,gameId:entry.game.gameId,atMs:entry.game.orderAtMs,score:-reading.value.value*1000}]:[]));
  // Different measuring methods are never compared (07). The latest one counts, as for the records.
  const times=all.filter(row=>row.model===all.at(-1)!.model).map(({model:_,...row})=>row);
  // Enough competition: so many days after the first of these Battles, so many Battles and so many Retainers.
  const nth=(key:'matchId'|'playerId',count:number)=>{
    const seen=new Set<string>();
    return times.find(row=>seen.add(row[key]).size>=count)?.atMs??Infinity;
  };
  const opens=times.length?Math.max(times[0].atMs+bars.maturityDays*86_400_000,nth('matchId',bars.maturityBattles),nth('playerId',bars.maturityRetainers)):Infinity;
  return standing(id,opens===Infinity?[]:possessions(times.filter(row=>-row.score<=bars.castleBy),opens).filter(row=>row.fromMs<=closedAtMs));
}

const clock=(ms:number)=>`${Math.floor(ms/60_000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
/** The performance a trophy is held for, in words. */
export const performance=(trophyId:string,score:number)=>trophyId==='AR2_TROPHY_WONDER'?`Wonder victories: ${Math.floor(score/1e6)}`:`Castle Age at ${clock(-score)}`;
/** Who took or defended a trophy in these Battles. Who took it more than once is named once, with the last and best deed. */
export const trophiesTaken=(trophies:readonly TrophyStanding[],nowMs:number,matchIds:ReadonlySet<string>):EventHonour[]=>trophies.flatMap(({trophyId,name,possessions})=>possessions
  .filter(row=>row.fromMs<=nowMs&&matchIds.has(row.matchId)).filter((row,i,rows)=>!rows.slice(i+1).some(later=>later.playerId===row.playerId))
  .map(row=>({kind:'TROPHY',playerId:row.playerId,name,description:performance(trophyId,row.score),rank:null,matchIds:[row.matchId]})));

/** What one player achieved with Wonders in one Game, each part proven on its own. */
export interface WonderDeed extends Deed {completed:boolean;victory:'PERSONAL'|'ALLIED'|null;race:boolean}
/** The Wonder Trophy (14 §7.2): most personal Wonder victories, then most points. Nothing confirms a Wonder victory
 * yet (F15) and there is no Wonder Race (F9), so it has no holder. */
export function buildWonderTrophy(deeds:readonly WonderDeed[],balance:RecognitionBalance):TrophyStanding{
  const id='AR2_TROPHY_WONDER',points=balance.trophies[id],totals=new Map<string,{victories:number;halfPoints:number}>();
  const steps=[...deeds].sort((a,b)=>a.atMs-b.atMs).flatMap(({completed,victory,race,...deed})=>{
    const total=totals.get(deed.playerId)??{victories:0,halfPoints:0};
    totals.set(deed.playerId,total);
    if(victory==='PERSONAL')total.victories++;
    total.halfPoints+=(completed?points.completedHalfPoints:0)+(victory==='PERSONAL'?points.personalVictoryHalfPoints:victory==='ALLIED'?points.alliedVictoryHalfPoints:0)+(race?points.raceVictoryHalfPoints:0);
    // Without a personal victory nobody can hold it. A victory outweighs any number of points.
    return total.victories?[{...deed,score:total.victories*1e6+total.halfPoints}]:[];
  });
  return standing(id,possessions(steps,-Infinity));
}
