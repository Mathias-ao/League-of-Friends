import test from 'node:test';
import assert from 'node:assert/strict';
import {act} from 'react';
import {navigationFixture} from './detail-navigation-fixture.mjs';
import {detailRequests} from '../src/ui/detailNavigation';

// The Imperial Verdict is sealed until the Event starts; Verdict navigation tests use a started Event.
const started=<T extends {event:{startsAt?:string|null}}>(detail:T):T=>({...detail,event:{...detail.event,startsAt:'2026-01-01T17:00:00Z'}});
const verdictTab='[role="tab"]:last-child',scoutsTab='[role="tab"]:nth-last-child(2)';

test('actual App opens every selected detail before any remote resolution, without global busy',async()=>{
 for(const kind of ['event','match']){
  const ui=await navigationFixture({kind,scale:200});try{
   await ui.open();assert.ok(document.querySelector('dialog[open]'),'immediate '+kind+' shell');
   assert.equal(document.querySelector('.working'),null);assert.equal(ui.loads(),1);
   assert.ok(ui.calls.length>0);assert.match(ui.body(),/Loading/);
   assert.equal(document.querySelector('.event-player-orders'),null,'no summary-derived action authority');
   await ui.click('button[aria-label="Close dialog"]');assert.equal(document.querySelector('dialog'),null);
   if(kind==='event')await ui.complete('essential',ui.event);
   if(kind==='match')await ui.complete('match',ui.match);
   assert.equal(document.querySelector('dialog'),null,'late result cannot reopen a closed selection');
  }finally{await ui.close();}
 }
});

test('the Players tab opens a profile in the page; a late answer for another Retainer never shows',async()=>{
 const ui=await navigationFixture({kind:'player'});try{
  const profile=()=>document.querySelector('.inline-profile')!,niches=[...document.querySelectorAll<HTMLButtonElement>('.retainer-niche')];
  assert.ok(niches.length>1);const first=ui.calls.find(call=>call.kind==='player')!.id;
  assert.match(profile().textContent!,/Reading the profile of/,'the shell stands before any answer');
  const other=niches.find(niche=>niche.getAttribute('aria-pressed')==='false')!,name=other.querySelector('.retainer-niche-name')!.textContent!;
  await act(async()=>other.click());
  assert.equal(document.querySelector('dialog'),null,'no floating window');
  assert.deepEqual(ui.calls.filter(call=>call.kind==='player').map(call=>call.id===first),[true,true,false],'the notifications read once, then one read for each chosen Retainer');
  await ui.complete('player',{...ui.profile,player:{...ui.profile.player,playerId:first}},1);
  assert.equal(profile().getAttribute('aria-label'),name);assert.match(profile().textContent!,/Reading the profile of/);
  await ui.fail('player',new Error('Controlled offline failure'),2);
  const retry=[...profile().querySelectorAll('button')].find(button=>/^Retry/.test(button.textContent!))!;
  await act(async()=>retry.click());assert.equal(ui.calls.filter(call=>call.kind==='player').length,4,'the error is local and can be retried');
  await ui.auth('new-account');
  const late=ui.calls.filter(call=>call.kind==='player')[3];
  await act(async()=>late.resolve({...ui.profile,player:{...ui.profile.player,playerId:late.id},achievements:[{awardId:'x',name:'Old account deed',description:''}]}));
  assert.doesNotMatch(ui.body(),/Old account deed/,'an answer for the previous account never shows');
 }finally{await ui.close();}
});

test('Event participation and Battles stay usable while Roundoff is slow/failed; Retry is local',async()=>{
 const ui=await navigationFixture({app:false});try{
  assert.deepEqual(ui.calls.map(c=>c.kind),['essential']);
  await ui.complete('essential',started(ui.event));assert.ok(document.querySelector('.event-muster'));
  await ui.click(verdictTab);assert.match(ui.body(),/Loading the imperial verdict/);
  assert.equal(document.querySelector('.season-gain[data-available=true]'),null);
  await ui.fail('roundoff');assert.match(ui.body(),/The Imperial Verdict could not be loaded/);
  await ui.click('[role="tab"]:nth-child(2)');assert.ok(document.querySelector('.event-battle-board'));
  await ui.click(verdictTab);
  const retry=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry the imperial verdict')!;
  await act(async()=>retry.click());assert.equal(ui.calls.filter(c=>c.kind==='essential').length,1);
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:1,points:[]}},1);
  assert.doesNotMatch(ui.body(),/could not be loaded/);assert.ok(document.querySelector('.season-gain[data-available=true]'));
 }finally{await ui.close();}
});

test('returning focus refreshes the Event without hiding actions or reading a closed Roundoff',async()=>{
 const ui=await navigationFixture({app:false});
 try{
  await ui.complete('essential',ui.event);
  await act(async()=>window.dispatchEvent(new window.Event('focus')));
  assert.equal(ui.calls.filter(call=>call.kind==='essential').length,2);
  assert.ok(document.querySelector('.event-muster'));
  assert.equal(document.querySelector('.detail-selection-summary'),null);
  const revised={...ui.event,event:{...ui.event.event,title:'Updated by another player'}};
  await ui.complete('essential',revised,1);
  assert.match(document.querySelector('#dialog-title')!.textContent!,/Updated by another player/);
  assert.equal(ui.calls.filter(call=>call.kind==='roundoff').length,0);
 }finally{await ui.close();}
});

test('older repositories retain one full Event call and local failed-detail retry',async()=>{
 const ui=await navigationFixture({app:false,split:false});try{
  assert.deepEqual(ui.calls.map(c=>c.kind),['full-event']);await ui.fail('full-event');
  assert.match(ui.body(),/Event participation and Battles could not be loaded/);
  const retry=[...document.querySelectorAll('button')].find(b=>b.textContent?.startsWith('Retry event participation'))!;
  await act(async()=>retry.click());await ui.complete('full-event',ui.event,1);
  assert.ok(document.querySelector('.event-muster'));
 }finally{await ui.close();}
});

test('owner private sections start independently of blocked public records, and records retry preserves identity',async()=>{
 const ui=await navigationFixture({app:false,kind:'player',privateReads:true});try{
  assert.deepEqual(new Set(ui.calls.map(c=>c.kind)),new Set(['player','personality','social']));
  await ui.fail('player');assert.match(ui.body(),/Player records could not be loaded/);
  assert.ok(document.querySelector('.personality-panel'));assert.ok(document.querySelector('.private-social-progression'));
  assert.doesNotMatch(ui.body(),/Chronicle unwritten|No Battles yet/);
  const retry=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry player records')!;
  await act(async()=>retry.click());await ui.complete('player',ui.profile,1);
  assert.equal(ui.calls.filter(c=>c.kind==='personality').length,1,'records Retry does not restart private sections');
  assert.equal(ui.calls.filter(c=>c.kind==='social').length,1);
  await ui.fail('personality');assert.match(ui.body(),/Retry private Personality/);
  const personalityRetry=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry private Personality')!;
  await act(async()=>personalityRetry.click());assert.equal(ui.calls.filter(c=>c.kind==='personality').length,2);
  assert.equal(ui.calls.filter(c=>c.kind==='player').length,2);
 }finally{await ui.close();}
});

test('rapid selections, revision/Season/role changes discard old data and reject mismatched identities',async()=>{
 const ui=await navigationFixture({app:false});try{
  await ui.select('event','another-event');await ui.complete('essential',ui.event);
  assert.doesNotMatch(document.querySelector('#dialog-title')!.textContent!,new RegExp(ui.event.event.title));
  await ui.complete('essential',ui.event,1);assert.match(ui.body(),/selected detail changed/);
  await ui.select('match',ui.matchId);await ui.complete('match',ui.match);
  assert.ok(document.querySelector('.battle-details'));
  await ui.change(s=>({...s,season:{...s.season,seasonId:'new-season'},viewer:{...s.viewer,role:'ADMIN'},
   matches:s.matches.map(m=>({...m,result:{revision:99,winningPlayerIds:[]}}))}));
  assert.equal(document.querySelector('.battle-details'),null,'old source/action authority clears before refetch');
  assert.equal(ui.calls.filter(c=>c.kind==='match').length,2);
 }finally{await ui.close();}
});

test('logout, changed UID before observer delivery and membership loss cannot restore private details',async()=>{
 const ui=await navigationFixture({app:false,kind:'player',privateReads:true});try{
  await ui.auth('different-uid',false);await ui.complete('player',ui.profile);
  assert.equal(document.querySelector('.retainer-page'),null);
  await ui.render();assert.equal(document.querySelector('.personality-panel'),null);
  await ui.auth(null);await ui.change(s=>({...s,membership:'SUSPENDED'}));
  assert.equal(document.querySelector('.private-social-progression'),null);
 }finally{await ui.close();}
});

test('in-flight coalescing is bounded, has no completed authority cache, and clears between accounts',async()=>{
 const reads=detailRequests();let count=0,finish!:(n:number)=>void;
 const load=()=>{count++;return new Promise<number>(resolve=>{finish=resolve;});};
 const a=reads.read('owner:revision',load),b=reads.read('owner:revision',load);
 await Promise.resolve();assert.equal(count,1);finish(1);assert.equal(await a,1);assert.equal(await b,1);
 const c=reads.read('owner:revision',load);await Promise.resolve();assert.equal(count,2);finish(2);await c;
 const d=reads.read('owner:revision',load);await Promise.resolve();reads.clear();
 const e=reads.read('owner:revision',load);await Promise.resolve();assert.equal(count,4);finish(4);await e;
 void d;
});

test('an answer from before the start is never shown as the Verdict and is read again once it opens',async()=>{
 const ui=await navigationFixture({app:false});try{
  const own=(id:string)=>({...ui.event.matches[0],matchId:id,scoringAct:'WARMUP',participants:[{playerId:ui.event.viewer.playerId,steamName:'You'}]});
  const matches=[own('w1'),own('w2')],later=new Date(Date.now()+86400000).toISOString();
  await ui.complete('essential',{...ui.event,event:{...ui.event.event,status:'PUBLISHED',startsAt:later},matches} as typeof ui.event);
  // The note on the counted Warmup needs the results before the start. The server leaves the Verdict out.
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:1,sealed:true,points:[]}});
  await act(async()=>window.dispatchEvent(new window.Event('focus')));
  await ui.complete('essential',{...started(ui.event),matches} as typeof ui.event,1);
  await ui.click(verdictTab);
  assert.match(ui.body(),/Loading the imperial verdict/);assert.doesNotMatch(ui.body(),/Points appear here/);
  assert.ok(ui.calls.filter(c=>c.kind==='roundoff').length>1,'read again');
 }finally{await ui.close();}
});

test('a sealed Imperial Verdict is never read, and is read once it unseals while open',async()=>{
 const ui=await navigationFixture({app:false});try{
  const future={...ui.event,event:{...ui.event.event,status:'PUBLISHED',startsAt:new Date(Date.now()+86400000).toISOString()}};
  await ui.complete('essential',future);
  await ui.click(verdictTab);
  assert.ok(document.querySelector('.verdict-sealed'));
  assert.equal(ui.calls.filter(c=>c.kind==='roundoff').length,0,'no Roundoff read behind the seal');
  await act(async()=>window.dispatchEvent(new window.Event('focus')));
  await ui.complete('essential',started(ui.event),1);
  assert.equal(document.querySelector('.verdict-sealed'),null);
  assert.equal(ui.calls.filter(c=>c.kind==='roundoff').length,1,'unsealing while open requests the Verdict');
  assert.match(ui.body(),/Loading the imperial verdict/);
 }finally{await ui.close();}
});

test('repeated same-Event selection coalesces in flight; correction drops old Roundoff before the next read',async()=>{
 const ui=await navigationFixture({app:false});try{
  await ui.select('event',ui.eventId);assert.equal(ui.calls.filter(c=>c.kind==='essential').length,1);
  assert.equal(ui.calls.filter(c=>c.kind==='roundoff').length,0,'Gathering does not overfetch the Roundoff');
  await ui.complete('essential',started(ui.event));
  await ui.click(verdictTab);
  await ui.change(s=>({...s,matches:s.matches.map(m=>({...m,result:{revision:2,winningPlayerIds:[]}}))}));
  assert.equal(ui.calls.filter(c=>c.kind==='essential').length,2);
  await ui.complete('essential',started(ui.event),1);
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:111,points:[]}});
  await ui.click(verdictTab);assert.match(ui.body(),/Loading the imperial verdict/);
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:222,points:[]}},1);
  assert.ok(document.querySelector('.season-gain[data-available=true]'));
 }finally{await ui.close();}
});

test('BO3 navigation retains canonical Battle identity when another Battle reuses the same Game IDs',async()=>{
 const ui=await navigationFixture({app:false,kind:'match'});try{
  const games=[1,2,3].map(n=>({...ui.match.games[0],gameId:'g'+n,gameNumber:n}));
  await ui.complete('match',{...ui.match,games});
  const picker=document.querySelector<HTMLSelectElement>('.battle-game-picker select')!;
  assert.equal(picker.options.length,3);await act(async()=>{picker.value='g3';picker.dispatchEvent(new window.Event('change',{bubbles:true}));});
  await ui.select('match','second-battle');
  await ui.complete('match',{...ui.match,match:{...ui.match.match,matchId:'second-battle'},games},1);
  assert.equal(document.querySelector<HTMLSelectElement>('.battle-game-picker select')!.value,'g1');
  assert.deepEqual(ui.calls.filter(c=>c.kind==='statistics').map(c=>c.id),[ui.matchId,'second-battle']);
 }finally{await ui.close();}
});

test('actual App back navigation and account replacement fence pending detail responses',async()=>{
 const ui=await navigationFixture();try{
  await ui.open();await act(async()=>window.dispatchEvent(new window.PopStateEvent('popstate')));
  assert.ok(!document.querySelector('dialog'));await ui.complete('essential',ui.event);
  assert.ok(!document.querySelector('dialog'));await ui.open();await ui.auth('new-account');
  await ui.complete('essential',ui.event,1);assert.ok(!document.querySelector('.event-muster'));
 }finally{await ui.close();}
});

test('profile carousel is bounded and includes only the selected player’s actual Battle participation',async()=>{
 const ui=await navigationFixture({app:false,kind:'player',scale:200});try{
  await ui.change(s=>({...s,matches:[...s.matches,{...s.matches[0],matchId:'not-this-player',
   participants:[{playerId:'unrelated',steamName:'Unrelated player'}]}]}));
  assert.equal(ui.calls.filter(c=>c.kind==='player').length,1,'unrelated Battle insertion does not restart this profile');
  await ui.complete('player',ui.profile);
  assert.equal(document.querySelectorAll('.battle-line').length,12);
  assert.doesNotMatch(document.querySelector('.profile-battle-record')!.textContent!,/Unrelated player/);
  const more=[...document.querySelectorAll('button')].find(b=>b.textContent?.startsWith('Show more Battles'))!;
  assert.match(more.textContent!,/12 of 200/);await act(async()=>more.click());
  assert.equal(document.querySelectorAll('.battle-line').length,24);
 }finally{await ui.close();}
});

test('same-UID linked-player mismatch cannot grant action authority from another viewer',async()=>{
 const ui=await navigationFixture({app:false});try{
  await ui.complete('essential',{...ui.event,viewer:{...ui.event.viewer,playerId:'another-linked-player'}});
  assert.ok(!document.querySelector('.event-muster'));assert.match(ui.body(),/league identity changed/);
 }finally{await ui.close();}
});

function readyEvent(ui:any){return {...ui.event,event:{...ui.event.event,status:'PUBLISHED',signupDeadlineAt:new Date(Date.now()+86400000).toISOString()},
 viewer:{...ui.event.viewer,rsvp:'NO',signupState:'NONE'}};}
async function actionButton(text:string){const button=[...document.querySelectorAll<HTMLButtonElement>('dialog button')].find(b=>b.textContent===text);
 assert.ok(button,'Action '+text);await act(async()=>button.click());}

test('actual App Event action failure is visible inside its modal and clears on successful recovery',async()=>{
 const ui=await navigationFixture();try{
  ui.repository.rsvp=async()=>{throw Error('EVENT_ACTION_FAILURE');};
  await ui.open();await ui.complete('essential',readyEvent(ui));await actionButton('Raise Banner · Register');
  assert.match(document.querySelector('dialog [role="alert"]')!.textContent!,/EVENT_ACTION_FAILURE/);
  ui.repository.rsvp=async()=>{};await actionButton('Raise Banner · Register');
  assert.doesNotMatch(document.querySelector('dialog')!.textContent!,/EVENT_ACTION_FAILURE/);
  assert.equal(ui.calls.filter(c=>c.kind==='essential').length,2,'successful command revalidates loaded authority');
  await ui.complete('essential',readyEvent(ui),1);assert.ok(document.querySelector('.event-muster'));
 }finally{await ui.close();}
});

test('actual App shows failed finalisation inside the open Event administration',async()=>{
 const ui=await navigationFixture();try{
  const event=readyEvent(ui);
  event.viewer.role='ADMIN';
  event.finalisation={canFinalise:true,revision:1,blockers:[],finalisedAt:null};
  ui.repository.finaliseEvent=async()=>{throw Error('COUNCIL_FINALISE_FAILURE');};
  await ui.open();await ui.complete('essential',event);
  await ui.click('button[aria-label="Event administration"]');
  const council=document.querySelector<HTMLDialogElement>('dialog.event-council[open]')!;
  const checklist=[...council.querySelectorAll('summary')].find(s=>s.textContent==='Event checklist')!;
  await act(async()=>checklist.click());
  await actionButton('Finalise Event');
  assert.ok(council.open);
  assert.match(council.querySelector('[role="alert"]')?.textContent??'',/COUNCIL_FINALISE_FAILURE/);
 }finally{await ui.close();}
});

test('actual App shared Battle action path retains visible error and retry recovery',async()=>{
 // Pre-play summaries avoid the existing completed-Battle notification reads;
 // resolve the actual selected Battle RPC, rather than a background notice RPC.
 const ui=await navigationFixture({kind:'match',summaryStatus:'READY'});try{
  const battle={...ui.match,match:{...ui.match.match,status:'READY',result:null},viewer:{...ui.match.viewer,isParticipant:true},
   games:[{...ui.match.games[0],status:'READY',draftRequired:true,draft:null,result:null}]};
  ui.repository.ensureCivilizationDraft=async()=>{throw Error('BATTLE_ACTION_FAILURE');};
  await ui.open();await ui.complete('match',battle);await actionButton('Open civilization draft');
  assert.match(document.querySelector('dialog [role="alert"]')!.textContent!,/BATTLE_ACTION_FAILURE/);
  ui.repository.ensureCivilizationDraft=async()=>{};await actionButton('Open civilization draft');
  assert.doesNotMatch(document.querySelector('dialog')!.textContent!,/BATTLE_ACTION_FAILURE/);
  assert.equal(ui.calls.filter(c=>c.kind==='match').length,2);
 }finally{await ui.close();}
});

test('late action failure cannot appear in a replacement selection or another account',async()=>{
 for(const change of ['selection','account']){
  const ui=await navigationFixture();try{
   let reject!:(error:Error)=>void;ui.repository.rsvp=()=>new Promise((_resolve,no)=>{reject=no;});
   await ui.open();await ui.complete('essential',readyEvent(ui));await actionButton('Raise Banner · Register');
   await ui.click('button[aria-label="Close dialog"]');
   if(change==='selection'){await ui.open();await ui.complete('essential',readyEvent(ui),1);}
   else await ui.auth('replacement-uid');
   await act(async()=>reject(Error('OLD_ACTION_MUST_STAY_HIDDEN')));
   assert.doesNotMatch(ui.body(),/OLD_ACTION_MUST_STAY_HIDDEN/);
  }finally{await ui.close();}
 }
});

test('successful action with exhausted revision-refresh retry recovers inside the modal without resubmission',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const ui=await navigationFixture();try{
  let commands=0;ui.repository.rsvp=async()=>{commands++;};
  const load=ui.repository.load.bind(ui.repository);
  await ui.open();await ui.complete('essential',readyEvent(ui));
  ui.repository.load=async()=>{throw Object.assign(Error('Controlled revision race'),{code:'functions/aborted'});};
  await actionButton('Raise Banner · Register');
  await act(async()=>{t.mock.timers.tick(1000);});await act(async()=>{t.mock.timers.tick(2000);});
  assert.match(document.querySelector('dialog [role="alert"]')!.textContent!,/league changed while loading/);
  assert.doesNotMatch(ui.body(),/Sign in with Steam/);assert.equal(commands,1);
  ui.repository.load=load;await actionButton('Refresh league state');
  assert.ok(!document.querySelector('dialog [role="alert"]'));assert.equal(commands,1);
 }finally{await ui.close();t.mock.timers.reset();}
});

test('same Battle preserves selected Game through correction and failed-read Retry; removed Game uses fresh valid target',async()=>{
 const ui=await navigationFixture({app:false,kind:'match'});try{
  const games=[1,2,3].map(n=>({...ui.match.games[0],gameId:'g'+n,gameNumber:n,status:'READY',draftRequired:true,draft:null,result:null})),
   battle={...ui.match,match:{...ui.match.match,status:'READY',result:null},viewer:{...ui.match.viewer,isParticipant:true},games};
  await ui.complete('match',battle);
  const choose=async(id:string)=>act(async()=>{const picker=document.querySelector<HTMLSelectElement>('.battle-game-picker select')!;
   picker.value=id;picker.dispatchEvent(new window.Event('change',{bubbles:true}));});
  await choose('g3');
  await ui.change(s=>({...s,matches:s.matches.map(m=>({...m,result:{revision:2,winningPlayerIds:[]}}))}));
  assert.ok(!document.querySelector('.battle-details'),'old authority stays unmounted');
  await ui.complete('match',battle,1);assert.equal(document.querySelector<HTMLSelectElement>('.battle-game-picker select')!.value,'g3');
  await ui.change(s=>({...s,matches:s.matches.map(m=>({...m,result:{revision:3,winningPlayerIds:[]}}))}));
  await ui.fail('match',Error('Controlled correction read failure'),2);
  const retry=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry battle controls')!;
  await act(async()=>retry.click());await ui.complete('match',battle,3);
  assert.equal(document.querySelector<HTMLSelectElement>('.battle-game-picker select')!.value,'g3');
  await ui.change(s=>({...s,matches:s.matches.map(m=>({...m,result:{revision:4,winningPlayerIds:[]}}))}));
  await ui.complete('match',{...battle,games:games.slice(0,2)},4);
  assert.equal(document.querySelector<HTMLSelectElement>('.battle-game-picker select')!.value,'g1');
  const targets:string[]=[];ui.repository.ensureCivilizationDraft=async(matchId:string,gameId:string)=>{targets.push(matchId+'/'+gameId);};
  await actionButton('Open civilization draft');assert.deepEqual(targets,[ui.matchId+'/g1'],'command targets only the current valid Game');
 }finally{await ui.close();}
});

test('same Event retains Roundoff through correction and Retry, with a fresh section; new Event resets choice',async()=>{
 const ui=await navigationFixture({app:false});try{
  await ui.complete('essential',started(ui.event));await ui.click(verdictTab);
  await ui.change(s=>({...s,events:s.events.map(e=>({...e,startsAt:'2026-01-01T17:00:00Z'})),matches:s.matches.map(m=>({...m,result:{revision:2,winningPlayerIds:[]}}))}));
  assert.ok(!document.querySelector('.event-details'));
  await ui.complete('essential',started(ui.event),1);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Imperial Verdict');
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:111,points:[]}});
  assert.match(ui.body(),/Loading the imperial verdict/,'old section cannot complete this generation');
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:222,points:[]}},1);
  await ui.change(s=>({...s,events:s.events.map(e=>({...e,startsAt:'2026-01-01T17:00:00Z'})),matches:s.matches.map(m=>({...m,result:{revision:3,winningPlayerIds:[]}}))}));
  await ui.fail('essential',Error('Controlled retry'),2);
  const retry=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry event participation and battles')!;
  await act(async()=>retry.click());await ui.complete('essential',started(ui.event),3);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Imperial Verdict');
  assert.equal(ui.calls.filter(c=>c.kind==='roundoff').length,4,'each current refresh/Retry has a distinct section request');
  await ui.select('event','new-event');
  await ui.complete('essential',{...started(ui.event),event:{...ui.event.event,eventId:'new-event'}},4);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Call to Arms');
 }finally{await ui.close();}
});


test('closing the window and account replacement reset retained tab choices',async()=>{
 const ui=await navigationFixture();try{
  await ui.open();await ui.complete('essential',started(ui.event));await ui.click(verdictTab);
  await ui.click('button[aria-label="Close dialog"]');await ui.open();await ui.complete('essential',started(ui.event),1);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Call to Arms');
 }finally{await ui.close();}
 const account=await navigationFixture({app:false});try{
  await account.complete('essential',started(account.event));await account.click(verdictTab);
  await account.auth('replacement-uid');await account.authorizeSnapshot('replacement-uid');await account.complete('essential',started(account.event),1);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Call to Arms');
  await account.auth('firebase-owner');await account.authorizeSnapshot('firebase-owner');await account.complete('essential',started(account.event),2);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')!.textContent,'Call to Arms','returning account starts with a new choice scope');
 }finally{await account.close();}
});


test('actual App returns from an Event Battle to the original Event and selected tab, revalidating authority',async()=>{
 const ui=await navigationFixture({summaryStatus:'READY'});try{
  const event={...ui.event,matches:[{...ui.match.match,eventId:ui.eventId,scoringAct:'WARMUP',status:'READY'}]};
  await ui.open();await ui.complete('essential',event);
  await ui.click(scoutsTab);
  await ui.click('.event-battle-board .event-pairing');
  assert.equal(document.querySelector('#dialog-title')?.textContent,'Field of Battle');
  assert.equal(ui.calls.filter(c=>c.kind==='match').at(-1)?.id,ui.matchId);
  await ui.click('button[aria-label="Close dialog"]');
  assert.equal(document.querySelector('#dialog-title')?.textContent,event.event.title);
  assert.ok(document.querySelector('dialog[open]'),'return opens the shell immediately');
  assert.equal(ui.calls.filter(c=>c.kind==='essential').length,2,'return revalidates authority');
  await ui.complete('match',ui.match);
  assert.equal(document.querySelector('#dialog-title')?.textContent,event.event.title,'late Battle response cannot replace Event');
  await ui.complete('essential',event,1);
  assert.ok(document.querySelector('.event-battle-board'));
  assert.equal(document.querySelector('[role="tab"][aria-selected=true]')?.textContent,'Command Post');
  await ui.click('button[aria-label="Close dialog"]');assert.equal(document.querySelector('dialog'),null);
 }finally{await ui.close();}
});

test('actual App Event-origin Battle does not restore a dialog after account replacement',async()=>{
 const ui=await navigationFixture({summaryStatus:'READY'});try{
  const event={...ui.event,matches:[{...ui.match.match,eventId:ui.eventId,scoringAct:'WARMUP',status:'READY'}]};
  await ui.open();await ui.complete('essential',event);
  await ui.click('[role="tab"]:nth-child(2)');await ui.click('.event-battle-board .event-pairing');
  await ui.auth('new-account');await ui.complete('match',ui.match);
  assert.equal(document.querySelector('dialog'),null);
 }finally{await ui.close();}
});

for(const trigger of ['.main-audits button','.medal-audit'])test(trigger+' opens the War Audit directly and returns to its originating tab',async()=>{
 const ui=await navigationFixture({summaryStatus:'READY'});try{
  const match={...ui.match.match,eventId:ui.eventId,scoringAct:'MAIN',status:'COMPLETED',officialWinningPlayerIds:[ui.match.match.participants[0].playerId]};
  const event=started({...ui.event,matches:[match]});
  await ui.open();await ui.complete('essential',event);
  await ui.click(trigger==='.medal-audit'?verdictTab:scoutsTab);
  assert.equal(ui.calls.filter(c=>c.kind==='statistics').length,0);
  if(trigger==='.medal-audit'){
    await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{revision:1,points:[],showcase:[{
      id:'test',title:'Commendation',playerIds:[match.participants[0].playerId],tier:'NOTABLE',emblem:'crown',
      value:'12',detail:'Qualifying evidence',sources:[{role:'HISTORY',matchId:'earlier'},{role:'EVENT',matchId:match.matchId}]
    }]}});
  }
  await ui.click(trigger);
  assert.equal(ui.calls.filter(c=>c.kind==='match').at(-1)?.id,match.matchId);
  const dataset=await Object.getPrototypeOf(ui.repository).statisticsExperience({matchId:match.matchId});
  const game=dataset.games[0];
  // The Event itself asks the settled Battle for the viewer's own points; the opened Battle is the later reading.
  await ui.complete('match',{...ui.match,match,games:[{...ui.match.games[0],gameId:game.gameId,replay:{statisticsState:'READY',statisticsId:game.sourceHash,statisticsRevision:game.revision}}]},ui.calls.filter(c=>c.kind==='match').length-1);
  assert.equal(document.querySelector('.battle-overlay[open]'),null);
  await ui.complete('statistics',dataset);
  assert.ok(document.querySelector('.battle-overlay[open] .battle-full-statistics'));
  await ui.click('.battle-overlay header button');
  assert.equal(document.querySelector('.battle-overlay'),null);
  await ui.click('button[aria-label="Close dialog"]');
  await ui.complete('essential',event,1);
  assert.equal(document.querySelector('[aria-selected=true]')?.textContent,trigger==='.medal-audit'?'Imperial Verdict':'Command Post');
 }finally{await ui.close();}
});

test('Event-specific standings can retry without losing the settled Duel or substituting live positions',async()=>{
 const ui=await navigationFixture({app:false,summaryStatus:'READY'});try{
  const match={...ui.match.match,eventId:ui.eventId,scoringAct:'MAIN',status:'COMPLETED',officialWinningPlayerIds:[ui.owner]};
  const event=started({...ui.event,event:{...ui.event.event,seasonId:'previous',status:'COMPLETED',resultsRelease:undefined},matches:[match]});
  await ui.complete('essential',event);
  const roundoff={revision:1,standingsSettled:true,mainSettled:true,
   points:[{playerId:ui.owner,warmup:1,main:10,placement:0,emperor:0}],
   officialBattles:[{matchId:match.matchId,act:'MAIN',pointsState:'COMPLETE',winningPlayerIds:[ui.owner]}],
   viewerTreasury:{total:75,entries:[{component:'MAIN_SERVICE',amount:20},{component:'WARMUP_COMPLETION',amount:5},{component:'MAIN_VICTORY',amount:50}]}};
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff});
  const earnings=()=>document.querySelector('.campaign-earnings')?.textContent;
  assert.match(earnings()!,/\+11\s*Season Points/);
  assert.match(earnings()!,/75 Gold/);
  assert.equal(document.querySelector('.verdict-points sup'),null);
  await ui.click('.verdict-points>button');
  assert.match(document.querySelector('.points-lines')!.textContent!,/Warmup\+1Main Battle\+10Total\+11/);
  await ui.click('.verdict-gold>button');
  assert.match(document.querySelector('.reward-list')!.textContent!,/20 Gold.*5 Gold.*50 Gold/);
  const retry='.season-gain [role=status] button';
  await ui.click(retry);
  assert.match(earnings()!,/75 Gold/);
  await ui.fail('roundoff',new Error('offline'),1);
  assert.match(earnings()!,/75 Gold/);
  await ui.click(retry);
  await ui.complete('roundoff',{eventId:ui.eventId,roundoff:{...roundoff,viewerStanding:{state:'RANKED',before:5,after:3}}},2);
  assert.equal(document.querySelector('.verdict-points sup')?.textContent,'↑2');
  assert.match(document.querySelector('.verdict-points button')!.getAttribute('aria-label')!,/Up 2 places/);
  assert.equal(document.querySelector(retry),null);
 }finally{await ui.close();}
});

test('only verified, changed positions get a movement indicator',async()=>{
 for(const [standing,sign] of [
  [{state:'BASELINE'},null],[{state:'UNRANKED'},null],[{state:'RANKED',before:3,after:3},null],
  [{state:'RANKED',before:1,after:2},'↓1'],[{state:'RANKED',before:0,after:2},'retry'],[{state:'UNAVAILABLE'},'retry']
 ] as const){
  const ui=await navigationFixture({app:false});try{
   const warmup={...ui.match.match,eventId:ui.eventId,scoringAct:'WARMUP',status:'COMPLETED',officialWinningPlayerIds:[ui.owner],
    participants:[{playerId:ui.owner,steamName:'Navigator'}]};
   const played=standing.state==='BASELINE';
   await ui.complete('essential',started({...ui.event,matches:played?[warmup]:[],event:{...ui.event.event,seasonId:'previous',status:'COMPLETED',resultsRelease:undefined}}));
   const roundoff={revision:2,standingsSettled:true,mainSettled:true,viewerStanding:standing,
    officialBattles:played?[{matchId:warmup.matchId,act:'WARMUP',pointsState:'COMPLETE',winningPlayerIds:[ui.owner]}]:[],
    points:[{playerId:ui.owner,warmup:0,main:10,placement:0,emperor:0}],viewerTreasury:{total:0,entries:[]}};
   await ui.complete('roundoff',{eventId:ui.eventId,roundoff});
   assert.equal(document.querySelector('.verdict-points sup')?.textContent??null,sign==='retry'?null:sign);
   assert.equal(!!document.querySelector('.season-gain [role=status]'),sign==='retry');
   assert.match(document.querySelector('.verdict-gold')!.textContent!,/0 Gold/);
   await ui.click('.verdict-points>button');
   const lines=document.querySelector('.points-lines')!.textContent!;
   if(played)assert.match(lines,/Warmup0/);else assert.doesNotMatch(lines,/Warmup/);
  }finally{await ui.close();}
 }
});

test('a Main draw survives the action refresh, can be reviewed again and approves the displayed plan once',async()=>{
 const ui=await navigationFixture({app:false});
 try{
  const participants=[{playerId:ui.owner,steamName:'Emperor',team:1},{playerId:'other',steamName:'hfar',team:2}];
  await ui.change(s=>({...s,emperor:s.viewer,viewer:{...s.viewer,role:'ADMIN'}}));
  const initial={...ui.event,formationRecovery:{planId:null,reviewer:true,problem:null},event:{...ui.event.event,status:'ACTIVE',checkInClosesAt:'2026-01-01T00:00Z',officialMatchIds:[]},
    viewer:{...ui.event.viewer,role:'ADMIN',attendanceStatus:'CHECKED_IN',signupState:'CONFIRMED',rsvp:'YES'},
    matches:[],signup:{...ui.event.signup,confirmedCount:2,confirmed:participants.map(p=>({...p,attendanceStatus:'CHECKED_IN'}))}};
  const calls:unknown[]=[];
  Object.assign(ui.repository,{formEventMatches:async(...args:unknown[])=>{calls.push(args);},approveEventPairing:async(...args:unknown[])=>{calls.push(args);}});
  const button=(name:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===name)!;
  await ui.complete('essential',initial);
  await ui.click('[role=tab]:nth-last-child(3)');await ui.click('[aria-label="Event administration"]');
  await act(async()=>button('Draw main Battles').click());
  assert.deepEqual(calls,[[ui.eventId,{pairingMode:'RANDOM',force:false,reason:''}]]);
  const match={matchId:'field',eventId:ui.eventId,format:'ONE_V_ONE',participants,scoringAct:'MAIN',status:'READY'};
  await ui.complete('essential',{...initial,pairingPlan:{planId:'latest',reviewRevision:'revision',status:'PROPOSED',pairingMode:'RANDOM',matches:[match],sittingOutPlayerIds:[]}},1);
  assert.match(document.querySelector('.event-council[open]')!.textContent!,/Emperor · side 1.*hfar · side 2/);
  await ui.click('[aria-label="Close Council"]');assert.doesNotMatch(ui.body(),/side 1/);
  await act(async()=>button('Review draw').click());
  const approve=button('Approve this draw');await act(async()=>{approve.click();approve.click();});
  assert.equal(calls.length,2);assert.deepEqual(calls[1],[ui.eventId,'latest','revision']);
  await ui.complete('essential',{...initial,event:{...initial.event,officialMatchIds:['field']},matches:[match]},2);
  assert.equal(document.querySelector('.event-council'),null);
  assert.match(document.querySelector('[aria-selected=true][role=tab]')!.textContent!,/Main Battle/);
  await act(async()=>button('Enter Field of Battle').click());
  assert.equal(ui.calls.find(c=>c.kind==='match')?.id,'field');
 }finally{await ui.close();}
});
test('the non-admin Emperor can redraw a hidden roster without administrative access and loses it on account change',async()=>{
 const ui=await navigationFixture({app:false});
 try{
  await ui.change(s=>({...s,emperor:s.viewer,viewer:{...s.viewer,role:'PLAYER'}}));
  const calls:unknown[]=[];
  Object.assign(ui.repository,{formEventMatches:async(...args:unknown[])=>{calls.push(args);},approveEventPairing:async()=>{}});
  const data={...ui.event,event:{...ui.event.event,status:'ACTIVE',officialMatchIds:[]},matches:[],
    viewer:{...ui.event.viewer,role:'PLAYER'},signup:{...ui.event.signup,confirmed:null,rosterVisible:false},
    pairingPlan:{planId:'p1',reviewRevision:'r1',status:'PROPOSED',pairingMode:'RANDOM',sittingOutPlayerIds:[],
      matches:[{format:'ONE_V_ONE',participants:[{playerId:'a',team:1,steamName:'Private starter'},{playerId:'b',team:2,steamName:'Rival'}]}]}};
  await ui.complete('essential',data,1);
  await ui.click('.draw-link button');
  const dialog=()=>document.querySelector('.event-council[open]')!;
  assert.match(dialog().textContent!,/Private starter.*Approve this draw/);
  assert.doesNotMatch(dialog().textContent!,/Event administration|Force draw|No-show|attendance|checklist/i);
  await act(async()=>[...dialog().querySelectorAll('button')].find(b=>b.textContent==='Draw again')!.click());
  assert.deepEqual(calls,[[ui.eventId,{pairingMode:'RANDOM',force:false,reason:'',planId:'p1',reviewRevision:'r1'}]]);
  assert.doesNotMatch(ui.body(),/Private starter/);
  await ui.complete('essential',{...data,pairingPlan:{...data.pairingPlan,planId:'p2'}},2);
  assert.match(dialog().textContent!,/Private starter/);
  await ui.auth('new-uid');
  assert.doesNotMatch(ui.body(),/Private starter|Review draw|Approve this draw/);
 }finally{await ui.close();}
});

test('a standalone administrator has recovery only, even after losing designation with a draw open',async()=>{
 const ui=await navigationFixture({app:false});
 try{
  await ui.change(s=>({...s,emperor:s.viewer,viewer:{...s.viewer,role:'ADMIN'}}));
  const data={...ui.event,event:{...ui.event.event,status:'ACTIVE',officialMatchIds:[]},matches:[],
    viewer:{...ui.event.viewer,role:'ADMIN'},signup:{...ui.event.signup,confirmedCount:2,
      confirmed:['a','b'].map(playerId=>({playerId,steamName:playerId,attendanceStatus:'CHECKED_IN'}))}};
  await ui.complete('essential',{...data,pairingPlan:{planId:'draw',reviewRevision:'one',status:'PROPOSED',
    sittingOutPlayerIds:[],matches:[{format:'ONE_V_ONE',participants:[{team:1,steamName:'Private starter'}]}]}});
  await ui.click('.draw-link button');assert.match(ui.body(),/Private starter/);
  await ui.change(s=>({...s,emperor:{playerId:'other',steamName:'Other'}}));
  assert.doesNotMatch(ui.body(),/Private starter|Approve this draw/);
  await ui.complete('essential',{...data,formationRecovery:{reviewer:false,problem:null,planId:'draw'}},1);
  await ui.click('[aria-label="Event administration"]');
  assert.match(ui.body(),/Force a replacement draw/);
  assert.doesNotMatch(ui.body(),/Private starter|Review draw|Approve this draw|Draw again|Emperor’s Council/);
 }finally{await ui.close();}
});
