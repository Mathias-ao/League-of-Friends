import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {Swords} from 'lucide-react';
import {addSeen,announcementsSeenKey,readSeen,type Announcement} from '../src/domain/announcements';
import {Announcements,announcementText} from '../src/ui/Announcements';

const trophy:Announcement={kind:'TROPHY',id:'t1',surface:'players',trophy:'Fast Castle Trophy',holder:'Alaric',from:'Baldwin',record:'Castle Age at 15:42',matchId:'m'};
const verdict:Announcement={kind:'VERDICT',id:'v1',surface:'events',eventId:'e',title:'The Muster'};

async function stage(run:(tools:{show:(props?:Partial<Parameters<typeof Announcements>[0]>)=>Promise<void>;press:(label:RegExp)=>Promise<void>;title:()=>string|null;calls:string[];document:Document;storage:Storage})=>Promise<void>){
  const dom=new JSDOM('<button id="nav">Players</button><div id="app"></div>',{url:'http://localhost'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client'),document=dom.window.document,root=createRoot(document.getElementById('app')!),calls:string[]=[];
  const base={rows:[trophy,verdict],playerId:'you',open:true,openMatch:(id:string)=>{calls.push('match '+id);},openEvent:(id:string,tab?:string)=>{calls.push('event '+id+' '+tab);}};
  try{await run({calls,document,storage:dom.window.localStorage,
    show:props=>act(async()=>root.render(React.createElement(Announcements,{...base,...props}))),
    press:label=>act(async()=>{[...document.querySelectorAll('button')].find(b=>label.test(b.getAttribute('aria-label')??b.textContent!))!.click();}),
    title:()=>document.querySelector('dialog h2')?.textContent??null});
  }finally{await act(async()=>root.unmount());dom.window.close();}
}

test('one at a time, first on entering, and each once on this device',()=>stage(async({show,press,title,calls,document,storage})=>{
  const nav=document.getElementById('nav')!;nav.focus();
  await show({open:false});assert.equal(title(),null,'nothing opens over another window');
  await show();
  assert.equal(document.querySelectorAll('dialog').length,1);
  assert.equal(title(),'The Fast Castle Trophy changes hands');
  assert.match(document.querySelector('dialog')!.textContent!,/Alaric has taken it from Baldwin\.Castle Age at 15:42.*1 of 2/);
  assert.equal(document.activeElement,document.querySelector('dialog h2'),'read first, never answered by accident');
  assert.equal(document.getElementById(document.querySelector('dialog')!.getAttribute('aria-labelledby')!)!.textContent,title());
  await press(/See the Battle/);
  assert.deepEqual(calls,['match m']);
  assert.equal(title(),'The Imperial Verdict is given');assert.match(document.querySelector('dialog')!.textContent!,/2 of 2/);
  await press(/Close announcement/);
  assert.equal(title(),null);assert.equal(document.activeElement,nav);
  assert.deepEqual(readSeen(storage.getItem(announcementsSeenKey('you'))),['t1','v1']);
  await show({rows:[trophy,verdict,{...trophy,id:'t2',from:null}]});
  assert.equal(title(),'The Fast Castle Trophy is claimed','only the news');
}));

test('a corrected announcement closes by itself, and the Verdict opens in its Event',()=>stage(async({show,title,press,calls})=>{
  await show({rows:[trophy]});assert.ok(title());
  await show({rows:[]});assert.equal(title(),null);
  await show({rows:[verdict]});await press(/Witness the Verdict/);
  assert.deepEqual(calls,['event e roundoff']);
}));

test('one that waits for an answer comes back on the next visit, and stays open when the answer fails',()=>stage(async({show,press,title,document,storage})=>{
  let answer=false,asked=0;
  const waiting={...trophy,stays:true as const},text=()=>({icon:Swords,context:'For your eyes alone',title:'A challenge',body:'Will you?',
    main:{label:'Accept',run:async()=>{asked++;return answer;}},other:{label:'Not now'}});
  await show({rows:[waiting],text});
  await press(/Accept/);
  assert.equal(title(),'A challenge');assert.match(document.querySelector('[role=alert]')!.textContent!,/did not arrive/);
  answer=true;await press(/Accept/);
  assert.equal(asked,2);assert.equal(title(),null);
  assert.equal(storage.getItem(announcementsSeenKey('you')),null,'the server decides when it ends');
}));

test('the memory survives damage and stays small; the words follow the facts',()=>{
  for(const raw of [null,'x','{}','[1]'])assert.deepEqual(readSeen(raw),[]);
  let raw:string|null=null;for(let i=0;i<310;i++)raw=addSeen(raw,'n'+i);
  assert.equal(readSeen(raw).length,300);assert.equal(readSeen(addSeen(raw,'n309')).length,300);
  const words={openEvent:()=>{},openMatch:()=>{}};
  assert.equal(announcementText({...trophy,matchId:null},words).other,undefined);
  assert.match(JSON.stringify(announcementText(verdict,words).body),/has concluded/);
});

const queued=[verdict,{...verdict,id:'v2',eventId:'second',title:'Duel II · Arabia'}] as Announcement[];
test('select the second Verdict directly and return to Events without consuming the first',()=>stage(async({show,press,title,calls,document,storage})=>{
  const nav=document.getElementById('nav')!;nav.focus();
  await show({rows:queued});assert.equal(title(),'Choose an Event');
  await press(/Duel II/);
  assert.deepEqual(calls,['event second roundoff']);
  assert.deepEqual(readSeen(storage.getItem(announcementsSeenKey('you'))),['v2']);
  await show({rows:queued,open:false});await show({rows:queued});
  assert.equal(title(),null);assert.equal(document.activeElement,nav);
  await show({rows:queued,key:'another-visit'} as never);
  assert.equal(title(),'The Imperial Verdict is given');await press(/Witness the Verdict/);
  assert.deepEqual(calls,['event second roundoff','event e roundoff']);
}));
for(const label of [/Later/,/Close announcement/])test('defer all queued Verdicts with '+label,()=>stage(async({show,press,title,calls,document,storage})=>{
  const nav=document.getElementById('nav')!;nav.focus();
  await show({rows:queued});await press(label);assert.equal(document.activeElement,nav);
  assert.equal(title(),null);assert.deepEqual(calls,[]);assert.equal(storage.getItem(announcementsSeenKey('you')),null);
}));
