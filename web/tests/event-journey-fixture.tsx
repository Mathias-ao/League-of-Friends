import '../src/ruby-scrollbar.css';
import '../src/relationship-chronicle.css';
import React from 'react';
import '../src/battle-details.css';
import miniatures from './verdict-miniatures.jpg';
import type {VerdictIllustration} from '../src/ui/ImperialVerdict';
import type {EventTreasury} from '../src/domain/league';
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
 const final=['verdict','single','empty','unavailable'].includes(state),duel=state==='duel',register=state==='registration';
 const settled=final||state==='provisional';
 const data=eventDesignPreview(await repository.event('E001'),snapshot,settled?'released':'main');
 const time=(hours:number)=>new Date(Date.now()+hours*3600000).toISOString();
 const roster=data.signup.confirmed!;
 const config=defaultEventGame();
 let illustration:VerdictIllustration|undefined;
 const awaiting=['ffa','regicide','hill'].includes(state);
 if(state==='regicide'||state==='hill')config.victory={conquest:false,relic:false,wonder:false,customRuleCode:state==='hill'?'KING_OF_THE_HILL':'REGICIDE'};
 Object.assign(data.event,{title:'The Winter Conquest',artworkUrl:null,competitionStyle:duel?'ONE_V_ONE':'FOUR_V_FOUR',
   gameConfig:config,warmupEnabled:state!=='no-prelude',warmupOpensAt:time(-24),warmupClosesAt:time(final?-1:12),
   startsAt:time(settled||state==='underway'?-5:2),signupDeadlineAt:time(1),checkInOpensAt:time(duel?1:-1),checkInClosesAt:time(2)});
 Object.assign(data.viewer,{role:duel?'ADMIN':'PLAYER',...(!settled?{attendanceStatus:'NOT_CHECKED'}:{}),
    ...(register?{signupState:'NONE',rsvp:'NO'}:{})});
 snapshot.viewer!.role=data.viewer.role;
 data.event.seasonId=snapshot.season?.seasonId;
 const count=Number(new URLSearchParams(location.search).get('count'));
 if(count&&count<=16&&count>=2){
   while(roster.length<count)roster.push({...roster[0],playerId:'extra'+roster.length,steamName:'Guest '+roster.length});
   roster.splice(count);
   data.signup.confirmedCount=roster.length;
   data.event.maxParticipants=count;
 }
 if(duel)roster.splice(2);
 if(state==='journey'&&count===8)data.viewer.attendanceStatus='CHECKED_IN';
 if(register)roster.shift();
 if(!settled)roster.forEach((p,i)=>{if(i%2===0)p.attendanceStatus='NOT_CHECKED';});
 Object.assign(data.signup,{rosterVisible:true,confirmedCount:roster.length});
 if(awaiting)data.event.competitionStyle=state==='ffa'?'FFA':state==='hill'?'THREE_V_THREE':'TWO_V_TWO';
 if(!settled){
   data.matches=register||awaiting?[]:duel?data.matches.slice(0,1):state==='no-prelude'?data.matches.slice(-1):[data.matches[1],data.matches[2],data.matches[4]];
   if(state==='pairs'){
     data.event.competitionStyle='TWO_V_TWO';
     data.matches=[0,1].map(i=>({matchId:'sample-'+i,format:'TWO_V_TWO',status:'READY',scoringAct:'MAIN',
       participants:roster.slice(i*4,i*4+4).map((player,j)=>({...player,team:j<2?1:2}))}));
   }
   if(state==='underway')data.matches[data.matches.length-1].status='ACTIVE';
   if(data.matches.length>1)data.matches[1]={...data.matches[1],status:'READY',result:null};
   if(data.matches[0]?.status==='COMPLETED')data.matches[0].processingState='PENDING';
   if(duel)data.finalisation={revision:1,canFinalise:false,finalisedAt:null,blockers:[{kind:'PROCESSING',matchId:data.matches[0].matchId,message:'Awaiting settlement'}]};
 }else if(data.roundoff){
   if(!final)data.event.status='ACTIVE';
   if(state!=='unavailable'){
     const gold:EventTreasury={total:85,entries:[
       {component:'WARMUP_COMPLETION',amount:10,matchId:data.matches[0].matchId},
       {component:'WARMUP_VICTORY',amount:5,matchId:data.matches[0].matchId},
       {component:'STREAK_BREAK',amount:10,matchId:data.matches[0].matchId},
       {component:'MAIN_VICTORY',amount:40,matchId:data.matches.at(-1)!.matchId},
       {component:'MAIN_IMPERIAL_VICTORY',amount:20,matchId:data.matches.at(-1)!.matchId}
     ]};
     data.roundoff.viewerTreasury=gold;
     if(state==='verdict'){
       data.roundoff.honours=[{kind:'DISTINCTION',rank:1,playerId:data.viewer.playerId,name:'Keeper of the March',
         description:'Held the citadel.',matchIds:[data.matches.at(-1)!.matchId]}];
       const recipient=data.roundoff.showcase?.at(-1)?.playerIds[0];
       for(const player of [...roster,...data.matches.flatMap(m=>m.participants)])if(player.playerId===recipient)
         player.steamName='Sir Lancelot of the Northern Marches';
     }
     if(snapshot.season)snapshot.season.currentEmperorPlayerId=roster[1].playerId;
     data.roundoff.viewerStanding={state:'RANKED',before:5,after:3};
     const gallery:NonNullable<VerdictIllustration['gallery']>=[
       {art:'standard',title:'Keeper of the March',recipient:'Arthur',proclamation:'His citadel held until the last horn sounded.'},
       {art:'mercy',title:'An act of chivalry',recipient:'Ragnar',proclamation:'Even in victory, Ragnar offered a hand to the fallen.'},
       {art:'seal',recipient:'Steve'}
     ];
     illustration={viewerPunchUpMatchId:data.matches[0].matchId,gallery:state==='single'?gallery.slice(2):state==='provisional'?gallery:[],
       rewards:new Map(roster.slice(1).map(player=>[player.playerId,{total:10,entries:[{component:'MAIN_SERVICE',amount:10,matchId:null}]}]))};
     if(final){
       data.roundoff.points[1].emperor+=1;
       data.roundoff.points[3].main-=1;
     }
     const levels=['SPECIAL','EXTRAORDINARY','EXCEPTIONAL','NOTABLE','NOTABLE'] as const;
     data.roundoff.showcase?.forEach((item,i)=>{item.tier=levels[i];});
   }
   const main=data.matches.find(m=>m.scoringAct==='MAIN');
   if(main&&main.result?.winningPlayerIds){
     main.officialWinningPlayerIds=main.result.winningPlayerIds;
     data.roundoff.reckoning=[{matchId:main.matchId,coverage:'PARTIAL',method:'RECKONING_VICTIM_TESTIMONY_V1',eliminations:[],
       participants:main.participants.map((p,i)=>({playerId:p.playerId,survival:i%4===1?'FALLEN':'STANDING'}))}];
   }
   Object.assign(data.roundoff,{mainSettled:true,standingsSettled:final,
    officialBattles:data.matches.map(m=>({matchId:m.matchId,act:m.scoringAct,winningPlayerIds:m.result?.winningPlayerIds,pointsState:'COMPLETE'}))});
 }
 data.warmup={configured:true,mode:'RIGID',challengeOpen:!final,formats:[{label:'Duel',format:'ONE_V_ONE',gameConfig:config}],
    eligibleOpponents:register||settled?[]:roster.slice(6),challenges:[],eligibleGuests:[],schedule:null,map:'Arabia',isGuest:false,
    aiDifficulty:null,guestAcceptanceDeadlineAt:null} as EventDetail['warmup'];
 if(state==='journey'&&roster.length>6){
   const sender=roster[6];
   data.warmup!.challenges=[{challengeId:'local-letter',status:'PENDING',challengerPlayerId:sender.playerId,challengerName:sender.steamName,
     guestPlayerId:data.viewer.playerId,guestName:'Arthur',deadlineAt:time(1),option:data.warmup!.formats![0]}];
 }
 if(state==='journey'&&count===8){
   data.warmup!.challenges.push({...data.warmup!.challenges[0],challengeId:'second',challengerPlayerId:roster[4].playerId,challengerName:roster[4].steamName});
 }
 if(duel)Object.assign(data.warmup,{pairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',viewerHasOrdinaryWarmup:true});
 return <Modal title={data.event.title} wide className="event-modal event-frame" onClose={()=>location.assign('?state=create')}>
   <style>{'.illuminations .miniature{background-image:url("'+miniatures+'")}'}</style>
   <EventDetails verdictIllustration={illustration} repository={repository} data={data} snapshot={snapshot} busy={false} act={async()=>false} preview={false}
     onUpdated={()=>{}} openMatch={id=>window.alert('Local Battle fixture · '+id)} navigate={()=>{}} enter={()=>{}} openEvent={()=>{}} openPlayer={()=>{}}/>
 </Modal>;
}
