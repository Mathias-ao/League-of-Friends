import {currentLeagueEvent,isWarmupMatch,type EventRecord,type LeagueSnapshot} from './league';
import {eventStanding} from './eventStanding';
import {leadingRecording} from './recordingState';
import {publishedEventTime} from './eventPlaque';

/** One line on what comes next for the viewer, from the same next Event as everywhere. */
export function outlook(snapshot:Pick<LeagueSnapshot,'viewer'|'events'|'matches'|'enteredSeason'>,now=Date.now()):{text:string;event?:EventRecord}{
  const event=currentLeagueEvent(snapshot,now);
  if(!event)return {text:(snapshot.enteredSeason?'You are in this Season. ':'You have not entered this Season yet. ')+'The next Event has not been announced.'};
  const when=(value:string|null|undefined)=>publishedEventTime(value,event.timezone),{title}=event;
  const line:Partial<Record<ReturnType<typeof eventStanding>['state'],string>>={
    'check-in':`Check-in for ${title} is open until ${when(event.checkInClosesAt)}.`,
    'checked-in':`You are checked in for ${title}. Your Battle appears once the pairing is made.`,
    registered:`You are registered for ${title}. Check-in opens ${when(event.checkInOpensAt)}.`,
    waiting:`You are on the waiting list of ${title}.`,
    unanswered:`${title} awaits your answer.`,
    opens:`Registration for ${title} opens ${when(event.signupOpensAt)}.`,
  };
  const state=eventStanding(event,now).state;
  return {text:state==='registered'&&!(Date.parse(event.checkInOpensAt??'')>now)?`You are registered for ${title}.`:line[state]??`Next is ${title}, ${when(event.startsAt)}.`,event};
}

/** The way through one Event, only with the steps it really has. */
export const eventSteps=(event:EventRecord)=>['Register',event.warmupEnabled!==false&&'Warmup, if you like','Check in',event.gameConfig?.civilizations.mode==='DRAFT'&&'Draft civilizations','Main Battle','Send the recording'].filter((step):step is string=>!!step);

/** What waits for the Emperor, only from what is already read: drafts, Main Battles without a pairing, recordings to review, disputed results. */
export function awaitingEmperor(snapshot:Pick<LeagueSnapshot,'events'|'matches'>,now=Date.now()):{key:string;text:string;eventId?:string;matchId?:string}[]{
  const at=(value:string|null|undefined)=>Date.parse(value??''),title=(id:string|null|undefined)=>snapshot.events.find(event=>event.eventId===id)?.title;
  return [
    ...snapshot.events.filter(event=>event.status==='DRAFT').map(event=>({key:'draft:'+event.eventId,text:`Publish ${event.title}, still a draft`,eventId:event.eventId})),
    ...snapshot.events.filter(event=>['PUBLISHED','ACTIVE'].includes(event.status)&&!event.officialMatchIds?.length&&(at(event.checkInClosesAt)<=now||at(event.startsAt)<=now)&&
      !snapshot.matches.some(match=>match.eventId===event.eventId&&!isWarmupMatch(match)&&!match.replacementMatchId))
      .map(event=>({key:'pairing:'+event.eventId,text:`Pair the Main Battle of ${event.title}`,eventId:event.eventId})),
    ...snapshot.matches.filter(match=>['AWAITING_REVIEW','NAMES_NEED_REVIEW'].includes(leadingRecording(match)?.state??'')).map(match=>({key:'review:'+match.matchId,text:`Review a recording${title(match.eventId)?' in '+title(match.eventId):''}: ${match.participants.map(player=>player.steamName).join(' vs ')}`,matchId:match.matchId})),
    ...snapshot.matches.filter(match=>match.status==='DISPUTED').map(match=>({key:'dispute:'+match.matchId,text:`Settle a disputed result${title(match.eventId)?' in '+title(match.eventId):''}`,matchId:match.matchId})),
  ];
}
