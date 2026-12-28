import {LeagueEvent,type EventRecord} from './league';

/** Where the viewer stands in one Event and what they may do there. One decision for Season, Events and the Call to Arms. */
export interface EventStanding {
  state:'none'|'checked-in'|'check-in'|'registered'|'waiting'|'absent'|'declined'|'unanswered'|'opens'|'full'|'closed';
  label:string;
  /** The one thing to do now. */
  act:'REGISTER'|'CHECK_IN'|null;
  /** Decline answers a call not yet answered; Withdraw gives a place back. */
  leave:'DECLINE'|'WITHDRAW'|null;
}
export function eventStanding(event:EventRecord,now=Date.now()):EventStanding{
  const record=new LeagueEvent(event),own=event.viewer,at=(value:string|null|undefined)=>Date.parse(value??'');
  const standing=(state:EventStanding['state'],label:string,act:EventStanding['act']=null,leave:EventStanding['leave']=null)=>({state,label,act,leave});
  if(event.status==='DRAFT')return standing('opens','Waiting for publication');
  if(!['PUBLISHED','ACTIVE'].includes(event.status))return standing('none','');
  const answering=record.canRsvp(now);
  if(own?.rsvp==='YES'){
    const leave=answering?'WITHDRAW':null;
    if(own.signupState==='WAITING_LIST')return standing('waiting','On the waiting list',null,leave);
    if(own.signupState==='CONFIRMED'){
      if(own.attendanceStatus==='CHECKED_IN')return standing('checked-in','Checked in',null,leave);
      if(own.attendanceStatus==='LATE_ADDED')return standing('checked-in','Added to attendance',null,leave);
      if(own.attendanceStatus==='NO_SHOW')return standing('absent','Marked absent');
      return record.canCheckIn(now)?standing('check-in','Check-in is open','CHECK_IN',leave):standing('registered','Registered',null,leave);
    }
  }
  if(own?.rsvp==='NO')return standing('declined','Declined',answering?'REGISTER':null);
  if(answering)return event.maxParticipants!=null&&(event.confirmedCount??0)>=event.maxParticipants&&event.waitingListEnabled===false
    ?standing('full','Full',null,'DECLINE'):standing('unanswered','Your answer is awaited','REGISTER','DECLINE');
  return at(event.signupOpensAt)>now?standing('opens','Registration has not opened'):standing('closed','Registration closed');
}
