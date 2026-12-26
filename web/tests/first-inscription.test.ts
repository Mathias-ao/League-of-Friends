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
const choose=(index:number)=>click(document.querySelectorAll('.inscription-answer input')[index]);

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
    assert.match(document.body.textContent!,/asks ten short questions/);
    await click(button(/Begin the inscription/));
    assert.match(document.querySelector('fieldset')!.textContent!,/Before the First Sword Is Drawn.*What deserves your attention first\?/s);
    for(let i=0;i<10;i++){
      assert.match(document.querySelector('.inscription-slab .eyebrow')!.textContent!,new RegExp('QUESTION '+(i+1)+' OF 10'));
      assert.ok(document.querySelector('fieldset [role="radiogroup"]'),'accessible radio group');
      assert.equal((button(/Next question|Review the inscription/) as HTMLButtonElement).disabled,true,'one answer is required');
      await choose(i%5);
      assert.equal((button(/Next question|Review the inscription/) as HTMLButtonElement).disabled,false);
      await click(button(/Next question|Review the inscription/));
    }
    assert.match(document.body.textContent!,/Your words, as they will be written/);
    await click(document.querySelector('.inscription-review button'));
    assert.match(document.querySelector('.inscription-slab .eyebrow')!.textContent!,/QUESTION 1 OF 10/,'an answer can be changed before sealing');
    await click(button(/Review the inscription|Next question/));
    for(let i=1;i<10;i++)await click(button(/Next question|Review the inscription/));
    await click(button(/Seal the inscription/));
    assert.match(document.body.textContent!,/THE INSCRIPTION IS SEALED/i);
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
    assert.match(document.querySelector('.inscription-slab .eyebrow')!.textContent!,/QUESTION 2 OF 10/);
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
    await click(button(/Seal the inscription/));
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
    const radios=[...document.querySelectorAll('.inscription-answer input')] as HTMLInputElement[];
    radios[0].focus();await choose(0);
    assert.equal(document.querySelector('fieldset')!.getAttribute('aria-busy'),'true');
    assert.equal(document.querySelector('fieldset')!.hasAttribute('disabled'),false,'a disabled fieldset would drop keyboard focus');
    radios[1].focus();await choose(1);
    assert.equal(radios[1].checked,true);assert.equal((button(/Next question/) as HTMLButtonElement).disabled,true);
    await act(async()=>release());await act(async()=>{});
    const state=(await repository.firstInscription())!;
    assert.equal(answerFor(state,state.prompts[0].id),state.prompts[0].answers[1].id);
    assert.equal(document.activeElement,radios[1],'focus stays on the chosen answer');
    assert.equal((button(/Next question/) as HTMLButtonElement).disabled,false);
  }finally{await act(async()=>root.unmount());}
});
