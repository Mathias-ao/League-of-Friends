import {battleState} from './battleRegister';
import {eventStanding} from './eventStanding';
import {formatName,isMainEventMatch,isWarmupMatch,officialWinners,type EventRecord,type EventWarmupDetail,type MatchRecord} from './league';
import {leadingRecording,reasonText} from './recordingState';

/** The one next step of the viewer in an Event: where they stand, the time that matters, and at most one thing to do.
 * The Season tab, the Event cards and every tab of the Event say the same, because they all ask here. */
export interface NextStep {
  state:'answer'|'closed'|'waitlist'|'check-in'|'missed'|'registered'|'warmup'|'paired'|'review'|'reading'|'refused'|'pending'|'settled'|'waiting'|'over';
  /** The most prominent words. */
  text:string;
  /** Something of the viewer's own is safely done. */
  done?:boolean;
  detail?:string;
  time?:{label:string;at:string};
  act?:{kind:'REGISTER'|'CHECK_IN'|'BATTLE'|'WARMUP'|'VERDICT';label:string;matchId?:string};
}
export interface NextStepInput {
  event:EventRecord;
  /** The Battles of this Event, of everyone. */
  battles:MatchRecord[];
  viewerId?:string;
  /** Only the open Event knows the letters and who can be challenged. */
  warmup?:Pick<EventWarmupDetail,'challenges'|'challengeOpen'|'eligibleOpponents'|'mode'>;
  points?:(match:MatchRecord)=>string|null;
}
const time=(value:string|null|undefined)=>Date.parse(value??'');

export function nextStep({event,battles,viewerId,warmup,points}:NextStepInput,now:number):NextStep|null{
  const place=eventStanding(event,now),at=(label:string,value:string|null|undefined)=>time(value)>now?{time:{label,at:value!}}:{};
  const map=(config:EventRecord['gameConfig'])=>config?.maps.pool.join(' or ');
  const own=battles.filter(match=>!!viewerId&&match.participants.some(player=>player.playerId===viewerId)&&!match.replacementMatchId&&!['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(match.status));
  const rank=['ACTIVE','AWAITING_CONFIRMATION','READY','SCHEDULED','DISPUTED','COMPLETED'],order=(match:MatchRecord)=>(rank.indexOf(match.status)+7)%7;
  const first=(rows:MatchRecord[])=>[...rows].sort((a,b)=>order(a)-order(b)||(time(a.playOpensAt)||0)-(time(b.playOpensAt)||0))[0];
  const main=first(own.filter(isMainEventMatch)),bout=event.warmupEnabled===false?undefined:first(own.filter(isWarmupMatch));

  /** One Battle in the viewer's words. */
  const battle=(match:MatchRecord,warm:boolean):NextStep=>{
    const side=match.participants.find(player=>player.playerId===viewerId),others=match.participants.filter(player=>player.playerId!==viewerId);
    const foes=side?.team!=null&&others.some(player=>player.team!==side.team)?others.filter(player=>player.team!==side.team):others;
    // A Battle keeps the rules it was given: a map is named only where the announced one is surely its own.
    const letter=warm?warmup?.challenges.find(row=>row.matchId===match.matchId)?.option?.gameConfig:null;
    const played=letter?map(letter):event.materialChange||warm&&event.warmupMode==='SEMI_OPEN'?undefined:map(warm?event.warmupGameConfig:event.gameConfig),versus=(foes.length?'You vs '+(foes.length>3?foes.slice(0,2).map(player=>player.steamName).join(', ')+` and ${foes.length-2} more`:foes.map(player=>player.steamName).join(' & ')):match.aiOpponent?'You vs AI':'Your Battle')+(played?' · '+played:'');
    const open=(label:string)=>({act:{kind:'BATTLE' as const,label,matchId:match.matchId}}),{state}=battleState(match,now),recording=leadingRecording(match);
    if(state==='completed'){
      const winners=match.participants.filter(player=>officialWinners(match)!.includes(player.playerId)).map(player=>player.steamName).join(' & '),mine=points?.(match);
      return {state:'settled',done:true,text:winners+' won'+(mine?' · '+mine:''),...open('View result')};
    }
    if(state==='disputed')return {state:'pending',text:'Result disputed',detail:'The Emperor decides.',...open('View details')};
    if(state==='pending')return {state:'pending',text:'Result pending',...open('View details')};
    if(state==='confirm')return {state:'pending',text:'A result awaits confirmation',detail:versus,...open('Review result')};
    if(state==='reading')return {state:'reading',text:'Processing recording',detail:versus};
    if(state==='failed')return {state:'refused',text:'The recording could not be used',detail:reasonText(recording?.reason,true),...open('Replace recording')};
    if(state==='review'){
      const other=recording?.reason?.code==='MAP_MISMATCH'&&recording.reason.recordedMap&&recording.reason.expectedMaps?.length;
      return {state:'review',text:other?`${recording!.reason!.recordedMap} recorded · ${recording!.reason!.expectedMaps!.join(' or ')} required`:'Recording under review',
        detail:recording?.state==='NAMES_NEED_REVIEW'?'The Emperor confirms the recording names.':'The Emperor decides.',...open('View details')};
    }
    if(state==='opens')return {state:'paired',text:versus,...at('Opens',match.playOpensAt),...open(warm?'Open warmup':'Open battle')};
    return {state:warm?'warmup':'paired',text:versus,...(warm?{}:{detail:match.draftRequired&&match.status==='READY'?'The civilization draft comes first.':'Send the recording after play.'}),...open(warm?'Open warmup':'Open battle')};
  };

  if(event.status==='DRAFT')return null;
  if(event.status==='CANCELLED'||event.status==='POSTPONED')return {state:'over',text:event.status==='CANCELLED'?'Event cancelled':'Event postponed'};
  if(event.status==='COMPLETED'){
    if(event.mainNotPlayed)return {state:'over',text:'Closed without a main Battle',act:{kind:'VERDICT',label:'View the Warmups'}};
    const settled=main&&officialWinners(main)?battle(main,false):null;
    return {state:'over',text:settled?.text??'The Event has concluded',done:!!settled,act:{kind:'VERDICT',label:'Witness the Imperial Verdict'}};
  }
  // An open check-in comes before everything else: it is the one step that time takes away.
  if(place.act==='CHECK_IN'&&!main)return {state:'check-in',done:true,text:'Registered',...at('Check-in closes',event.checkInClosesAt),act:{kind:'CHECK_IN',label:'Draw Steel · Check in'}};
  if(main&&place.state!=='waiting')return battle(main,false);
  if(!['registered','checked-in'].includes(place.state)){
    const left=event.maxParticipants==null?null:event.maxParticipants-(event.confirmedCount??0),terms=[map(event.gameConfig),event.competitionStyle&&formatName(event.competitionStyle)].filter(Boolean).join(' · ');
    const register=place.act==='REGISTER'?{act:{kind:'REGISTER' as const,label:'Raise Banner · Register'}}:{},closes=at('Registration closes',event.signupDeadlineAt);
    switch(place.state){
      case 'unanswered':return {state:'answer',text:[left==null?'Registration is open':left>0?`${left} ${left===1?'place':'places'} left`:'Full · the waiting list is open',terms].filter(Boolean).join(' · '),...closes,...register};
      case 'declined':return {state:'answer',text:'You declined',...(place.act?closes:{}),...register};
      case 'opens':return {state:'closed',text:'Not open yet',...at('Registration opens',event.signupOpensAt)};
      case 'full':return {state:'closed',text:'Event full',...at('Main Battle',event.startsAt)};
      case 'waiting':return {state:'waitlist',text:'On the waiting list',...at('Main Battle',event.startsAt)};
      case 'absent':return {state:'missed',text:'You were marked absent'};
      case 'closed':return {state:'closed',text:'Registration closed',...at('Main Battle',event.startsAt)};
      default:return null;
    }
  }
  if(event.officialMatchIds?.length&&battles.some(match=>isMainEventMatch(match)&&event.officialMatchIds!.includes(match.matchId)))return {state:'waiting',text:'You are not paired in this Main Battle',...at('Main Battle',event.startsAt)};
  if(place.state==='checked-in')return {state:'waiting',done:true,text:place.label,detail:'Waiting for draw approval.',...at('Main Battle',event.startsAt)};
  if(time(event.checkInClosesAt)<=now)return {state:'missed',text:'Check-in closed · You missed check-in',detail:'Only the Emperor can still add you.'};

  // Before the check-in its time is told, whatever the Warmup is waiting for.
  const deadline=time(event.checkInOpensAt)>now?at('Check-in opens',event.checkInOpensAt):at('Main Battle',event.startsAt);
  if(bout&&!officialWinners(bout)){const step=battle(bout,true);return {...step,...deadline};}
  const registered:NextStep={state:'registered',done:true,text:'Registered',...deadline};
  if(bout||event.warmupEnabled===false)return registered;
  const waiting=warmup?.challenges.filter(letter=>letter.status==='PENDING'&&!(time(letter.deadlineAt??event.warmupClosesAt)<=now)&&(letter.participantIds?.length?letter.participantIds:[letter.challengerPlayerId,letter.guestPlayerId]).includes(viewerId??''))??[];
  const asked=waiting.find(letter=>letter.challengerPlayerId!==viewerId&&!letter.acceptedPlayerIds?.includes(viewerId??''));
  const listed=!warmup&&event.pendingWarmupChallenge&&!(time(event.pendingWarmupChallenge.deadlineAt)<=now)?event.pendingWarmupChallenge.challengerName:null;
  if(asked||listed)return {state:'warmup',text:`${asked?.challengerName??listed??'A player'} challenges you`,...deadline,act:{kind:'WARMUP',label:'Respond'}};
  if(waiting.length)return {state:'warmup',text:waiting.length>1||(waiting[0].participantIds?.length??0)>2?'Waiting for replies to your challenge':`Waiting for ${(waiting[0].challengerPlayerId===viewerId?waiting[0].guestName:waiting[0].challengerName)??'a reply'}`,...deadline};
  return warmup?.mode&&warmup.challengeOpen&&warmup.eligibleOpponents?.length?{...registered,act:{kind:'WARMUP',label:'Challenge a player'}}:registered;
}

/** Only the hour when it is today, the date as well when it is not. */
export function stepTime(value:string,now:number,timeZone?:string){
  const zone=timeZone?{timeZone}:{},day=(at:number)=>new Intl.DateTimeFormat('en-CA',{dateStyle:'short',...zone}).format(at),at=Date.parse(value);
  return new Intl.DateTimeFormat(undefined,{...(day(at)===day(now)?{}:{weekday:'short',day:'numeric',month:'short'}),hour:'2-digit',minute:'2-digit',timeZoneName:'short',...zone}).format(at);
}
/** The label and its hour as one phrase. */
export const stepWhen=(step:NextStep,now:number,timeZone?:string)=>{
  if(!step.time)return null;
  const hour=stepTime(step.time.at,now,timeZone);
  return step.time.label+(/^\d/.test(hour)&&!/[a-z]{3}/.test(hour)?' at ':' · ')+hour;
};
