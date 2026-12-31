import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {EventEditor} from '../src/ui/EventEditor';
import {EventsView} from '../src/ui/Views';
import {MainPairingControls} from '../src/ui/EmperorControls';
import {scheduleImpact} from '../src/domain/eventAdministration';
import {EventAdministration} from '../src/ui/EventAdministration';
import {EmperorCampaignControls} from '../src/ui/EmperorCampaignControls';
import {EventWarmupChallenges} from '../src/ui/EventWarmupChallenges';
import {defaultEventGame,defaultEventPlanning,type EventEditorValues,type EventManagementPreview} from '../src/domain/eventAdministration';
import {emptySnapshot,type EventDetail} from '../src/domain/league';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';

const legacy=():EventManagementPreview=>{
 const values:EventEditorValues={title:'Legacy campaign',description:'Original briefing',startsAt:'2099-06-10T18:00:23.456Z',timezone:null as unknown as string,includeWarmup:true,competitionStyle:'BIG_TEAM',gameConfig:defaultEventGame(),warmupGameConfig:null,planningConfig:defaultEventPlanning(),minParticipants:null,maxParticipants:null,waitingListEnabled:true,signupRosterVisibility:'VISIBLE',signupOpensAt:null,signupDeadlineAt:'2099-06-10T17:30:12.345Z',warmupOpensAt:'2099-06-03T18:00:23.456Z',warmupClosesAt:null,guestAcceptanceDeadlineAt:null,checkInOpensAt:'2099-06-10T17:30:23.456Z',checkInClosesAt:'2099-06-10T18:00:23.456Z'};
 return {eventId:'e',previewToken:'read',current:values,proposed:values,timingReferenceAt:'2026-11-28T12:00:00Z',timingOverrides:null,changedFields:[],affectedBattles:[],preservedBattles:[]};
};
async function mounted(node:React.ReactNode,inspect:()=>Promise<void>){
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('app')!);
 try{await act(async()=>root.render(node));await inspect();}finally{await act(async()=>root.unmount());dom.window.close();}
}
function field(name:string,scope:ParentNode=document){
 const label=[...scope.querySelectorAll('label')].find(label=>label.firstChild?.textContent===name);
 const input=label?.querySelector<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea');assert.ok(input,`field ${name}`);return input;
}
async function change(input:HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement,value:string){
 const prototype=input.tagName==='SELECT'?window.HTMLSelectElement.prototype:input.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
 await act(async()=>{Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(input,value);input.dispatchEvent(new window.Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));});
}
async function click(name:string,scope:ParentNode=document){
 const button=[...scope.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===name);assert.ok(button,`button ${name}`);assert.equal(button.disabled,false,`${name} enabled`);await act(async()=>button.click());
}
async function submit(){await act(async()=>document.querySelector('form')!.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));}

test('description-only legacy edit preserves null config, timezone, limits and exact historical instants',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.ok(document.querySelector('.event-editor'));
  assert.equal(field('Minimum participants').value,'');assert.equal(field('Participant limit').value,'');
  assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),false);
  await change(field('Campaign briefing'),'Updated briefing');await submit();
  assert.equal(reviews.length,1);assert.equal(reviews[0].description,'Updated briefing');
  for(const key of ['warmupGameConfig','timezone','minParticipants','maxParticipants','startsAt','signupDeadlineAt','warmupOpensAt','warmupClosesAt','checkInOpensAt','checkInClosesAt'] as const)assert.deepEqual(reviews[0][key],initial.current[key],key);
 });
});

test('an older picture link stays chosen in the form and is not sent again',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];initial.current.artworkUrl='https://example.test/old.png';
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.equal(document.querySelector<HTMLSelectElement>('[aria-label="Tile picture"]')!.selectedOptions[0].textContent,'Your uploaded picture');
  await change(field('Campaign briefing'),'Updated briefing');await submit();
  assert.deepEqual([reviews.length,'artworkUrl' in reviews[0],'bannerUrl' in reviews[0]],[1,false,false]);
 });
});

test('a motto is counted while it is written, and an unchanged one is not sent again',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];initial.current.motto='Hold the ford.';
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.equal(field('Motto').value,'Hold the ford.');assert.match(document.body.textContent!,/14 of 120 characters/);
  await submit();assert.equal('motto' in reviews[0],false);
  await change(field('Motto'),'  Burn the bridge. ');await submit();assert.equal(reviews[1].motto,'Burn the bridge.');
  await change(field('Motto'),'');await submit();assert.equal(reviews[2].motto,null);
 });
});

test('pre-release planning and opaque announced settings remain exact on a descriptive edit',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];
 initial.current.planningConfig={pairingMode:'RANDOM',prioritizeLargestTeams:true,preferredTeamSize:4,allowAsymmetricTeams:true} as EventEditorValues['planningConfig'];
 initial.current.gameConfig.additionalSettings={originalLobbyOption:'LEGACY'};initial.current.gameConfig.diplomacyEnabled=true;
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Campaign briefing'),'Only this briefing changes');await submit();assert.equal(reviews.length,1);
  assert.deepEqual(Object.keys(reviews[0]).filter(key=>JSON.stringify((reviews[0] as unknown as Record<string,unknown>)[key])!==JSON.stringify((initial.current as unknown as Record<string,unknown>)[key])),['description']);
  await change(field('Draw method'),'ELO_BALANCED');await submit();assert.equal(reviews.length,2);assert.equal(reviews[1].planningConfig.pairingMode,'ELO_BALANCED');assert.equal(reviews[1].planningConfig.philosophy,'BALANCED','explicit planning change uses the validated complete configuration');
 });
});

test('legacy warmup configuration requires explicit intent and no-warmup clears hidden settings and dates',async()=>{
 const initial=legacy();initial.current.signupDeadlineAt='2099-06-02T18:00:00Z';const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await click('Configure future warmups');assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),true);
  await change(field('Include warmup?'),'NO');await submit();
  assert.equal(reviews.length,1);assert.equal(reviews[0].includeWarmup,false);
  for(const key of ['warmupGameConfig','warmupOpensAt','warmupClosesAt','guestAcceptanceDeadlineAt'] as const)assert.equal(reviews[0][key],null,key);
  assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent?.includes('Warmup timetable')),false);
 });
});

test('existing civilization and victory variants are labeled honestly and retained on ordinary edits',async()=>{
 const initial=legacy();initial.current.gameConfig.civilizations.mode='RANDOM';initial.current.gameConfig.victory={conquest:true,wonder:true,relic:false,customRuleCode:null};
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.equal(field('Civilizations').value,'RANDOM');assert.equal((field('Civilizations') as HTMLSelectElement).selectedOptions[0].textContent,'Original: random');
  assert.equal(field('Victory condition').value,'ORIGINAL');assert.match((field('Victory condition') as HTMLSelectElement).selectedOptions[0].textContent??'',/Conquest, Wonder/);
  await change(field('Campaign briefing'),'Updated only');await submit();assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig,initial.current.gameConfig);
 });
});

test('creation keeps independent act settings, explicit overrides and reset-to-automatic values',async()=>{
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Event title'),'New campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');
  const columns=document.querySelectorAll('.admin-act-column');
  assert.equal(document.querySelector('.admin-confirmation'),null,'only the review step shows the announcement');
  await change(field('Include warmup?'),'YES');
  await change(field('Location',columns[0]),'Arena');await change(field('Location',columns[1]),'Islands');
  await change(field('Warmups open'),'2099-06-01T20:00');await change(field('Main Event date and time'),'2099-07-10T20:00');
  assert.equal(field('Warmups open').value,'2099-06-01T20:00','kickoff change retains explicit input');
  await submit();assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps.pool,['Arena']);assert.deepEqual(reviews[0].warmupGameConfig!.maps.pool,['Islands']);assert.equal(reviews[0].warmupOpensAt,'2099-06-01T18:00:00.000Z');assert.equal(reviews[0].warmupClosesAt,null);assert.equal(reviews[0].warmupPolicy?.pairingPolicy,'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1');
  await click('Reset to automatic',field('Warmups open').parentElement!);await submit();assert.equal(reviews[1].warmupOpensAt,null);
  await change(field('Main Event format'),'FFA');assert.equal(document.querySelector('fieldset')?.textContent?.includes('Team planning')??false,false);
  await change(field('Include warmup?'),'NO');assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),false);
 });
});

test('invalid custom timetables and incompatible settings stay local without invoking review',async()=>{
 let reviews=0;
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async()=>{reviews++;}}),async()=>{
  await change(field('Event title'),'Invalid campaign');await change(field('Main Event date and time'),'2027-03-28T02:30');
  assert.match(document.querySelector('[role="alert"]')?.textContent??'',/does not exist/);
  await submit();assert.equal(reviews,0);
  await change(field('Main Event date and time'),'2099-06-10T20:00');await change(field('Main check-in closes'),'2099-06-11T20:00');await submit();assert.equal(reviews,0);assert.match(document.body.textContent??'',/Main check-in must/);
  await click('Reset to automatic',field('Main check-in closes').parentElement!);
  const main=document.querySelector('.admin-act-column')!;await change(field('Starting age',main),'IMPERIAL_AGE');await change(field('Ending age',main),'DARK_AGE');await submit();assert.equal(reviews,0);assert.match(document.body.textContent??'',/Ending Age cannot precede/);
 });
});

async function newEvent(change_:(repository:PreviewLeagueRepository)=>void,run:(ui:{created:Record<string,unknown>[];published:string[];opened:string[]})=>Promise<void>,events:unknown[]=[]){
 const repository=new PreviewLeagueRepository(),created:Record<string,unknown>[]=[],opened:string[]=[],published:string[]=[];
 repository.createEvent=async values=>{created.push(values);return {eventId:'new'};};
 repository.publishEvent=async id=>{published.push(id);};
 change_(repository);
 const props={snapshot:{...emptySnapshot(),events,season:{seasonId:'s',name:'Season I',status:'ACTIVE'},viewer:{playerId:'admin',steamName:'Emperor',role:'ADMIN' as const}} as never,repository,busy:false,preview:false,openEvent:(id:string)=>{opened.push(id);},openMatch:()=>{},openPlayer:()=>{},act:async(action:()=>Promise<void>)=>{try{await action();return true;}catch{return false;}},enter:()=>{},navigate:()=>{}};
 Object.assign(repository,{props});
 await mounted(React.createElement(EmperorCampaignControls,props),()=>run({created,published,opened}));
}
const fill=async()=>{await change(field('Event title'),'Reviewed campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');};
const saved=()=>document.querySelector('.event-saved')?.textContent??'';

test('the review shows everything that will be saved, and back keeps the entries',async()=>{
 await newEvent(()=>{},async({created,published,opened})=>{
  await fill();await change(field('Participant limit'),'2');await change(field('Include warmup?'),'YES');await change(field('Warmup play ends'),'2099-06-11T00:00');await submit();
  const review=()=>document.querySelector('[aria-label="Event review"]')!.textContent!;
  for(const text of [/Exactly 2 players/,/Waiting list.?On/,/Visible to players/,/0 for completing, 0 for a victory/,/Open until 4 hours after kickoff/,/set by hand/,/A question mark/,/Season I/])assert.match(review(),text);
  assert.equal(document.querySelectorAll('.event-summary i').length,1,'only the one time was set by hand');
  assert.equal(created.length,0);await click('Back to edit');assert.equal(field('Event title').value,'Reviewed campaign');assert.equal(field('Participant limit').value,'2');
  await change(field('Include warmup?'),'NO');await submit();assert.match(review(),/No Warmup/);await click('Save draft');
  assert.equal(created.length,1);assert.equal(created[0].includeWarmup,false);assert.equal(Object.hasOwn(created[0],'warmupPolicy'),false);
  assert.match(saved(),/Draft saved\. Players can register once you publish\./);assert.deepEqual([published,opened],[[],[]]);
  await click('Duplicate');assert.equal(field('Event title').value,'');assert.equal(field('Main Event date and time').value,'');assert.equal(field('Participant limit').value,'2');assert.equal(field('Include warmup?').value,'NO');
  await fill();await submit();await click('Save draft');await click('New Event');assert.equal(field('Event title').value,'');assert.equal(field('Participant limit').value,'8','a new Event starts empty');
  assert.notEqual(created[0].requestId,created[1].requestId);
 });
});
test('save and publish publishes the saved draft itself, and a failed publication keeps it',async()=>{
 await newEvent(()=>{},async({created,published})=>{await fill();await submit();await click('Save and publish');assert.equal(created.length,1);assert.deepEqual(published,['new']);assert.match(saved(),/Published\./);});
 await newEvent(repository=>{repository.publishEvent=async()=>{throw Error('League state missing.');};repository.event=async()=>({event:{status:'DRAFT'}}) as never;},async({created})=>{
  await fill();await submit();await click('Save and publish');assert.equal(created.length,1);assert.match(saved(),/Draft saved\..*Not published\. League state missing\./);
 });
 // The answer is lost, but the Event is published: nothing is sent twice.
 await newEvent(repository=>{repository.publishEvent=async()=>{throw Error('timeout');};repository.event=async()=>({event:{status:'PUBLISHED'}}) as never;},async()=>{
  await fill();await submit();await click('Save and publish');assert.match(saved(),/Published\./);
 });
});
test('a second click or a retry never makes a second Event',async()=>{
 let answer!:()=>void,tries=0;
 await newEvent(repository=>{const create=repository.createEvent!;repository.createEvent=async values=>{await new Promise<void>(done=>{answer=done;});return create(values);};},async({created})=>{
  await fill();await submit();const button=[...document.querySelectorAll('button')].find(b=>b.textContent==='Save draft')!;
  await act(async()=>{button.click();button.click();});assert.match(document.body.textContent!,/Saving the draft…/);assert.ok(button.disabled);
  await act(async()=>answer());assert.equal(created.length,1);assert.match(saved(),/Draft saved/);
 });
 const ids:unknown[]=[];
 await newEvent(repository=>{repository.createEvent=async values=>{ids.push(values.requestId);throw tries++?Object.assign(Error('submitted'),{code:'functions/already-exists'}):Error('timeout');};},async()=>{
  await fill();await submit();await click('Save draft');assert.match(document.body.textContent!,/Not saved\. timeout/);
  await click('Save draft');assert.equal(ids[0],ids[1]);assert.match(document.body.textContent!,/already saved by the first attempt/);
 });
});
test('a draft is published from the list after one confirmation, only by the Emperor',async()=>{
 const draft={eventId:'d',title:'Duel II',status:'DRAFT',startsAt:null,competitionStyle:'ONE_V_ONE'},published:string[]=[],repository=new PreviewLeagueRepository();
 repository.manageEvent=async()=>legacy();repository.publishEvent=async id=>{published.push(id);};
 const props=(role:string)=>({snapshot:{...emptySnapshot(),events:[draft],viewer:{playerId:'a',steamName:'A',role}},repository,busy:false,preview:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},enter:()=>{},navigate:()=>{},act:async(action:()=>Promise<void>)=>{await action();return true;}}) as never;
 await mounted(React.createElement(EventsView,props('PLAYER')),async()=>{assert.equal(document.querySelector('.panorama-deeds'),null);});
 await mounted(React.createElement(EventsView,props('ADMIN')),async()=>{
  await click('Publish');assert.match(document.querySelector('.battle-overlay')!.textContent!,/Publish Duel II\?.*Registration/);
  await click('Not yet');assert.deepEqual(published,[]);assert.equal(document.querySelector('.battle-overlay'),null);
  await click('Publish');await click('Publish Event');assert.deepEqual(published,['d']);assert.equal(document.querySelector('.battle-overlay'),null);
 });
});

test('admin edit review/back does not save and explicit no-warmup preview has no legacy warmup summary',async()=>{
 const initial=legacy();initial.current.includeWarmup=false;initial.current.warmupOpensAt=null;initial.current.warmupClosesAt=null;initial.current.guestAcceptanceDeadlineAt=null;
 const repository=new PreviewLeagueRepository(),calls:Array<{changes:unknown;confirm:unknown}>=[];
 repository.manageEvent=async(_id,changes,options)=>{calls.push({changes,confirm:options});return {...initial,previewToken:'review',proposed:{...initial.current,...changes},changedFields:Object.keys(changes).filter(key=>JSON.stringify((changes as Record<string,unknown>)[key])!==JSON.stringify((initial.current as unknown as Record<string,unknown>)[key]))};};
 const data={event:{eventId:'e',status:'PUBLISHED',warmupEnabled:false},viewer:{playerId:'admin',role:'ADMIN'},warmup:{configured:false}} as EventDetail;
 await mounted(React.createElement(EventAdministration,{data,repository,busy:false,onUpdated:()=>{}}),async()=>{
  assert.doesNotMatch(document.body.textContent??'',/Adjust warmup pairings/);
  await click('Read Event setup');await change(field('Campaign briefing'),'Changed details');await submit();
  const review=document.querySelector('[aria-label="Review Event changes"]');assert.ok(review);assert.match(review.textContent??'',/Campaign briefingBefore Original briefingAfter Changed details/);assert.doesNotMatch(review.textContent??'',/original announced Battle orders/);assert.equal(calls.length,2);
  assert.equal(review.querySelector('dl')!.firstElementChild?.tagName,'DT');assert.equal(review.querySelector('dl')!.children.length,2,'before and after share a single definition value');
  await click('Back to details');assert.equal(field('Campaign briefing').value,'Changed details');assert.equal(calls.some(call=>call.confirm),false);
 });
});

test('native form submission preserves legacy unrestricted empty Locations and blocks empty selected-map modes',async()=>{
 const initial=legacy();initial.current.gameConfig.maps={selectionMode:'UNRESTRICTED',pool:[]};
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  const form=document.querySelector('form')!,main=document.querySelector('.admin-act-column')!;
  assert.equal((field('Location',main) as HTMLInputElement).required,false);assert.equal(form.checkValidity(),true);
  await change(field('Campaign briefing'),'Native-valid legacy edit');await click('Review Event changes');
  assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps,{selectionMode:'UNRESTRICTED',pool:[]});
  await change(field('Map selection',main),'ADMIN');assert.equal((field('Location',main) as HTMLInputElement).required,true);
  assert.equal(form.checkValidity(),false);await click('Review Event changes');assert.equal(reviews.length,1,'native validation prevents empty announced Location');
  await change(field('Location',main),'Arena');assert.equal(form.checkValidity(),true);await click('Review Event changes');assert.equal(reviews.length,2);
 });
});
test('deliberately clearing an unrestricted Location persists an empty pool through the real review button',async()=>{
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Event title'),'Unrestricted campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');await change(field('Include warmup?'),'NO');
  const main=document.querySelector('.admin-act-column')!;await change(field('Map selection',main),'UNRESTRICTED');await change(field('Location',main),'');
  assert.equal(document.querySelector('form')!.checkValidity(),true);await click('Review Event draft');
  assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps,{selectionMode:'UNRESTRICTED',pool:[]});
 });
});

test('new Event review carries allowed formats and custom scenario victory unchanged',async()=>{
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Event title'),'Challenge season');await change(field('Main Event date and time'),'2099-06-10T20:00');
  await change(field('Include warmup?'),'YES');await change(field('Warmup mode'),'SEMI_OPEN');
  await change(field('Format name'),'Doubles');await change(field('Battle format'),'TWO_V_TWO');
  await click('Add a permitted format');const formatChoices=document.querySelectorAll('.admin-act-column:nth-child(2) fieldset');
  await change(field('Format name',formatChoices[1]),'Duel');
  await submit();
  assert.deepEqual(reviews[0].warmupPolicy?.formats?.map(row=>[row.label,row.format]),[['Doubles','TWO_V_TWO'],['Duel','ONE_V_ONE']]);
  await change(field('Warmup mode'),'SPECIAL');await change(field('Battle format'),'FFA');
  await change(field('Scenario or custom map'),'Onager Royale');await change(field('How to win'),'Last player remaining');
  await submit();
  assert.equal(reviews[1].warmupPolicy?.format,'FFA');
  assert.deepEqual(reviews[1].warmupPolicy?.gameConfig.maps.pool,['Onager Royale']);
  assert.equal(reviews[1].warmupPolicy?.gameConfig.victory.customRuleCode,'Last player remaining');
  assert.equal(reviews[1].guestAcceptanceDeadlineAt,null);
 });
});

test('confirmed player can send a repeated 2v2 Warmup challenge after Main results',async()=>{
 const me={playerId:'me',steamName:'Me'},other={playerId:'other',steamName:'Rival'};
 const teammate={playerId:'fi',steamName:'Ally'},opponent={playerId:'foe',steamName:'Foe'};
 const now=Date.parse('2099-06-10T20:01:00Z'),requests:string[]=[],selections:unknown[]=[];
 const data={
  event:{eventId:'event',title:'Event',startsAt:'2099-06-10T17:00:00Z',status:'ACTIVE',warmupOpensAt:'2099-06-03T17:00:00Z',warmupClosesAt:'2099-06-10T22:00:00Z'},
  viewer:{playerId:'me',role:'PLAYER',rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'CHECKED_IN'},
  signup:{confirmedCount:4,waitingListCount:0,rosterVisible:true,confirmed:[me,other,teammate,opponent]},
  warmup:{mode:'SEMI_OPEN',configured:true,schedule:null,aiDifficulty:null,map:'Arabia',guestAcceptanceDeadlineAt:null,eligibleGuests:[],replacementGuests:[],isGuest:false,
    challengeOpen:true,eligibleOpponents:[other,teammate,opponent],formats:[{label:'Doubles',format:'TWO_V_TWO',gameConfig:defaultEventGame()}],challenges:[]},
  matches:[{matchId:'m',format:'TWO_V_TWO',status:'COMPLETED',scoringAct:'MAIN',participants:[me,other,teammate,opponent]}],
 } satisfies EventDetail;
 const repository=new PreviewLeagueRepository() as PreviewLeagueRepository&{
   challengeEventWarmup:NonNullable<import('../src/domain/league').LeagueRepository['challengeEventWarmup']>;
 };
 repository.challengeEventWarmup=async(_event,request,selection)=>{requests.push(request);selections.push(selection);};
 const choose=async()=>{
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const seat=document.querySelector<HTMLButtonElement>('[aria-label="Challenge Rival"]');
  assert.ok(seat);
  await act(async()=>seat.click());
  for(const name of ['Ally','Foe']){
    const filter=name==='Ally'?'Team up with':'Other opponents';
    const group=[...document.querySelectorAll('fieldset')].find(row=>row.querySelector('legend')?.textContent===filter)!;
    const label=[...group.querySelectorAll('label')].find(row=>row.textContent===name)!;
    await act(async()=>label.querySelector('input')!.click());
  }
  await click('Seal and send challenge');
 };
 await mounted(React.createElement(EventWarmupChallenges,{data,repository,now,onUpdated:()=>{},openMatch:()=>{}}),async()=>{
   await choose();await choose();
   assert.equal(new Set(requests).size,2,'a fresh intentional challenge gets a distinct id');
   assert.deepEqual(selections,[0,1].map(()=>({opponentPlayerId:'other',formatIndex:0,teammatePlayerIds:['fi'],otherOpponentPlayerIds:['foe']})));
 });
});

test('a map name with spaces can be typed key by key and is saved trimmed',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  const location=field('Location') as HTMLInputElement;
  await change(location,'');
  for(const key of 'Black Forest, Land Nomad ')await change(location,location.value+key);
  assert.equal(location.value,'Black Forest, Land Nomad ');
  await submit();
  assert.deepEqual(reviews[0].gameConfig.maps.pool,['Black Forest','Land Nomad']);
  await act(async()=>location.dispatchEvent(new window.FocusEvent('focusout',{bubbles:true})));
  assert.equal(location.value,'Black Forest, Land Nomad');
 });
});

test('attendance reasons belong to one person and operation, survive refusal and never enable force draw',async()=>{
 const confirmed=['A','B','C','D'].map((steamName,i)=>({steamName,playerId:steamName,attendanceStatus:i<2?'CHECKED_IN':'NOT_CHECKED'}));
 const data={event:{eventId:'e',status:'ACTIVE'},formationRecovery:{reviewer:true},viewer:{role:'ADMIN'},signup:{confirmedCount:4,confirmed}} as EventDetail;
 const calls:unknown[]=[],receipts:unknown[]=[];
 let ok=false;
 const repository={markEventAttendance:async(...args:unknown[])=>{calls.push(args);},formEventMatches:async(...args:unknown[])=>{calls.push(args);}};
 const select=async(label:string)=>act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="'+label+'"]')!.click());
 const note=()=>document.querySelector<HTMLTextAreaElement>('.attendance-action textarea')!;
 await mounted(React.createElement(MainPairingControls,{data,busy:false,onUpdated:m=>receipts.push(m),act:async action=>{if(ok)await action();return ok;},repository:repository as never}),async()=>{
  await select('Added late: C');await change(note(),'Late arrival evidence');
  assert.equal(field('Force draw reason').value,'');
  assert.ok([...document.querySelectorAll('button')].find(b=>b.textContent==='Draw only those who are there')!.disabled);
  await click('Confirm late arrival');assert.equal(note().value,'Late arrival evidence');assert.deepEqual(receipts,[]);
  await select('No-show: C');assert.equal(note().value,'');await change(note(),'Absent after check-in');
  await select('No-show: D');assert.equal(note().value,'');await change(note(),'D cannot attend');ok=true;
  await click('Confirm no-show');assert.equal(note(),null);assert.deepEqual(receipts,['D recorded as a no-show.']);
  await change(field('Force draw reason'),'Two players ready');await click('Draw only those who are there');
  assert.deepEqual(calls,[['e','D','NO_SHOW','D cannot attend'],['e',{pairingMode:'RANDOM',force:true,reason:'Two players ready'}]]);
  assert.equal(field('Force draw reason').value,'');
 });
});

test('roster consent and reason reset on target and response changes and never borrow the Event edit',async()=>{
 const initial=legacy(),repository=new PreviewLeagueRepository(),writes:unknown[]=[];
 const data={event:{eventId:'e',status:'ACTIVE'},viewer:{role:'ADMIN'},warmup:{replacementGuests:['A','B'].map(playerId=>({playerId,steamName:playerId}))}} as EventDetail;
 repository.manageEvent=async(_id,changes,options)=>{if(options?.confirm)writes.push(options.reason);return {...initial,changedFields:['description'],proposed:{...initial.current,...changes}};};
 repository.manageEventRoster=async(_id,request)=>{writes.push(request.reason);};
 await mounted(React.createElement(EventAdministration,{data,repository,busy:false,onUpdated:()=>{}}),async()=>{
  await click('Read Event setup');await change(field('Campaign briefing'),'Edited');await submit();
  await change(field('Change reason'),'Revised schedule');assert.equal(field('Exception reason').value,'');
  await change(field('Player'),'A');await change(field('Exception reason'),'A asked to enter');
  const consent=()=>document.querySelector<HTMLInputElement>('.event-administration > .admin-section input[type=checkbox]')!;
  await act(async()=>consent().click());await change(field('Player'),'B');assert.equal(consent().checked,false);assert.equal(field('Exception reason').value,'');
  await change(field('Exception reason'),'B asked to enter');await change(field('Requested response'),'NO');assert.equal(field('Exception reason').value,'');
  await click('Confirm Event changes');assert.equal(field('Exception reason').value,'');
  await change(field('Exception reason'),'B asked to cancel');await act(async()=>consent().click());await click('Confirm requested roster response');
  assert.deepEqual(writes,['Revised schedule','B asked to cancel']);assert.equal(field('Exception reason').value,'');assert.equal(consent().checked,false);
 });
});

test('a kickoff-only edit compares all effective deadlines and flags immediate openings without moving overrides',()=>{
 const at=(hour:string)=>'2026-12-29T'+hour+':00Z',review=legacy();
 review.current={...review.current,timezone:'Europe/Copenhagen',startsAt:at('19:00'),checkInOpensAt:at('18:30'),checkInClosesAt:at('19:00'),signupDeadlineAt:at('19:00'),warmupClosesAt:at('23:00')};
 review.proposed={...review.current,startsAt:at('14:23'),checkInOpensAt:at('13:53'),checkInClosesAt:at('14:23'),signupDeadlineAt:at('14:23')};
 review.changedFields=['startsAt'];
 const impact=(now:string)=>scheduleImpact(review,{...review.proposed,checkInOpensAt:null,checkInClosesAt:null},Date.parse(at(now)));
 assert.deepEqual(impact('14:00').fields,['startsAt','signupDeadlineAt','checkInOpensAt','checkInClosesAt']);
 assert.deepEqual(impact('13:52').immediate,[]);assert.deepEqual(impact('13:53').immediate,['Main check-in']);assert.deepEqual(impact('14:23').immediate,[]);
 assert.equal(impact('14:00').after.warmupClosesAt,at('23:00'));assert.deepEqual(review.changedFields,['startsAt']);
});
