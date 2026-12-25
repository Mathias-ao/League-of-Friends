import type {DocumentData as Data} from 'firebase-admin/firestore';
import {holderAt,performance,type TrophyStanding} from '../engines/trophies.js';
import {NOT_PLAYED} from '../domain/types.js';

/** Significant-event announcements (13): the window players meet first on entering a page. Every one is worked out from
 * the records as they are now, so a correction takes it back. `deliver` alone decides who receives it. */
const NEWS_DAYS=14;
type Facts=
  |{kind:'TROPHY';trophy:string;holder:string;from:string|null;record:string;matchId:string|null}
  |{kind:'VERDICT';eventId:string;title:string};
interface Sent {
  /** The same as long as it is the same news: a device remembers it as seen. */
  id:string;
  /** The page it opens on. */
  surface:'season'|'events'|'battles'|'players'|'war-room'|'statistics';
  /** It waits for an answer or for its end, and comes back on every visit until then. */
  stays?:true;
}
export type Announcement=Sent&Facts;
export type Source=Announcement&{
  /** Everyone, or only these players. */
  to:'LEAGUE'|readonly string[];
  /** It speaks of Relationships or the War Room, so it waits for the Grand Opening (12 §3.2). */
  veiled:boolean;
  atMs:number;
};

/** What this player may be told now, oldest first. */
export function deliver(sources:readonly Source[],{playerId,opened,nowMs}:{playerId:string;opened:boolean;nowMs:number}):Announcement[]{
  return sources.filter(row=>(row.to==='LEAGUE'||row.to.includes(playerId))&&(opened||!row.veiled&&row.surface!=='war-room')
    &&row.atMs<=nowMs&&(row.stays||row.atMs>nowMs-NEWS_DAYS*86_400_000))
    .sort((a,b)=>a.atMs-b.atMs||(a.id<b.id?-1:1)).map(({to:_to,veiled:_veiled,atMs:_atMs,...sent})=>sent);
}

/** The latest change of each trophy, while the Battle that won it stands. `battles`: the official ones; without an Event
 * a Battle is a contest, which is not mentioned before the opening. */
export function trophyAnnouncements(trophies:readonly TrophyStanding[],battles:ReadonlyMap<string,{eventId:string|null}>,nameOf:(playerId:string)=>string,opened:boolean,nowMs:number):Source[]{
  return trophies.flatMap(trophy=>{
    const now=holderAt(trophy,nowMs),battle=now&&battles.get(now.matchId);
    if(!now||!battle)return [];
    const before=trophy.possessions.filter(row=>row.fromMs<=nowMs).at(-2);
    return [{kind:'TROPHY',id:`trophy:${trophy.trophyId}:${now.playerId}:${now.fromMs}`,surface:opened?'war-room':'players',to:'LEAGUE',veiled:false,atMs:now.fromMs,
      trophy:trophy.name,holder:nameOf(now.playerId),from:before?nameOf(before.playerId):null,record:performance(trophy.trophyId,now.score),
      matchId:opened||battle.eventId?now.matchId:null} satisfies Source];
  });
}

/** The Imperial Verdict of an Event that has concluded, while nothing in it is provisional: every Battle that counts has its
 * result and its points, as `standingsSettled` asks of the Event's page. */
export function verdictAnnouncements(events:readonly {id:string;event:Data;battles:readonly Data[]}[]):Source[]{
  return events.flatMap(({id,event,battles})=>{
    const played=battles.filter(battle=>!NOT_PLAYED.includes(battle.status)&&!battle.replacementMatchId);
    const settled=(battle:Data)=>battle.status==='COMPLETED'&&!!battle.canonicalResult&&!battle.activeResultDisputeId&&
      battle.scoringResultRevision===battle.canonicalResult.revision&&battle.scoringState!=='PLACEMENTS_PENDING';
    if(event.status!=='COMPLETED'||!event.completedAt||!played.some(battle=>battle.scoringSnapshot?.rules?.act==='MAIN')||!played.every(settled))return [];
    return [{kind:'VERDICT',id:`verdict:${id}`,surface:'events',to:'LEAGUE',veiled:false,atMs:event.completedAt.toMillis(),
      eventId:id,title:String(event.title??id)} satisfies Source];
  });
}
