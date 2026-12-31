import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {inscriptionApplies,ceremonyRequired,nextStep,previousStep,resumeIndex,sealReady,answerFor,type FirstInscriptionState} from '../src/domain/firstInscription';
import {FirstInscriptionCeremony} from '../src/ui/FirstInscription';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';

const setup=async()=>{
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');
  return {dom,root:createRoot(document.getElementById('root')!)};
};
const previewRepository=async()=>{
  const repository=new PreviewLeagueRepository({firstInscription:true});
  await repository.signIn();await repository.requestMembership('Aldric','aldric#1','K7M4Q9');
  return repository;
};
const button=(re:RegExp)=>[...document.querySelectorAll('button')].find(b=>re.test(b.textContent??'')) as HTMLElement|undefined;
const click=(el:Element|undefined)=>act(async()=>{(el as HTMLElement).click();});
const choose=(index:number)=>click(document.querySelectorAll('.inscription-answers input')[index]);

test('the ceremony is required only for an incomplete inscription and is inert when the feature is off',async()=>{
  assert.equal(ceremonyRequired(null),false);assert.equal(ceremonyRequired(undefined),false);
  const off=new PreviewLeagueRepository();await off.signIn();await off.requestMembership('Aldric','x','K7M4Q9');
  assert.equal(await off.firstInscription(),null,'preview ceremony is off unless the isolated walkthrough build enables it');
  const repository=await previewRepository();const state=(await repository.firstInscription())!;
  assert.equal(ceremonyRequired(state),true);assert.equal(state.status,'NOT_STARTED');assert.equal(state.bookLocked,true);
  assert.equal(JSON.stringify(state).match(/leaning|POLE|sourceDigest|axis|anchor/),null,'no mapping reaches the client');
});

test('step helpers resume at the first unanswered prompt and never skip a prompt',async()=>{
  const repository=await previewRepository();let state=(await repository.firstInscription())!;
  assert.equal(resumeIndex(state),0);assert.deepEqual(nextStep(state,{kind:'welcome'}),{kind:'prompt',index:0});
  state=await repository.saveFirstInscriptionAnswer!(state.prompts[0].id,state.prompts[0].answers[0].id,state.revision);
  state=await repository.saveFirstInscriptionAnswer!(state.prompts[1].id,state.prompts[1].answers[3].id,state.revision);
  assert.equal(resumeIndex(state),2);assert.equal(sealReady(state),false);
  assert.deepEqual(nextStep(state,{kind:'prompt',index:9}),{kind:'seal'});
  assert.deepEqual(previousStep(state,{kind:'prompt',index:0}),{kind:'welcome'});assert.deepEqual(previousStep(state,{kind:'seal'}),{kind:'prompt',index:9});
});

test('ceremony journey: welcome, ten saved answers, review, seal, passage; nothing is granted',async()=>{
  const repository=await previewRepository(),initial=(await repository.firstInscription())!,{root}=await setup();
  const finished:{open:boolean;passage:string|undefined}[]=[];let signedOut=0;
  const mount=(state:FirstInscriptionState)=>act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial:state,viewerName:'Aldric',hasHistory:true,canOpenChronicle:true,
    signOut:()=>{signedOut++;},onFinished:(done,open)=>finished.push({open,passage:done.declaration?.openingPassage})})));
  try{
    await mount(initial);
    const dialog=document.querySelector('[role="dialog"][aria-modal="true"]')!;assert.ok(dialog);
    assert.equal(document.activeElement?.id,'inscription-title','focus lands on the heading');
    assert.match(document.body.textContent!,/Your deeds and history in the league remain exactly as they were/);
    assert.match(document.body.textContent!,/not a rating and they win you nothing/);
    assert.ok(button(/Leave for now/),'sign-out stays available throughout');
    assert.match(document.body.textContent!,/ten short decisions/);
    await click(button(/Begin the inscription/));
    assert.match(document.querySelector('fieldset')!.textContent!,/Before the First Sword Is Drawn.*What deserves your attention first\?/s);
    for(let i=0;i<10;i++){
      assert.match(document.querySelector('.inscription-count')!.textContent!,new RegExp('Question '+(i+1)+' of 10$'));
      assert.ok(document.querySelector('fieldset [role="radiogroup"]'),'accessible radio group');
      assert.equal((button(/^(Next|Review)$/) as HTMLButtonElement).disabled,true,'one answer is required');
      await choose(i%5);
      assert.equal((button(/^(Next|Review)$/) as HTMLButtonElement).disabled,false);
      await click(button(/^(Next|Review)$/));
    }
    assert.match(document.body.textContent!,/Before it is sealed/);
    await click(document.querySelector('.inscription-review button'));
    assert.match(document.querySelector('.inscription-count')!.textContent!,/Question 1 of 10/,'an answer can be changed before sealing');
    await click(button(/^(Next|Review)$/));
    for(let i=1;i<10;i++)await click(button(/^(Next|Review)$/));
    await click(button(/Seal the Inscription/));
    assert.match(document.body.textContent!,/The first leaf.*Aldric.*Sealed on \d+ \w+ \d{4}/s);
    const passage=document.querySelector('.inscription-passage')!.textContent!;
    assert.match(passage,/^Before the Emperor’s seal, Aldric /);assert.match(passage,/What follows shall be written by your deeds\.$/);
    assert.ok(!/admission/i.test(passage),'nothing is attributed to an earlier admission');
    assert.ok(!/leaning|POLE|score|rating:/i.test(document.body.textContent!.replace(/not a rating/,'')));
    await click(button(/Open your Chronicle/));assert.deepEqual(finished.map(f=>f.open),[true]);assert.equal(finished[0].passage,passage);
    assert.equal(ceremonyRequired((await repository.firstInscription())!),false,'completion unlocks the book');
    await click(button(/Leave for now/)??document.createElement('button'));
  }finally{await act(async()=>root.unmount());}
});

test('a resumed ceremony offers Resume, lands on the first unanswered prompt and survives a changed-elsewhere conflict',async()=>{
  const repository=await previewRepository();let state=(await repository.firstInscription())!;
  state=await repository.saveFirstInscriptionAnswer!(state.prompts[0].id,state.prompts[0].answers[1].id,state.revision);
  const {root}=await setup();
  try{
    await act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial:state,viewerName:'Aldric',hasHistory:false,canOpenChronicle:false,signOut:()=>{},onFinished:()=>{}})));
    assert.ok(button(/Resume the inscription/));assert.ok(!/history in the league remain/.test(document.body.textContent!));
    await click(button(/Resume the inscription/));
    assert.match(document.querySelector('.inscription-count')!.textContent!,/Question 2 of 10/);
    // Another window advances the revision; this window's save reports it locally and offers a reload, never overwriting.
    const other=await repository.saveFirstInscriptionAnswer!(state.prompts[1].id,state.prompts[1].answers[2].id,state.revision);
    assert.ok(other.revision>state.revision);
    await choose(0);
    const alert=document.querySelector('[role="alert"]')!;assert.ok(alert);assert.match(alert.textContent!,/Reload and resume/);
    await click(button(/Reload and resume/));
    assert.equal(document.querySelector('[role="alert"]'),null);
    assert.equal(answerFor((await repository.firstInscription())!,state.prompts[1].id),state.prompts[1].answers[2].id,'the other window kept its answer');
  }finally{await act(async()=>root.unmount());}
});

test('an existing member who cannot yet browse is not offered the Chronicle before entering the season',async()=>{
  const repository=await previewRepository();let state=(await repository.firstInscription())!;
  for(const p of state.prompts)state=await repository.saveFirstInscriptionAnswer!(p.id,p.answers[0].id,state.revision);
  state=await repository.completeFirstInscription!(state.revision);
  const again=await repository.completeFirstInscription!(0);assert.deepEqual(again,state,'completion is idempotent');
  await assert.rejects(repository.saveFirstInscriptionAnswer!(state.prompts[0].id,state.prompts[0].answers[1].id,state.revision),/already complete/);
  const {root}=await setup();
  try{
    await act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial:{...state,status:'IN_PROGRESS',declaration:state.declaration},viewerName:'Aldric',hasHistory:false,canOpenChronicle:false,signOut:()=>{},onFinished:()=>{}})));
    await click(button(/Resume the inscription|Begin the inscription/));
    await click(button(/Seal the Inscription/));
    assert.ok(!button(/Open your Chronicle/));assert.match(document.body.textContent!,/Enter the season to open your Chronicle/);
  }finally{await act(async()=>root.unmount());}
});

test('a build without the feature never applies the ceremony, so no overlay is painted for any member',async()=>{
  const repository=await previewRepository(),off=new PreviewLeagueRepository({firstInscription:false});
  assert.equal(inscriptionApplies(repository,'ACTIVE',false),true);
  assert.equal(inscriptionApplies(repository,'ACTIVE',true),false,'not while loading');
  assert.equal(inscriptionApplies(repository,'UNLINKED',false),false);
  assert.equal(inscriptionApplies(off,'ACTIVE',false),false,'feature off: synchronously inapplicable');
  assert.equal(inscriptionApplies({firstInscription:async()=>null},'ACTIVE',false),false,'a repository without the capability read never applies');
  const {readFileSync}=await import('node:fs');
  const firebase=readFileSync(new URL('../src/data/FirebaseLeagueRepository.ts',import.meta.url),'utf8');
  assert.match(firebase,/firstInscriptionAvailable\(\)\{return this\.inscriptionEnabled\(\);\}/);
  assert.match(firebase,/inscriptionEnabled\(\)\{return import\.meta\.env\.VITE_AOF_FIRST_INSCRIPTION==='enabled';\}/);
});

test('choosing while a save is in flight keeps the controls enabled and focused, and the latest choice is saved',async()=>{
  const repository=await previewRepository(),initial=(await repository.firstInscription())!;
  const save=repository.saveFirstInscriptionAnswer.bind(repository);let release=()=>{};let held=true;
  repository.saveFirstInscriptionAnswer=async(p,a,r)=>{if(held){held=false;await new Promise<void>(done=>{release=done;});}return save(p,a,r);};
  const {root}=await setup();
  try{
    await act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial,viewerName:'Aldric',hasHistory:false,canOpenChronicle:false,signOut:()=>{},onFinished:()=>{}})));
    await click(button(/Begin the inscription/));
    const radios=[...document.querySelectorAll('.inscription-answers input')] as HTMLInputElement[];
    radios[0].focus();await choose(0);
    assert.equal(document.querySelector('fieldset')!.getAttribute('aria-busy'),'true');
    assert.equal(document.querySelector('fieldset')!.hasAttribute('disabled'),false,'a disabled fieldset would drop keyboard focus');
    radios[1].focus();await choose(1);
    assert.equal(radios[1].checked,true);assert.equal((button(/^Next$/) as HTMLButtonElement).disabled,true);
    await act(async()=>release());await act(async()=>{});
    const state=(await repository.firstInscription())!;
    assert.equal(answerFor(state,state.prompts[0].id),state.prompts[0].answers[1].id);
    assert.equal(document.activeElement,radios[1],'focus stays on the chosen answer');
    assert.equal((button(/^Next$/) as HTMLButtonElement).disabled,false);
  }finally{await act(async()=>root.unmount());}
});

test('every question has its map and four pictures, silent to a screen reader; the uncertain answer has words only',async()=>{
  const {hasScene,hasCard,default:Art}=await import('../src/ui/InscriptionArt');
  const repository=await previewRepository(),state=(await repository.firstInscription())!,{root}=await setup();
  try{
    for(const prompt of state.prompts){
      assert.ok(hasScene(prompt.id),prompt.id);
      for(const answer of prompt.answers)assert.equal(hasCard(answer.id),!answer.uncertain,answer.id);
      await act(async()=>root.render(React.createElement(React.Fragment,null,[prompt.id,...prompt.answers.map(a=>a.id)].map(id=>React.createElement(Art,{id,key:id})))));
      assert.equal(document.querySelectorAll('svg[aria-hidden="true"]').length,5);assert.doesNotMatch(document.body.innerHTML,/NaN|undefined/);
    }
    await act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial:state,viewerName:'Aldric',hasHistory:false,canOpenChronicle:false,signOut:()=>{},onFinished:()=>{}})));
    await click(button(/Begin the inscription/));
    const group=document.querySelector('[role="radiogroup"]')!;
    assert.equal(group.querySelectorAll('.inscription-card input[type=radio]').length,4);
    const uncertain=group.querySelector('.inscription-uncertain')!;assert.equal(uncertain.querySelector('svg'),null);assert.equal(uncertain.textContent,'It depends on the map.');
    assert.equal((uncertain.querySelector('input') as HTMLInputElement).disabled,false);
    for(const id of group.getAttribute('aria-describedby')!.split(' '))assert.ok(document.getElementById(id)?.textContent,id);
    assert.equal(document.getElementById('inscription-question')!.textContent,'What deserves your attention first?');
    await click(uncertain.querySelector('input')!);
    assert.ok(uncertain.classList.contains('selected'));assert.equal((button(/^Next$/) as HTMLButtonElement).disabled,false);
  }finally{await act(async()=>root.unmount());}
});

test('an unfinished older draft keeps its six plain questions in the new book',async()=>{
  const {firstInscriptionCatalogue}=await import('../../functions/src/engines/firstInscriptionCatalogue');
  const repository=await previewRepository(),state=(await repository.firstInscription())!,prompts=firstInscriptionCatalogue(),{root}=await setup();
  const older={...state,version:'AOF_FIRST_INSCRIPTION_V2',status:'IN_PROGRESS' as const,revision:1,prompts,answered:[{promptId:prompts[0].id,answerId:prompts[0].answers[1].id}],remaining:prompts.slice(1).map(p=>p.id)};
  try{
    await act(async()=>root.render(React.createElement(FirstInscriptionCeremony,{repository,initial:older,viewerName:'Aldric',hasHistory:false,canOpenChronicle:false,signOut:()=>{},onFinished:()=>{}})));
    assert.match(document.body.textContent!,/six short decisions/);await click(button(/Resume the inscription/));
    assert.match(document.querySelector('.inscription-count')!.textContent!,/Question 2 of 6/);
    assert.equal(document.getElementById('inscription-title')!.textContent,prompts[1].text);
    assert.equal(document.querySelectorAll('.inscription-answer').length,4);assert.equal(document.querySelector('.inscription-map,.inscription-card'),null);
  }finally{await act(async()=>root.unmount());}
});

test('words and deeds stand side by side in the own book only, dated, and not at all while nothing is established',async()=>{
  const {PlayerLivingHistory}=await import('../src/ui/PlayerLivingHistory');
  const note={axis:'CAUTIOUS_DARING',text:'Aldric spoke readily of venture; in the Battles since, some strategic works have often been set forward, beyond home ground.',throughMs:Date.UTC(2027,0,3,12)};
  for(const [book,laterPlay,shown] of [[true,[note],true],[false,[note],false],[true,[],false],[true,undefined,false]] as const){
    const repository={currentAuthUid:()=>'u',onAuthChange:()=>()=>{},myLivingHistory:async()=>({version:'AOF_LIVING_HISTORY_PLAYER_V1',ownerPlayerId:'p',
      selectedIdentityId:'RETAINER',identities:[{id:'RETAINER',name:'Retainer',affinityBand:null}],laterPlay,personality:{status:'VEILED'}})} as never;
    const {root}=await setup();
    try{
      await act(async()=>root.render(React.createElement(PlayerLivingHistory,{repository,ownerId:'p',book})));
      assert.equal(document.body.textContent!.includes(note.text+' Battles to 3 January 2027'),shown);
      assert.equal(/Words and deeds/.test(document.body.textContent!),shown);
    }finally{await act(async()=>root.unmount());}
  }
});

test('the legacy default never labels the Emperor a Retainer and an earned identity survives a title change',async()=>{
  const {PlayerLivingHistory}=await import('../src/ui/PlayerLivingHistory');
  const repository={currentAuthUid:()=>'u',onAuthChange:()=>()=>{},
    myLivingHistory:async()=>({version:'AOF_LIVING_HISTORY_PLAYER_V1',ownerPlayerId:'p',selectedIdentityId:'RETAINER',
      identities:[{id:'RETAINER',name:'Retainer',affinityBand:null},{id:'EAGLE_1',name:'Eagle',affinityBand:null}],
      personality:{status:'VEILED'}}),
    selectEarnedIdentity:async(id:string)=>({...await repository.myLivingHistory(),selectedIdentityId:id})};
  const {root}=await setup();
  const show=(emperor:boolean,book=false)=>act(async()=>root.render(React.createElement(PlayerLivingHistory,{repository:repository as never,ownerId:'p',book,emperor})));
  try{
    await show(true,true);
    assert.equal(document.querySelector('h3')?.textContent,'Emperor');
    await show(true);
    assert.equal(document.querySelector('h3'),null,'the profile already shows the title');
    await click(button(/Identity collection/));
    assert.doesNotMatch(document.body.textContent!,/Retainer/);
    await show(false);
    assert.equal(document.querySelector('h3')?.textContent,'Retainer');
    await click(button(/Eagle/));
    await show(true);
    assert.equal(document.querySelector('h3')?.textContent,'Eagle');
    await click(button(/Show title only/));
    assert.doesNotMatch(document.body.textContent!,/Retainer/);
  }finally{await act(async()=>root.unmount());}
});
