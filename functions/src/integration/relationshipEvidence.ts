import {attacks,playerEvidence} from '../engines/recordingEvidence.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {conflictDecision} from '../engines/gameConditions.js';
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import type {LinkedHistory,HistoricalChapter} from '../engines/socialV1History/history.js';
import {sharedRecording} from './linkedHistoryPolicy.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
type Game=Current['battles'][number]['sources'][number];
type Bag=Record<string,any>;
const natural=(x:any)=>Number.isSafeInteger(x)&&x>=0;
const unique=<T>(rows:T[])=>rows.length===1?rows[0]:undefined;

// Keep only measurements from the method authority. In particular a missing
// support row, a restored start or unlocked teams cannot mean "no defence".
export function linkedMeasurements(raw:Bag){
 const data=attacks(raw);
 const threats=data.status==='QUALIFIED'&&Array.isArray(data.value)&&
   raw.deedEvidence.coverage?.limits?.length===0&&raw.deedEvidence.coverage.relations==='LOCKED_TEAMS'?
   data.value.map(({steps,around,support,defence,...attack})=>({...attack,defence:{objects:defence?.objects},
    support:Array.isArray(support)?support.map(({steps,around,tributeSourceEventIds,...s}:Bag)=>s):null})):[];
 const castles=Array.isArray(raw.participants)?raw.participants.flatMap((p:Bag)=>{
  const ages=playerEvidence(raw,p.replaySlot,'ages');
  if(ages.status!=='QUALIFIED'||!Array.isArray(ages.value))return [];
  const c=unique<Bag>(ages.value.filter((a:Bag)=>a.age==='castle'));
  return c?.reached===true&&c.unclearCancellation===false&&natural(c.arrivalAtMs)?
   [{slot:p.replaySlot,at:c.arrivalAtMs}]:[];
 }):[];
 return {threats,castles};
}

export function opposed(game:Game,a:string,b:string){
 const {source,statistics}=game;
 const facts=statistics.matchFacts,lock=facts?.rules?.lockTeams;
 if(lock?.status!=='DECODED'||lock.value!==true||!Array.isArray(facts.players))return false;
 const team=(id:string)=>{
  const p=source.roster.find(p=>p.playerId===id);
  if(!p?.teamId)return;
  const rows=facts.players.filter((f:Bag)=>f.replaySlot===p.replaySlot);
  const t=rows.length===1?rows[0].lobbyTeamIdRaw:null;
  return Number.isSafeInteger(t)&&t>0?t:undefined;
 };
 const x=team(a),y=team(b);
 return !!x&&!!y&&x!==y&&source.roster.find(p=>p.playerId===a)?.teamId!==source.roster.find(p=>p.playerId===b)?.teamId;
}

export function seriousAttacks(game:Game){
 const {statistics,source}=game;
 const player=(slot:number)=>source.roster.find(p=>p.replaySlot===slot)?.playerId;
 const rows:Bag[]=statistics.linkedMeasurements?.threats??[];
 return rows.flatMap(t=>{
  const actor=player(t.attackerPlayerId),victim=player(t.victimPlayerId);
  if(!actor||!victim||!opposed(game,actor,victim)||!t.attackId||!natural(t.operationOrdinal)||
    !natural(t.startedAtMs)||!natural(t.endedAtMs)||t.endedAtMs-t.startedAtMs<60000||
    !natural(statistics.scope?.observedUntilMs)||t.endedAtMs>statistics.scope.observedUntilMs||
    t.ownerStruckHereBeforeAtMs!==null||!natural(t.objects)||t.objects<20||
    !natural(t.attackOrders)||!t.attackOrders||t.leftOutOrders!==0||t.unreadTargetOrders!==0||
    rows.some(o=>o!==t&&o.attackId===t.attackId))return [];
  return [{actor,victim,t}];
 });
}

export function grievanceOpeners(current:Pick<Current,'battles'>,facts:readonly import('./eventEvidence.js').QualifiedEventEvidence[],
 policy:{seriousAttacks?:boolean;acceptedEliminations?:boolean}){
 const out:NonNullable<LinkedHistory['openers']>=[];
 for(const {battleId,sources} of current.battles){
  for(const game of sources){
   const {eventId,gameId,outcome}=game.source;
   if(outcome.qualification!=='OFFICIAL')continue;
   if(policy.seriousAttacks)for(const {actor,victim,t} of seriousAttacks(game)){
    out.push({kind:'SERIOUS_ATTACK',battleId,eventId,gameId,actor,victim,
     startedAtMs:t.startedAtMs,endedAtMs:t.endedAtMs,
     revision:digest(['SERIOUS_ATTACK',sharedRecording(game.source),t])});
   }
   if(policy.acceptedEliminations&&sources.length===1)for(const f of facts){
    if(f.kind!=='RECKONING_ELIMINATION'||f.battleId!==battleId||f.eventId!==eventId)continue;
    out.push({kind:'ACCEPTED_ELIMINATION',battleId,eventId,gameId,actor:f.actorPlayerId,victim:f.targetPlayerId,
      revision:digest(['ACCEPTED_ELIMINATION',sharedRecording(game.source),f.sourceRevision])});
   }
  }
 }
 return out;
}

export function significantHelp(game:Game,helper:string,beneficiary:string,at:number|null){
 const participant=game.source.roster.find(p=>p.playerId===helper);
 const slot=participant?.replaySlot;
 if(helper===beneficiary||!participant?.teamId||
    game.source.roster.find(p=>p.playerId===beneficiary)?.teamId!==participant.teamId)return;
 if(!slot||at===null||!natural(at))return;
 const threat=unique(seriousAttacks(game).filter(({victim,t})=>victim===beneficiary&&
   t.startedAtMs<=at&&at<=t.endedAtMs))?.t;
 if(!threat||!Array.isArray(threat.support)||!natural(threat.defence?.objects))return;
 const allies:Bag[]=threat.support.filter((s:Bag)=>s.allied===true);
 if(new Set(allies.map(s=>s.playerId)).size!==allies.length||allies.some(s=>!natural(s.objects)))return;
 const h=allies.find(s=>s.playerId===slot);
 if(!h||at<h.firstAtMs||at>h.lastAttackOrderAtMs||h.firstAtMs<=threat.startedAtMs||h.firstAtMs>h.firstAttackOrderAtMs||
   ![h.firstAtMs,h.firstAttackOrderAtMs,h.lastAttackOrderAtMs].every(natural)||
   h.lastAttackOrderAtMs>threat.endedAtMs||h.lastAttackOrderAtMs-h.firstAttackOrderAtMs<30000||
   h.objectsStationed!==0||h.objectsOfUnknownOrigin!==0||h.objectsFromOutside!==h.objects||
   h.ordersOnSharedGround!==0||h.leftOutOrders!==0||h.unclearOrders!==0||!h.objects)return;
 const defenders=threat.defence.objects+allies.reduce((n,s)=>n+s.objects,0);
 if(!natural(defenders)||h.objects<15&&3*h.objects<defenders)return;
 return {unprovokedBaseAttack:true,sentFromOutsideAfterStart:true,sharedChoke:false,
  attackSeconds:Math.floor((threat.endedAtMs-threat.startedAtMs)/1000),attackers:threat.objects,
  fightingSeconds:Math.floor((h.lastAttackOrderAtMs-h.firstAttackOrderAtMs)/1000),helpers:h.objects,defenders,
  attackId:threat.attackId};
}

export function closeGame(game:Game,a:string,b:string){
 const {statistics:s,source}=game,until=s.scope?.observedUntilMs;
 if(source.roster.length!==2||!opposed(game,a,b)||!natural(until)||until<1800000||
    !Array.isArray(s.participants)||s.participants.length!==2||
    conflictDecision(s.gameConditions,2).status!=='COUNTS')return false;
 const times=[];
 for(const p of source.roster){
  const castle=unique<Bag>((s.linkedMeasurements?.castles??[]).filter((c:Bag)=>c.slot===p.replaySlot));
  if(!castle||!natural(castle.at)||castle.at>until)return false;
  times.push(castle.at);
  const raids=unique<Bag>(s.participants.filter((x:Bag)=>x.replaySlot===p.replaySlot))?.military?.engagements?.raidEvidence?.initiatedEpisodes;
  const opponent=source.roster.find(o=>o.playerId!==p.playerId)!.replaySlot;
  if(!Array.isArray(raids)||raids.length<2||raids.some(r=>r.victimPlayerId!==opponent||
    !natural(r.startedAtMs)||!natural(r.endedAtMs)||r.endedAtMs<r.startedAtMs||r.endedAtMs>until)||
    new Set(raids.map(r=>r.startedAtMs)).size!==raids.length)return false;
 }
 return Math.abs(times[0]-times[1])<=120000;
}

// Every earlier official meeting must be accounted for. A non-singleton
// series, uncertain outcome, or unsettled meeting breaks this supported run.
export function recordedEscalations(current:Pick<Current,'battles'|'occurrenceBattles'>,ids:string[],
 history:LinkedHistory,chapters:HistoricalChapter[],effects:import('../engines/socialV1History/history.js').AdmittedEffect[]){
 const out:NonNullable<LinkedHistory['escalations']>=[];
 const streaks=new Map<string,{winner:string;proof:string[]}>();
 for(const battleId of ids){
  const b=history.battles.find(x=>x.battleId===battleId&&x.officialMain);
  if(!b){
   // Never silently bridge an intervening Duel, Warmup or unclassified
   // meeting. This detector only certifies runs of official Main Games.
   const meeting=current.occurrenceBattles.find(x=>x.battleId===battleId)?.match;
   if(!Array.isArray(meeting?.participants))streaks.clear();
   else if(meeting.participants.length===2)
    streaks.delete(JSON.stringify(meeting.participants.map((p:Bag)=>p.playerId).sort()));
   continue;
  }
  const games=current.battles.find(x=>x.battleId===battleId)?.sources??[];
  const match=current.occurrenceBattles.find(x=>x.battleId===battleId)?.match;
  const {eventId}=b;
  for(const game of games){
   const {gameId,authorityRevision:sourceAuthority}=game.source;
   for(const row of effects.filter(e=>e.sourceAuthority===sourceAuthority&&e.battleId===battleId&&e.gameId===gameId)){
    const c=row.claim,s=c.subject;
    const f=history.findings?.find(f=>f.claimId===c.claimId&&f.claimRevision===c.claimRevision);
    if(c.ruleId!=='B1'||s.system!=='RELATIONSHIP'||!f?.unprovokedBaseAttack||!b.settled)continue;
    out.push({eventId,battleId,gameId,sourceAuthority,a:s.toPlayerId,b:s.fromPlayerId,status:'QUALIFIED',
     historicalPosition:c.historicalPosition,kind:'IMPORTANT_ASSIST',incidentId:c.incidentId,
     revision:digest(['assist',sharedRecording(game.source),b.result,c.incidentId,c.historicalPosition.recordingAtMs])});
   }
  }
  if(b.humans.length!==2)continue;
  const [a,other]=[...b.humans].sort(),pair=JSON.stringify([a,other]);
  const game=unique(games),source=game?.source,winner=unique(source?.outcome.winningPlayerIds??[]);
  if(!game||!source||!b.settled||source.outcome.qualification!=='OFFICIAL'||!winner||!b.humans.includes(winner)||
    match?.format!=='ONE_V_ONE'||match.seriesRule?.maxGames!==1||match.canonicalResult?.winningPlayerIds?.length!==1||
    match.canonicalResult.winningPlayerIds[0]!==winner||!opposed(game,a,other)){
   streaks.delete(pair);continue;
  }
  const last=streaks.get(pair),proof=digest([battleId,sharedRecording(source),b.result,winner]);
  const prior=last?.winner===winner?last.proof:[];
  streaks.set(pair,{winner,proof:[...prior,proof].slice(-3)});
  if(!last||last.winner===winner||last.proof.length!==3||!closeGame(game,a,other))continue;
  const ch=chapters.find(c=>c.battleId===battleId&&c.gameId===source.gameId&&c.sourceAuthority===source.authorityRevision);
  if(!ch?.order)continue;
  out.push({eventId,battleId,gameId:source.gameId,sourceAuthority:source.authorityRevision,a,b:other,winner,
   revision:digest(['streak',last.proof,proof]),kind:'STREAK_ENDED_CLOSE',status:'QUALIFIED',
   historicalPosition:{order:'ORDERED',leagueOrderKey:ch.order.key,gameNumber:1,recordingAtMs:Number.MAX_SAFE_INTEGER,operationOrdinal:1}});
 }
 return out;
}
