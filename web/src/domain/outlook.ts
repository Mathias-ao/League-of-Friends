import {currentLeagueEvent,isWarmupMatch,type EventRecord,type LeagueSnapshot} from './league';
import {isPastBattle} from './battleRegister';
import {nextStep,stepWhen} from './nextStep';
import {leadingRecording} from './recordingState';

/** One line on what comes next for the viewer, from the same next Event as everywhere. */
export function outlook(snapshot:Pick<LeagueSnapshot,'viewer'|'events'|'matches'|'enteredSeason'>,now=Date.now()):{text:string;event?:EventRecord}{
  const event=currentLeagueEvent(snapshot,now);
  if(!event)return {text:(snapshot.enteredSeason?'You are in this Season. ':'You have not entered this Season yet. ')+'The next Event has not been announced.'};
  const step=nextStep({event,battles:snapshot.matches.filter(match=>match.eventId===event.eventId),viewerId:snapshot.viewer?.playerId},now);
  return {text:[event.title,step?.text,step&&stepWhen(step,now,event.timezone)].filter(Boolean).join(' · ')+'.',event};
}

/** What waits for the Emperor, only from what is already read: drafts, Main Battles without a pairing, recordings to review, disputed results.
 * One entry for each Battle, gone once its result is official. */
export function awaitingEmperor(snapshot:Pick<LeagueSnapshot,'events'|'matches'>,now=Date.now()):{key:string;text:string;eventId?:string;matchId?:string}[]{
  const at=(value:string|null|undefined)=>Date.parse(value??''),names=(match:LeagueSnapshot['matches'][number])=>match.participants.map(player=>player.steamName).join(' vs '),title=(id:string|null|undefined)=>snapshot.events.find(event=>event.eventId===id)?.title;
  return [
    ...snapshot.events.filter(event=>event.status==='DRAFT').map(event=>({key:'draft:'+event.eventId,text:`Publish ${event.title}, still a draft`,eventId:event.eventId})),
    ...snapshot.events.filter(event=>['PUBLISHED','ACTIVE'].includes(event.status)&&!event.officialMatchIds?.length&&(at(event.checkInClosesAt)<=now||at(event.startsAt)<=now)&&
      !snapshot.matches.some(match=>match.eventId===event.eventId&&!isWarmupMatch(match)&&!match.replacementMatchId))
      .map(event=>({key:'pairing:'+event.eventId,text:`Pair the Main Battle of ${event.title}`,eventId:event.eventId})),
    ...snapshot.matches.filter(match=>!isPastBattle(match)&&match.status!=='DISPUTED'&&['AWAITING_REVIEW','NAMES_NEED_REVIEW'].includes(leadingRecording(match)?.state??'')).map(match=>({key:'review:'+match.matchId,text:`Review a recording${title(match.eventId)?' in '+title(match.eventId):''}: ${names(match)}`,matchId:match.matchId})),
    ...snapshot.matches.filter(match=>match.status==='DISPUTED').map(match=>({key:'dispute:'+match.matchId,text:`Settle a disputed result${title(match.eventId)?' in '+title(match.eventId):''}: ${names(match)}`,matchId:match.matchId})),
  ];
}
