import '../src/ruby-scrollbar.css';
import '../src/relationship-chronicle.css';
import React from 'react';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {eventDesignPreview} from '../src/data/eventDesignPreview';
import {defaultEventGame} from '../src/domain/eventAdministration';
import {EventDetails} from '../src/ui/EventDetails';
import {Modal} from '../src/ui/Primitives';
import type {EventDetail} from '../src/domain/league';

export async function journey(state:string){
 const repository=new PreviewLeagueRepository();
 await repository.signIn();
 await repository.requestMembership('Arthur','','K7M4Q9');
 await repository.enterSeason();
 const snapshot=await repository.load();
 const final=state==='verdict',duel=state==='duel',register=state==='registration';
 const settled=final||state==='provisional';
 const data=eventDesignPreview(await repository.event('E001'),snapshot,settled?'released':'main');
 const time=(hours:number)=>new Date(Date.now()+hours*3600000).toISOString();
 const roster=data.signup.confirmed!;
 const config=defaultEventGame();
 Object.assign(data.event,{title:'The Winter Conquest',artworkUrl:null,competitionStyle:duel?'ONE_V_ONE':'FOUR_V_FOUR',
   gameConfig:config,warmupEnabled:state!=='no-prelude',warmupOpensAt:time(-24),warmupClosesAt:time(final?-1:12),
   startsAt:time(settled||state==='underway'?-5:2),signupDeadlineAt:time(1),checkInOpensAt:time(duel?1:-1),checkInClosesAt:time(2)});
 Object.assign(data.viewer,{role:duel?'ADMIN':'PLAYER',...(!settled?{attendanceStatus:'NOT_CHECKED'}:{}),
    ...(register?{signupState:'NONE',rsvp:'NO'}:{})});
 snapshot.viewer!.role=data.viewer.role;
 if(duel)roster.splice(2);
 if(register)roster.shift();
 if(!settled)roster.forEach((p,i)=>{if(i%2===0)p.attendanceStatus='NOT_CHECKED';});
 Object.assign(data.signup,{rosterVisible:true,confirmedCount:roster.length});
 if(!settled){
   data.matches=register?[]:duel?data.matches.slice(0,1):state==='no-prelude'?data.matches.slice(-1):[data.matches[1],data.matches[2],data.matches[4]];
   if(state==='underway')data.matches[data.matches.length-1].status='ACTIVE';
   if(data.matches.length>1)data.matches[1]={...data.matches[1],status:'READY',result:null};
   if(data.matches[0]?.status==='COMPLETED')data.matches[0].processingState='PENDING';
   if(duel)data.finalisation={revision:1,canFinalise:false,finalisedAt:null,blockers:[{kind:'PROCESSING',matchId:data.matches[0].matchId,message:'Awaiting settlement'}]};
 }else if(data.roundoff){
   if(!final)data.event.status='ACTIVE';
   Object.assign(data.roundoff,{mainSettled:true,standingsSettled:final,viewerTreasury:{total:10,entries:[{component:'WARMUP_COMPLETION',amount:10}]},
    officialBattles:data.matches.map(m=>({matchId:m.matchId,act:m.scoringAct,winningPlayerIds:m.result?.winningPlayerIds,pointsState:'COMPLETE'}))});
 }
 data.warmup={configured:true,mode:'RIGID',challengeOpen:!final,formats:[{label:'Duel',format:'ONE_V_ONE',gameConfig:config}],
    eligibleOpponents:register||settled?[]:roster.slice(6),challenges:[],eligibleGuests:[],schedule:null,map:'Arabia',isGuest:false,
    aiDifficulty:null,guestAcceptanceDeadlineAt:null} as EventDetail['warmup'];
 if(duel)Object.assign(data.warmup,{pairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',viewerHasOrdinaryWarmup:true});
 return <Modal title={data.event.title} wide className="event-modal" onClose={()=>location.assign('?state=create')}>
   <EventDetails repository={repository} data={data} snapshot={snapshot} busy={false} act={async()=>false} preview={false}
     onUpdated={()=>{}} openMatch={id=>window.alert('Local Battle fixture · '+id)} navigate={()=>{}} enter={()=>{}} openEvent={()=>{}} openPlayer={()=>{}}/>
 </Modal>;
}
