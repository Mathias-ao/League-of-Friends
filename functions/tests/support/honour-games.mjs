import {RECOGNITION} from '../../lib/engines/recognitionBalance.js';
import {standard} from './game-conditions.mjs';

export const min=60_000,at=(m,s=0)=>(m*60+s)*1000,known=value=>({status:'QUALIFIED',value}),pending=reason=>({status:'PENDING',value:null,reason});
/** The owner has not set the share of proven Villagers. */
export const decided={...RECOGNITION,shared:{...RECOGNITION.shared,provenVillagerShare:.9}};
const nothing={handicapPercent:100,ages:known({}),farmSites:known(0),castleSites:known(0),resourcesBy20:known(0),wallTilesBy20:known(0),groundPercentBy20:known(0),scoutArrivalAtMs:known(null),
  scouts:known([]),archers:known([]),fishingShips:known([]),townCentersPlacedAtMs:known([]),militaryActivity:known([]),civilizationId:1,leftAtMs:null,disciplineAfterFeudal:known([]),
  townCenterIdleBy20:known({idleMs:at(20),proven:1}),startingTownCenterDeletedAtMs:known(null),forwardTownCenters:known([]),farmsBy20:known(0),fishTraps:known(0),monks:known([]),siege:known([]),
  wallsInOwnHalf:known([]),remoteZonesAt30:known(0),economy:known([]),firstTradeCartSentAtMs:known(null),housingBy30:known(0),spiesDoneAtMs:known(null),forwardCastles:known([]),tradeRoutes:known([]),assists:known([]),teamEngagements:known({team:0,own:0}),
  production:pending('X'),placedAtMs:known({}),researchedAtMs:known({}),provenVillagers:known([]),startingVillagers:3,disciplineUntilCastle:known(null),deerPushedAtMs:known([]),forwardTowers:known([]),water:known(null),
  tributesSent:known([]),tributesReceived:known([]),alliances:known([]),kingsHoused:known([])};
/** Every Game `played` made in this test file. */
export const made=[];
/** Synthetic: a and ally against foe and foe2, 60 minutes, won by the first two. `open`: with open teams, everyone alone. */
export function played({facts={},values={},commendation={},game={},all={},conditions={},others={},open=false,id='m1',atMs=1}={}){
  const ids=['a','ally','foe','foe2'],gameConditions=standard(4);
  for(const [key,value] of Object.entries(conditions))gameConditions[key].value=value;
  const entry={game:{matchId:id,gameId:'g',format:open?'FFA':'TWO_V_TWO',eligible:true,exclusionReason:null,affectsLifetime:true,orderAtMs:atMs,durationMs:at(60),winnerPlayerIds:open?['a']:['a','ally'],gameConditions,
    players:ids.map((playerId,i)=>({playerId,team:open?i+1:i<2?1:2,values:playerId==='a'?values:{},unavailable:{},models:{},responseTimes:[],
      commendationFacts:{farmSites:0,castlesAtMs:[],startingTownCenters:1,townCentersAtMs:[],...(playerId==='a'?commendation:{})}})),...game},
    facts:{fixedTeams:!open,openTeams:open,relicsOnMap:5,mapTiles:120,players:ids.map(playerId=>({playerId,...nothing,...(playerId==='a'?facts:others[playerId]??{})})),...all}};
  made.push(entry);return entry;
}
/** The numbers of `pick(balance)` that change no result, however they change. `judge` gives the results as one text. */
export function idleNumbers(balance,pick,judge,set=(changed,path,value)=>{path.slice(0,-1).reduce((own,key)=>own[key],pick(changed))[path.at(-1)]=value;}){
  const idle=[],before=judge(balance);
  const visit=(value,path)=>{
    if(value&&typeof value==='object')return Object.entries(value).forEach(([key,own])=>visit(own,[...path,key]));
    if(value===null)return;
    const others=typeof value==='string'?['BASIC','GOOD','STRONG','EXCEPTIONAL'].filter(name=>name!==value):[value-1,value+1,value-.0001,value+.0001,value/2,value*2,value*10,.001];
    if(!others.some(other=>{
      const changed=structuredClone(balance);
      set(changed,path,other);
      return judge(changed)!==before;
    }))idle.push(path.join('.'));
  };
  visit(pick(balance),[]);
  return idle;
}
