import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {EventWarmupChallenges} from '../src/ui/EventWarmupChallenges';
import {defaultEventGame} from '../src/domain/eventAdministration';
import type {EventDetail,EventWarmupInvitation,LeagueRepository} from '../src/domain/league';

const archer={playerId:'a',steamName:'Archer'};
const baron={playerId:'b',steamName:'Baron'};
const captain={playerId:'c',steamName:'Captain'};
const duke={playerId:'d',steamName:'Duke'};
const deadline='2026-03-20T00:00:00Z';
const cardSelector=(name:string)=>`:is(button[aria-label="Open player card for ${name}"],button[aria-label="Challenge ${name}"])`;
const invitation=(challengeId:string,status:string,challengerPlayerId='b',guestPlayerId='a'):EventWarmupInvitation=>({
  challengeId,status,challengerPlayerId,guestPlayerId,challengerName:challengerPlayerId==='b'?'Baron':'Third-party challenger',
  guestName:guestPlayerId==='a'?'Archer':'Third-party guest',deadlineAt:deadline,
});

function event():EventDetail{
  return {
    event:{eventId:'E1',title:'Spring campaign',status:'ACTIVE',startsAt:'2026-03-25T00:00:00Z',warmupClosesAt:deadline},
    viewer:{playerId:archer.playerId,rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'},
    signup:{confirmedCount:4,waitingListCount:0,rosterVisible:true,confirmed:[archer,baron,captain,duke]},
    warmup:{configured:true,mode:'SEMI_OPEN',formats:[
      {label:'Duel',format:'ONE_V_ONE',gameConfig:defaultEventGame()},
      {label:'Allies',format:'TWO_V_TWO',gameConfig:defaultEventGame()},
    ],challengeOpen:true,eligibleOpponents:[baron,captain,duke],schedule:null,aiDifficulty:null,
      map:null,guestAcceptanceDeadlineAt:null,eligibleGuests:[],challenges:[],isGuest:false},
    matches:[],
  };
}

async function mounted(repository:Partial<LeagueRepository>={}){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,
    HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const root=createRoot(document.getElementById('app')!);
  const openMatches:string[]=[];
  let updated=0;
  const paint=async(data:EventDetail)=>act(async()=>root.render(React.createElement(EventWarmupChallenges,{
    data,repository:repository as LeagueRepository,now:Date.parse('2026-03-19T00:00:00Z'),
    openMatch:id=>openMatches.push(id),onUpdated:()=>{updated++;},
  })));
  const click=async(element:Element|null|undefined)=>{
    assert.ok(element instanceof dom.window.HTMLElement);
    await act(async()=>element.click());
  };
  const button=(label:string)=>[...document.querySelectorAll('button')].find(row=>row.textContent?.trim()===label);
  return {paint,click,button,openMatches,updated:()=>updated,close:async()=>{
    await act(async()=>root.unmount());
    dom.window.close();
  }};
}

test('Mercenary offers use private correspondence and mutual consent opens the Battle',async()=>{
  const actions:Parameters<NonNullable<LeagueRepository['manageMercenaryWarmup']>>[]=[];
  const ctx=await mounted({manageMercenaryWarmup:async(...args)=>{actions.push(args);}});
  try{
    const data=event();
    Object.assign(data.warmup!,{pairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',viewerHasOrdinaryWarmup:true,
      mercenaryOpponents:[baron]});
    await ctx.paint(data);
    await ctx.click(document.querySelector(cardSelector('Baron')));
    await ctx.click(ctx.button('Offer Mercenary service'));
    assert.equal(actions[0][1].action,'OFFER');
    assert.equal(actions[0][1].assistedPlayerId,'b');
    const row={...invitation('Merc','PENDING'),mercenary:true,option:data.warmup!.formats![0],acceptedPlayerIds:['b']};
    data.warmup!.challenges=[row];
    await ctx.paint(data);
    await ctx.click(document.querySelector('.round-table-letters button'));
    await ctx.click(ctx.button('Consent to Mercenary Match'));
    assert.deepEqual(actions[1],['E1',{action:'CONSENT',challengeId:'Merc'}]);
    Object.assign(row,{status:'ACCEPTED',matchId:'M-MERC'});
    data.matches=[{matchId:'M-MERC',format:'ONE_V_ONE',status:'READY',participants:[archer,baron]}];
    await ctx.paint(data);
    assert.match(document.body.textContent!,/Mercenary Match with Baron · agreed/);
    await ctx.click(document.querySelector('.round-table-letters button'));
    await ctx.click(ctx.button('Open Battle'));
    assert.deepEqual(ctx.openMatches,['M-MERC']);
  }finally{await ctx.close();}
});

test('Round Table seats open players, propose a complete lineup and preserve the request ID across retries',async()=>{
  const submissions:Parameters<NonNullable<LeagueRepository['challengeEventWarmup']>>[]=[];
  const ctx=await mounted({challengeEventWarmup:async(...args)=>{
    submissions.push(args);
    if(submissions.length===1)throw Error('Connection interrupted. Try again.');
  }});
  try {
    await ctx.paint(event());
    const seat=document.querySelector<HTMLButtonElement>(cardSelector('Baron'))!;
    await ctx.click(seat);
    assert.ok(document.querySelector('dialog[open] [aria-labelledby], dialog[open] h4'));
    const format=document.querySelector<HTMLSelectElement>('select')!;
    await act(async()=>{
      format.value='1';
      format.dispatchEvent(new window.Event('change',{bubbles:true}));
    });
    const send=ctx.button('Seal and send challenge')!;
    assert.equal(send.disabled,true);
    const teammate=document.querySelector('fieldset:first-of-type input');
    await ctx.click(teammate);
    const opponent=[...document.querySelectorAll('fieldset')].find(row=>row.querySelector('legend')?.textContent==='Other opponents')?.querySelector('input');
    await ctx.click(opponent);
    await ctx.click(send);
    assert.match(document.querySelector('[role=alert]')!.textContent!,/Connection interrupted/);
    await ctx.click(send);
    assert.deepEqual(submissions[1],submissions[0]);
    assert.deepEqual(submissions[1][2],{opponentPlayerId:'b',formatIndex:1,teammatePlayerIds:['c'],otherOpponentPlayerIds:['d']});
    assert.equal(document.activeElement,seat);
    assert.equal(ctx.updated(),1);
  } finally {await ctx.close();}
});

test('readable refusal and withdrawal feedback stays within the viewer’s correspondence',async()=>{
  const replies:unknown[][]=[];
  const ctx=await mounted({respondEventWarmup:async(...args)=>{replies.push(args);}});
  try {
    const data=event();
    data.signup.rosterVisible=false;
    data.warmup!.eligibleOpponents=[baron];
    data.warmup!.challenges=[
      invitation('C1','PENDING'),invitation('C2','DECLINED'),invitation('C3','WITHDRAWN'),
      invitation('C4','DECLINED','c','d'),
    ];
    await ctx.paint(data);
    assert.equal(document.querySelector(cardSelector('Captain')),null);
    await ctx.click(document.querySelector('.archive-trigger'));
    assert.match(document.body.textContent!,/Challenge declined/);
    assert.match(document.body.textContent!,/Challenge withdrawn/);
    assert.doesNotMatch(document.body.textContent!,/Third-party/);
    await ctx.click(document.querySelector('[aria-label="Close Round Table card"]'));
    assert.ok(document.querySelector('.round-table-letters .unread'));
    await ctx.click(document.querySelector('.round-table-letters button'));
    assert.equal(document.querySelector('.round-table-letters .unread'),null);
    assert.deepEqual(replies,[],'opening a scroll never responds on the viewer’s behalf');
    await ctx.click(ctx.button('Decline privately'));
    assert.deepEqual(replies,[['E1','C1','DECLINE']]);
    assert.equal(document.querySelector('dialog[open]'),null);
  } finally {await ctx.close();}
});

test('ordinary reservation hides challenge actions and offers confirmed cancellation; Special announces its scenario',async()=>{
  const cancellations:unknown[][]=[],submissions:unknown[]=[];
  const ctx=await mounted({challengeEventWarmup:async(_event,_request,selection)=>{submissions.push(selection);},cancelEventWarmup:async(...args)=>{cancellations.push(args);}});
  try {
    const data=event();
    Object.assign(data.warmup!,{pairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',viewerHasOrdinaryWarmup:false});
    data.warmup!.challenges=[{...invitation('C1','ACCEPTED'),matchId:'M1'}];
    data.matches=[{matchId:'M1',format:'ONE_V_ONE',status:'READY',participants:[archer,baron]}];
    await ctx.paint(data);
    await ctx.click(document.querySelector(cardSelector('Baron')));
    const cardText=()=>document.querySelector('dialog[open]')!.textContent!;
    assert.doesNotMatch(cardText(),/Gold/,'an Event without a Gold policy promises none');
    data.event.finalEventEconomy=true;
    await ctx.paint(data);
    assert.match(cardText(),/Defeating a stronger opponent can earn a larger Gold bounty/);
    Object.assign(data.warmup!,{pairingPolicy:null});
    await ctx.paint(data);
    assert.doesNotMatch(cardText(),/Gold/,'a pairing without agreed Gold terms promises none');
    Object.assign(data.warmup!,{pairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1'});
    await ctx.paint(data);
    await act(async()=>document.querySelector('dialog[open]')!.dispatchEvent(new window.Event('cancel',{cancelable:true})));
    assert.equal(document.activeElement,document.querySelector(cardSelector('Baron')));
    Object.assign(data.warmup!,{viewerHasOrdinaryWarmup:true});
    await ctx.paint(data);
    assert.doesNotMatch(document.querySelector('.round-table-heading')!.textContent!,/Challenge a player/,'the invitation ends with the last possible challenge');
    assert.ok(document.querySelector('.table-orbit'),'the table stays');
    await ctx.click(document.querySelector(cardSelector('Baron')));
    assert.equal(ctx.button('Seal and send challenge'),undefined);
    await ctx.click(document.querySelector('[aria-label="Close Round Table card"]'));
    await ctx.click(document.querySelector('.round-table-letters button'));
    await ctx.click(ctx.button('Request cancellation'));
    assert.equal(cancellations.length,0);
    await ctx.click(ctx.button('Confirm this Battle has not been played'));
    assert.deepEqual(cancellations,[['E1','C1']]);
    Object.assign(data.warmup!,{mode:'SPECIAL',
      formats:[{label:'Frontier scenario',format:'ONE_V_ONE',gameConfig:defaultEventGame()}]});
    await ctx.paint(data);
    await ctx.click(document.querySelector(cardSelector('Baron')));
    assert.match(document.body.textContent!,/Emperor reviews the result/);
    assert.match(document.querySelector('dialog[open] summary')!.textContent!,/Frontier scenario/);
    assert.equal(document.querySelector('dialog[open] select'),null);
    await ctx.click(ctx.button('Seal and send challenge'));
    assert.deepEqual(submissions,[{opponentPlayerId:'b',formatIndex:0}]);
  } finally {await ctx.close();}
});

test('FFA correspondence preserves each invited party and does not require teammates',async()=>{
  const submissions:unknown[]=[];
  const ctx=await mounted({challengeEventWarmup:async(_event,_request,selection)=>{submissions.push(selection);}});
  try {
    const data=event();
    data.warmup!.formats=[{label:'Free-for-all',format:'FFA',gameConfig:defaultEventGame()}];
    await ctx.paint(data);
    await ctx.click(document.querySelector(cardSelector('Baron')));
    const dialog=document.querySelector('dialog[open]')!;
    const groups=[...dialog.querySelectorAll('fieldset')];
    assert.deepEqual(groups.map(row=>row.querySelector('legend')?.textContent),['Other opponents']);
    const captain=[...groups[0].querySelectorAll('label')].find(row=>row.textContent==='Captain');
    await ctx.click(captain?.querySelector('input'));
    await ctx.click(ctx.button('Seal and send challenge'));
    assert.deepEqual(submissions,[{opponentPlayerId:'b',formatIndex:0,otherOpponentPlayerIds:['c']}]);
    data.warmup!.challenges=[{...invitation('C1','PENDING'),participantIds:['b','a','c'],acceptedPlayerIds:['b']}];
    await ctx.paint(data);
    await ctx.click(document.querySelector('.round-table-letters button'));
    assert.deepEqual([...document.querySelectorAll('.round-table-responders li')].map(row=>row.textContent),['Baron','You','Captain']);
  } finally {await ctx.close();}
});

test('dismissing a pending card cannot let its completion close another card',async()=>{
  let complete=()=>{};
  const ctx=await mounted({challengeEventWarmup:()=>new Promise<void>(resolve=>{complete=resolve;})});
  try {
    const data=event();
    await ctx.paint(data);
    await ctx.click(document.querySelector(cardSelector('Baron')));
    await ctx.click(ctx.button('Seal and send challenge'));
    await ctx.click(document.querySelector('[aria-label="Close Round Table card"]'));
    const captain=document.querySelector<HTMLButtonElement>(cardSelector('Captain'))!;
    assert.equal(captain.disabled,true);
    assert.equal(document.activeElement,document.querySelector('.round-table h3'));
    await act(async()=>complete());
    assert.equal(captain.disabled,false);
    await ctx.click(captain);
    assert.match(document.querySelector('dialog[open] h4')!.textContent!,/Captain/);
  } finally {await ctx.close();}
});

test('accepted scroll shows frozen Arabia terms after Arena is announced and stale pending terms cannot be accepted',async()=>{
  const replies:unknown[][]=[];
  const ctx=await mounted({respondEventWarmup:async(...args)=>{replies.push(args);}});
  const arena=defaultEventGame(),arabia=defaultEventGame();
  arena.maps.pool=['Arena'];
  arabia.maps.pool=['Arabia'];
  const frozen={label:'Arabia duel',format:'ONE_V_ONE' as const,gameConfig:arabia};
  const announced={label:'Arena duel',format:'ONE_V_ONE' as const,gameConfig:arena};
  try {
    const data=event();
    data.warmup!.formats=[announced];
    const accepted={...invitation('accepted','ACCEPTED'),formatIndex:0,matchId:'M1',option:frozen};
    const pending={...invitation('pending','PENDING'),option:announced};
    data.warmup!.challenges=[accepted,pending];
    data.matches=[{matchId:'M1',format:'ONE_V_ONE',status:'READY',participants:[archer,baron]}];
    await ctx.paint(data);
    await ctx.click(document.querySelector('.round-table-letters button[title="Agreed with Baron"]'));
    let card=document.querySelector('dialog[open]')!;
    assert.match(card.textContent!,/Arabia duel/);
    assert.doesNotMatch(card.textContent!,/Arena/);
    assert.equal(card.querySelector('dd')?.textContent?.split(' · ')[0],'Arabia');
    await ctx.click(card.querySelector('[aria-label="Close Round Table card"]'));
    await ctx.click(document.querySelector('.round-table-letters button[title^="Baron challenged you · reply by"]'));
    assert.equal(ctx.button('Accept challenge')?.disabled,false);

    data.warmup!.challenges=[{...accepted,option:null},{...pending,status:'EXPIRED'}];
    await ctx.paint(data);
    card=document.querySelector('dialog[open]')!;
    assert.match(card.textContent!,/Challenge expired/);
    assert.equal(ctx.button('Accept challenge'),undefined);
    assert.deepEqual(replies,[]);
    await ctx.click(card.querySelector('[aria-label="Close Round Table card"]'));
    await ctx.click(document.querySelector('.round-table-letters button'));
    card=document.querySelector('dialog[open]')!;
    assert.match(card.textContent!,/Open Battle to see the agreed settings/);
    assert.doesNotMatch(card.textContent!,/Arabia|Arena/);
    await ctx.click(ctx.button('Open Battle'));
    assert.deepEqual(ctx.openMatches,['M1']);
  } finally {await ctx.close();}
});

test('each seat says how the viewer and that player stand, and opens the matching letter',async()=>{
  const ctx=await mounted({challengeEventWarmup:async()=>{},respondEventWarmup:async()=>{}});
  try{
    const data=event();
    data.warmup!.challenges=[invitation('in','PENDING'),{...invitation('out','PENDING','a','c'),challengerName:'Archer',guestName:'Captain'}];
    await ctx.paint(data);
    const word=(name:string)=>[...document.querySelectorAll('.round-table-seat')].find(seat=>seat.querySelector('strong')!.textContent===name)!.querySelector('small')!.textContent;
    assert.deepEqual([word('Baron'),word('Captain'),word('Duke'),word('You')],['Answer','Waiting','Challenge','Open']);
    assert.ok(document.querySelector('.round-table-letters button[title^="Waiting for Captain · reply by"]'));
    await ctx.click(document.querySelector(cardSelector('Baron')));
    assert.ok(ctx.button('Accept challenge'),'the seat opens the letter that waits for an answer');
    // The open card covers the table; a click on another letter opens that one at once.
    const letter=document.querySelector<HTMLButtonElement>('.round-table-letters button[title^="Waiting for Captain"]')!;
    document.elementFromPoint=()=>letter;
    await ctx.click(document.querySelector('dialog[open]'));
    assert.equal(document.querySelectorAll('dialog[open]').length,1);
    assert.match(document.querySelector('dialog[open] h4')!.textContent!,/Waiting for Captain/);
  }finally{await ctx.close();}
});

test('Round Table links live pairings and ignores cancelled and proposed Battles',async()=>{
  const ctx=await mounted({});
  try{
    const data=event();
    const match={matchId:'live',status:'READY',scoringAct:'WARMUP',format:'ONE_V_ONE',participants:[archer,baron]};
    data.matches=[match,{...match,matchId:'other',participants:[captain,duke],status:'CANCELLED'},
      {...match,matchId:'draft',participants:[captain,duke],status:'PROPOSED'}];
    await ctx.paint(data);
    assert.equal(document.querySelectorAll('.table-bonds .bond').length,1);
    assert.equal(document.querySelectorAll('[data-state="Locked in"]').length,2);
    assert.equal(document.querySelectorAll('[data-state="Open"]').length,2);
    await act(async()=>document.querySelector('.bond-reach')!.dispatchEvent(new window.MouseEvent('click',{bubbles:true})));assert.deepEqual(ctx.openMatches,['live'],'the line leads to its Battle');
    await ctx.paint({...data,matches:[{...match,recordings:[{gameId:'g',gameNumber:1,state:'AWAITING_REVIEW',reason:null}]}]});
    assert.equal(document.querySelectorAll('.table-bonds [data-review] .bond-mark').length,1);assert.equal(document.querySelectorAll('[data-state="In review"]').length,2);
    // A request nobody has agreed to is private: no line tells of it, to its two sides neither.
    await ctx.paint({...data,matches:[],warmup:{...data.warmup!,challenges:[invitation('in','PENDING')]}});
    assert.equal(document.querySelectorAll('.table-bonds g').length,0);
    await ctx.paint({...data,matches:[{...match,status:'COMPLETED'}]});
    assert.equal(document.querySelectorAll('.bond-mark').length,0,'no check without an official winner');
    await ctx.paint({...data,matches:[{...match,status:'COMPLETED',officialWinningPlayerIds:[baron.playerId]}]});
    assert.equal(document.querySelectorAll('.table-bonds [data-done=true] circle').length,1);
    assert.equal(document.querySelectorAll('[data-state="Done"]').length,2);
  }finally{await ctx.close();}
});
