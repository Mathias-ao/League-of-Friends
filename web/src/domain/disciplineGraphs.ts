import {seasonMetric} from './seasonStatistics';
import {contributingGames,type LedgerColumn} from './statisticsReading';
import type {GameStatistics,PlayerMeasurement} from './statistics';

/** The signature graph of each discipline, worked out from the single Games a figure of the ledger rests on. */
export interface MapOrders{home:number;neutral:number;enemy:number;
  /** One flat list of threes: along the line from the own (0) to the opponent's (1) starting Town Center, beside it, orders.
   * Steps of a tenth of that way. What lies further out than -0.5 to 1.5, or 1 to either side, is counted on that edge. */
  cells:number[];}
/** Minute-by-minute evidence. A Game from before the server sends it has none, and then takes no part. */
export type GraphPlayer=PlayerMeasurement&{
  /** Starting Villagers plus net queue requests at the end of each minute, first entry at 0:00. */
  villagersByMinute?:number[]|null;mapOrders?:MapOrders|null};

const playerIn=(game:GameStatistics,playerId:string)=>game.players.find(player=>player.playerId===playerId) as GraphPlayer|undefined;
const mean=(values:number[])=>values.reduce((sum,value)=>sum+value,0)/values.length;
/** The Games in which this figure of the ledger was measured for the player. */
const gamesOf=(games:GameStatistics[],column:LedgerColumn,metricId:string)=>contributingGames(games,column.playerId,seasonMetric(metricId),column.row?.values[metricId]).map(item=>item.game);
/** A stretch of time counts while at least half of a player's Games lasted that long; a few long Games never stand for all. */
const lasting=<T,>(items:T[],lasts:(item:T)=>boolean)=>{const left=items.filter(lasts);return left.length>0&&left.length*2>=items.length?left:null;};

export const AGES=['feudal','castle','imperial'] as const;

export const ARMS=[['Cavalry',['cavalry']],['Archers',['archers']],['Infantry',['infantry']],['Siege',['siege']],['Monks and others',['monks','otherLandMilitary','specialMilitary']],['Ships',['warships','navalSupport']],['Not identified',['unknown']]] as const;
/** The army as shares of the units ordered, every Game with the same weight. */
export function armyMix(games:GameStatistics[],column:LedgerColumn):{share:number[];games:number}|null{
  const mixes=gamesOf(games,column,'unitRequests').flatMap(game=>{
    const mix=playerIn(game,column.playerId)?.composition,total=mix?Object.values(mix).reduce((sum,count)=>sum+count,0):0;
    return mix&&total>0?[ARMS.map(([,families])=>families.reduce((sum,family)=>sum+(mix[family]??0),0)/total)]:[];
  });
  return mixes.length?{share:ARMS.map((_,index)=>mean(mixes.map(mix=>mix[index]))),games:mixes.length}:null;
}

export const RAID_WINDOW_MS=300_000;
/** Raids begun in each five minutes, per Game that reached them. Null where too few Games lasted. */
export function raidHours(games:GameStatistics[],column:LedgerColumn):(number|null)[]|null{
  const own=gamesOf(games,column,'raidsOut').filter(game=>!game.evidenceTruncated&&game.durationMs>0);
  if(!own.length)return null;
  const windows=Math.ceil(Math.max(...own.map(game=>game.durationMs))/RAID_WINDOW_MS);
  const hours=Array.from({length:windows},(_,index)=>{
    const lasted=lasting(own,game=>game.durationMs>index*RAID_WINDOW_MS);
    return lasted&&lasted.reduce((sum,game)=>sum+game.episodes.filter(episode=>episode.kind==='raid'&&episode.actors.includes(column.playerId)&&Math.floor(episode.atMs/RAID_WINDOW_MS)===index).length,0)/lasted.length;
  });
  while(hours.at(-1)===null)hours.pop();
  return hours;
}

/** Villagers ordered by each minute, averaged over the Games still running. */
export function villagerGrowth(games:GameStatistics[],column:LedgerColumn):{line:number[];games:number}|null{
  const own=gamesOf(games,column,'villagerRequests').flatMap(game=>{const line=playerIn(game,column.playerId)?.villagersByMinute;return line&&line.length>1?[line]:[];});
  const line:number[]=[];
  for(let minute=0;own.length;minute++){const lasted=lasting(own,item=>item.length>minute);if(!lasted)break;line.push(mean(lasted.map(item=>item[minute])));}
  return line.length>1?{line,games:own.length}:null;
}

/** Shares of the three zones and the weight of each place, every Game with the same weight. */
export function mapReach(games:GameStatistics[],column:LedgerColumn):{home:number;neutral:number;enemy:number;cells:[along:number,beside:number,weight:number][];games:number}|null{
  const own=gamesOf(games,column,'enemySide').flatMap(game=>{const orders=playerIn(game,column.playerId)?.mapOrders,total=orders?orders.home+orders.neutral+orders.enemy:0;return orders&&total>0?[{orders,total}]:[];});
  if(!own.length)return null;
  const share=(zone:'home'|'neutral'|'enemy')=>mean(own.map(({orders,total})=>orders[zone]/total)),places=new Map<string,[number,number,number]>();
  for(const {orders,total} of own)for(let i=0;i+2<orders.cells.length;i+=3){const [along,beside,count]=orders.cells.slice(i,i+3),key=along+'/'+beside,place=places.get(key)??[along,beside,0];place[2]+=count/total/own.length;places.set(key,place);}
  return {home:share('home'),neutral:share('neutral'),enemy:share('enemy'),cells:[...places.values()],games:own.length};
}
/** Whole percentages that add up to 100. */
export function percentages(shares:number[]):number[]{
  const exact=shares.map(share=>share*100),whole=exact.map(Math.floor);
  const order=exact.map((value,index)=>[value-whole[index],index] as const).sort((a,b)=>b[0]-a[0]);
  for(let left=Math.round(exact.reduce((sum,value)=>sum+value,0))-whole.reduce((sum,value)=>sum+value,0),i=0;left>0;left--,i++)whole[order[i][1]]++;
  return whole;
}
