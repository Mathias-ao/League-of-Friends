import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueRepository,type LeagueSnapshot} from '../src/domain/league';
import {numeral,type PastSeason,type SeasonHonours} from '../src/domain/pastSeasons';
import {SeasonView} from '../src/ui/Views';
import {eventTiles} from '../src/ui/EventGallery';
import {picturePlan} from '../src/domain/eventPicture';
import {EventTileEditor,type TileValues} from '../src/ui/EventTileEditor';
import {victoryWorth} from '../src/ui/SeasonStanding';

const row=(playerId:string,rank:number,leaguePoints:number)=>({playerId,rank,steamName:playerId.toUpperCase(),leaguePoints,mainEventWins:2,warmupWins:1,wins:3,losses:1});
const past=(number:number,name:string,champions:string[],more:Partial<PastSeason>={}):PastSeason=>({seasonId:'S'+number,number,name,closedAt:'2026-02-20T12:00:00Z',mainEventsPlayed:9,plannedMainEvents:9,
  championPlayerIds:champions,standings:[row('ada',1,9),row('bo',champions.length>1?1:2,champions.length>1?9:4)],emperor:row('eve',0,5),correction:null,beingCorrected:false,...more});
async function show(snapshot:Partial<LeagueSnapshot>,repository:Partial<LeagueRepository>,archiveShown=true){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const root=createRoot(dom.window.document.getElementById('app')!),opened:string[]=[];let administered=0;
  const props={archiveShown,repository:repository as LeagueRepository,snapshot:{...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'bo',steamName:'BO',role:'PLAYER'},...snapshot} as LeagueSnapshot,preview:false,busy:false,
    openEvent:()=>{},openMatch:(id:string)=>opened.push('match '+id),openPlayer:(id:string)=>opened.push(id),act:async()=>true,enter:()=>{},navigate:()=>{},onRules:()=>{},onAdminister:()=>{administered++;}};
  await act(async()=>root.render(React.createElement(SeasonView,props)));
  const document=dom.window.document,press=async(match:RegExp)=>{const button=[...document.querySelectorAll('button')].find(entry=>match.test(entry.textContent!));assert.ok(button,String(match));await act(async()=>button.click());};
  return {document,text:()=>document.body.textContent!,press,opened,administered:()=>administered,close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}

test('the break names the Champion, keeps the standings when the honours fail, and lets a player look back',async()=>{
  const reads:string[]=[];let fail=true;
  const honours=async(seasonId:string):Promise<SeasonHonours>=>{reads.push(seasonId);if(fail)throw Error('offline');
    return {seasonId,settling:false,trophies:[{name:'Fast Castle',holder:'ADA',record:'Castle Age at 15:42'}],records:[{code:'c',name:'Fastest Castle Age',tab:'x',unit:'seconds',value:942,holders:[{playerId:'ada',name:'ADA',matchId:'m1'}]}]};};
  const page=await show({pastSeasons:[past(2,'The Second',['ada','bo'],{correction:{championChanged:true,standingsChanged:true}}),past(1,'The First',['ada'])]},{mode:'live',seasonHonours:honours});
  assert.match(page.text(),/Between two Seasons/);assert.match(page.text(),/ADA · BO\s*Champions of The Second/);
  assert.match(page.text(),/A correction changed the Champion and the standings/);
  assert.match(page.text(),/could not be loaded/);assert.equal(page.document.querySelectorAll('.archive-ledger tbody tr').length,2);
  assert.doesNotMatch(page.text(),/Season administration|relationship|rivalry|bond|hostility|grand opening/i);
  fail=false;await page.press(/^Retry$/);
  assert.match(page.text(),/Fast Castle Trophy.*Castle Age at 15:42/);assert.doesNotMatch(page.text(),/wonder/i);
  await page.press(/Champion of The First$/);
  assert.match(page.document.querySelector('.archive-bar')!.textContent!,/^Season I9 of 9/);assert.doesNotMatch(page.text(),/A correction changed/);
  assert.deepEqual(reads,['S2','S2','S1']);
  await page.press(/^15:42$/);await page.press(/EVE3–1/);assert.deepEqual(page.opened,['match m1','eve']);
  await page.close();
});

test('the Emperor reaches the administration from the break, also before the first Season',async()=>{
  const page=await show({viewer:{playerId:'eve',steamName:'EVE',role:'ADMIN'} as never,pastSeasons:[]},{mode:'live'});
  assert.match(page.text(),/The next Season is being prepared/);assert.doesNotMatch(page.text(),/carry over/);
  await page.press(/Season administration/);assert.equal(page.administered(),1);
  await page.close();
});

test('each Event has one tile up to the planned number, and what is not planned stays undisclosed',()=>{
  assert.deepEqual([1,4,9,14,49].map(numeral),['I','IV','IX','XIV','XLIX']);
  const event=(eventId:string,status:string,title=eventId)=>({eventId,status,title,startsAt:null});
  const snapshot={...emptySnapshot(),season:{seasonId:'s2',name:'The Second',status:'ACTIVE'},seasonPlan:{number:2,plannedMainEvents:5},
    events:[event('a','COMPLETED'),event('x','CANCELLED'),event('b','PUBLISHED'),{...event('c','PUBLISHED'),artworkUrl:'https://example.test/c.jpg'}]} as unknown as LeagueSnapshot;
  assert.deepEqual(eventTiles(snapshot,'b').map(tile=>[tile.title,tile.state,tile.art]),
    [['a','concluded',null],['b','next',null],['c','announced','https://example.test/c.jpg'],['','undisclosed',null],['','undisclosed',null]]);
  // A tease shows what the Emperor chose: the icon, and the title only with it. A draft shows its picture to nobody.
  const teased=eventTiles({...snapshot,teasers:[{icon:'flame',title:null},{icon:'moon',title:'All Hallows'}],events:[{...event('d','DRAFT'),artworkUrl:'https://example.test/d.jpg'}]} as unknown as LeagueSnapshot,undefined);
  assert.deepEqual(teased.slice(0,3).map(tile=>[tile.state,tile.icon,tile.title,tile.art]),[['draft','shield','d',null],['teased','flame','',null],['teased','moon','All Hallows',null]]);
  // Season I has no names of its own either, and the planned number is no limit.
  const first=eventTiles({...snapshot,seasonPlan:{number:1,plannedMainEvents:3}} as unknown as LeagueSnapshot,'b');
  assert.deepEqual(first.map(tile=>tile.title),['a','b','c']);
  assert.deepEqual(eventTiles({...snapshot,seasonPlan:{number:1,plannedMainEvents:2},events:[]} as unknown as LeagueSnapshot,undefined).map(tile=>[tile.state,tile.title]),[['undisclosed',''],['undisclosed','']]);
});

test('a victory is worth what the Event stores, and a shared pool promises nothing',()=>{
  const worth=(competitionStyle:string,modelVersion:unknown,diplomacyEnabled=false)=>victoryWorth({competitionStyle,scoringRules:{modelVersion,diplomacyEnabled}});
  assert.equal(worth('FOUR_V_FOUR','AOF_SEASON_POINTS_V2'),10);assert.equal(worth('FFA','AOF_SEASON_POINTS_V1'),10);assert.equal(worth('FFA','AOF_SEASON_POINTS_V2'),13);
  assert.equal(worth('FFA','AOF_SEASON_POINTS_V2',true),null);assert.equal(worth('FFA','UNKNOWN'),null);assert.equal(victoryWorth(undefined),null);
});

const ladder=[{...row('ada',1,9)},{...row('bo',2,6)},{...row('cy',3,6),mainEventWins:1},{...row('di',4,2)},{...row('ed',5,2),mainEventWins:0}];
const running={season:{seasonId:'s2',name:'The Second',status:'ACTIVE'},seasonPlan:{number:2,plannedMainEvents:9},enteredSeason:true,standings:ladder,emperor:row('eve',0,5),
  events:[{eventId:'n',title:'The Ford',status:'PUBLISHED',startsAt:'2099-01-01T00:00:00Z',competitionStyle:'ONE_V_ONE',scoringRules:{modelVersion:'AOF_SEASON_POINTS_V2'}}]} as unknown as Partial<LeagueSnapshot>;

test('the Emperor hangs above the ranking, the first three carry their medals, and the viewer reads the way up',async()=>{
  const page=await show(running,{mode:'live'}),way=()=>page.document.querySelector('.standing-way')!.textContent!;
  assert.deepEqual([...page.document.querySelectorAll('.season-ladder tbody tr')].map(entry=>entry.className),['place-1','place-2 mine','place-3','','']);
  assert.match(page.document.querySelector('.emperor-banner')!.textContent!,/EVE.*3–1/);assert.equal(page.document.querySelector('.season-ladder .emperor-banner'),null);
  assert.match(way(),/^3 points to ADAVictory in The Ford brings 10 points$/);
  assert.deepEqual([...page.document.querySelectorAll('.season-ladder tbody tr')].map(entry=>entry.querySelector('td')!.textContent),['I1','II2','III3','4','5']);
  // Wins are named where they decided a tie.
  assert.match(page.document.querySelector('.season-ladder')!.textContent!,/DI2 Main Event wins, 1 Warmup wins/);
  assert.equal(page.document.querySelector('.rank-movement'),null,'no movement without the earlier rank');
  assert.equal((page.text().match(/EVE/g)??[]).length,1);await page.close();
  const before=[2,1,3,null,5],moved=await show({...running,standings:ladder.map((entry,i)=>({...entry,rankBefore:before[i]}))},{mode:'live'});
  assert.deepEqual([...moved.document.querySelectorAll('.season-ladder tbody tr')].map(entry=>entry.querySelector('.rank-movement')?.textContent!.trim()??null),
    ['I up 1 since the last Event','I down 1 since the last Event','unchanged since the last Event',null,'unchanged since the last Event']);await moved.close();
  const leader=await show({...running,viewer:{playerId:'ada',steamName:'ADA'} as never},{mode:'live'});
  assert.match(leader.document.querySelector('.standing-way')!.textContent!,/^You lead, 3 points ahead of BO/);await leader.close();
  const fresh=await show({...running,standings:ladder.map(entry=>({...entry,rank:1,leaguePoints:0}))},{mode:'live'});
  assert.equal(fresh.document.querySelector('[class*=place-]'),null,'no medal without points');assert.equal(fresh.document.querySelector('.standing-way'),null);assert.equal(fresh.document.querySelectorAll('.season-ladder tbody tr').length,5);await fresh.close();
});

test('past Seasons and the page of the break wait for one switch',async()=>{
  const seasons=[past(1,'The First',['ada'])],hidden=await show({...running,pastSeasons:seasons},{mode:'live'},false);
  assert.doesNotMatch(hidden.text(),/Past Seasons|The First/);await hidden.close();
  const quiet=await show({pastSeasons:seasons},{mode:'live',seasonHonours:async()=>{throw Error('not read');}},false);
  assert.match(quiet.text(),/The next Season is being prepared/);assert.doesNotMatch(quiet.text(),/ADA|The First|Trophies/);await quiet.close();
  const shown=await show({...running,pastSeasons:seasons},{mode:'live'});
  assert.equal(shown.document.querySelector('.archive-bar'),null,'closed until one is chosen');
  await shown.press(/Champion of The First$/);assert.ok(shown.document.querySelector('.archive-bar'));await shown.close();
});

test('the Emperor chooses and uploads the pictures, the icon and what a draft gives away',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const document=dom.window.document,root=createRoot(document.getElementById('app')!);let tile:TileValues={artworkUrl:null,bannerUrl:null,tileIcon:null,teaser:'HIDDEN'};
  const sent:unknown[]=[];let refuse=true;
  const draw=()=>act(async()=>root.render(React.createElement(EventTileEditor,{title:'The Ford',tile,onChange:change=>{tile=change(tile);},
    prepare:async(kind,file)=>{if(refuse)throw Error('The banner must be 16:9.');return kind+':'+file.name;},upload:async(kind,data)=>{sent.push([kind,data]);return {url:'https://own/'+kind};}})));
  const pick=async(index:number,value:string)=>{const select=document.querySelectorAll('select')[index];await act(async()=>{
    Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype,'value')!.set!.call(select,value);select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});await draw();};
  const choose=async()=>{const input=document.querySelector<HTMLInputElement>('[aria-label="Upload a banner"]')!;
    Object.defineProperty(input,'files',{configurable:true,value:[new dom.window.File(['x'],'ford.png')]});Object.defineProperty(input,'value',{configurable:true,writable:true,value:''});
    await act(async()=>{input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});await draw();};
  await draw();
  await act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="moon"]')!.click());await draw();
  await pick(2,'ICON');await pick(0,'/artwork/season-fiefdom.png');
  await choose();assert.match(document.querySelector('[role=alert]')!.textContent!,/must be 16:9/);assert.deepEqual([tile.bannerUrl,sent.length],[null,0]);
  refuse=false;await choose();
  assert.deepEqual(tile,{artworkUrl:'/artwork/season-fiefdom.png',bannerUrl:'https://own/banner',tileIcon:'moon',teaser:'ICON'});
  assert.deepEqual(sent,[['banner','banner:ford.png']]);assert.equal(document.querySelector('[role=alert]'),null);
  await act(async()=>root.unmount());dom.window.close();
});

test('a picture is cut to its exact proportions, never enlarged, and refused with the reason',()=>{
  const png={type:'image/png',size:1000},plan=(kind:'tile'|'banner',width:number,height:number,file=png)=>picturePlan(kind,file,width,height);
  assert.deepEqual(plan('tile',1024,1024),{x:0,y:0,cutWidth:1024,cutHeight:1024,width:1024,height:1024});
  assert.deepEqual(plan('tile',2048,2048).width,1024);
  assert.deepEqual(plan('banner',3840,2160),{x:0,y:0,cutWidth:3840,cutHeight:2160,width:1920,height:1080});
  // Common sizes of picture generators, close to 16:9.
  assert.deepEqual(plan('banner',1344,768),{x:0,y:6,cutWidth:1344,cutHeight:756,width:1344,height:756});
  assert.deepEqual(plan('banner',1408,768),{x:21,y:0,cutWidth:1365,cutHeight:768,width:1365,height:768});
  assert.throws(()=>plan('banner',1536,1024),/must be 16:9\. This picture is 1536 × 1024/);assert.throws(()=>plan('tile',1920,1080),/must be 1:1/);
  assert.throws(()=>plan('tile',800,800),/at least 1024 × 1024/);assert.throws(()=>plan('banner',1024,576),/at least 1280 × 720/);
  assert.throws(()=>plan('tile',1024,1024,{type:'image/gif',size:1}),/PNG, JPEG or WebP/);assert.throws(()=>plan('tile',1024,1024,{type:'image/png',size:21*1024*1024}),/20 MB/);
});
