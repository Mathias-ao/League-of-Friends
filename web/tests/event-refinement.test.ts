import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {EventTreasury} from '../src/ui/EventTreasury';
import {Formation} from '../src/ui/EventField';
import {Gallery,ImperialVerdict} from '../src/ui/ImperialVerdict';
import {defaultEventGame} from '../src/domain/eventAdministration';
import type {EventHonour,MatchRecord} from '../src/domain/league';

function formation(format:string,mode:string|null=null,match?:MatchRecord){
 const gameConfig=defaultEventGame();
 gameConfig.victory.customRuleCode=mode;
 const event={eventId:'spring',title:'Spring',startsAt:null,status:'PUBLISHED',competitionStyle:format,maxParticipants:8,gameConfig};
 return new JSDOM(renderToStaticMarkup(React.createElement(Formation,{event,viewer:'p',match}))).window.document;
}
test('fixed team formats show only configured vacancies before assignment',()=>{
 for(const [i,format] of ['ONE_V_ONE','TWO_V_TWO','THREE_V_THREE','FOUR_V_FOUR'].entries()){
   const doc=formation(format);
   assert.deepEqual([...doc.querySelectorAll('.field-side')].map(side=>side.querySelectorAll('.empty-seat').length),[i+1,i+1]);
   assert.equal(doc.querySelectorAll('.round-table-banner').length,0);
   assert.ok(doc.querySelector('.lucide-swords'));
 }
 assert.ok(formation('ONE_V_ONE','REGICIDE').querySelector('.lucide-crown'));
 assert.ok(formation('FOUR_V_FOUR','KING_OF_THE_HILL').querySelector('.monument'));
 assert.equal(formation('BIG_TEAM').querySelectorAll('.empty-seat').length,0);
});

test('FFA capacity gives way to published individuals without alliances',()=>{
 assert.equal(formation('FFA').querySelectorAll('.empty-seat').length,8);
 const participants=['Archer','Baron','Captain'].map(steamName=>({steamName,playerId:steamName,team:1}));
 const doc=formation('FFA',null,{matchId:'m',format:'FFA',status:'READY',participants});
 assert.equal(doc.querySelectorAll('.field-circle .round-table-banner').length,3);
 assert.equal(doc.querySelectorAll('.empty-seat,.field-side').length,0);
});

test('unavailable gallery, confirmed absence and a minimal sealed proclamation remain distinct',()=>{
 assert.equal(renderToStaticMarkup(React.createElement(Gallery)),'');
 assert.equal(renderToStaticMarkup(React.createElement(Gallery,{entries:[]})),'');
 const entry={art:'seal' as const,recipient:'Archer',other:'Baron',type:'Hostility',tier:4,evidence:'private source'};
 const html=renderToStaticMarkup(React.createElement(Gallery,{entries:[entry]}));
 assert.match(html,/The deeds of Archer have set something greater in motion/);
 assert.doesNotMatch(html,/Baron|Hostility|tier|private source|relationship|direction/i);
});

test('the Verdict frames honours by weight and leaves the section away without one',()=>{
 const honour=(kind:EventHonour['kind'],name:string,rank:number|null=null,matchIds=['m'])=>({kind,name,rank,matchIds,playerId:'a',description:'About '+name});
 const show=(honours?:EventHonour[])=>new JSDOM(renderToStaticMarkup(React.createElement(ImperialVerdict,{roundoff:{revision:1,points:[],honours},rows:[],viewer:'a',
   players:new Map([['a',{playerId:'a',steamName:'Aldric'}]]),final:true,status:'Final',leaders:[],battles:[],openMatch:()=>{},suspended:false}))).window.document;
 assert.equal(show().querySelector('.verdict-honours'),null);
 const doc=show([honour('HIGH_DISTINCTION','Seal',null,['m','n']),honour('TROPHY','Fast Castle Trophy'),honour('RARE','Rare one'),...Array.from({length:8},(_,i)=>honour('DISTINCTION','Rank '+i,2))]);
 const text=(selector:string)=>[...doc.querySelectorAll(selector)].map(node=>node.textContent);
 assert.deepEqual(text('.great strong'),['Seal ×2']);assert.deepEqual(text('.middle strong'),['Fast Castle Trophy','Rare one']);
 assert.match(text('.middle figure')[1]!,/Aldric.*About Rare one/);
 assert.equal(doc.querySelectorAll('.verdict-ranks>div>ul>li').length,6);assert.equal(text('.verdict-ranks summary')[0],'2 more');
});

test('unverified finishing places are Pending in the Gold breakdown, never zero or earned',()=>{
 const render=(placementPending?:string[])=>renderToStaticMarkup(React.createElement(EventTreasury,{ready:true,
   treasury:{total:5,entries:[{component:'WARMUP_COMPLETION' as const,matchId:'a',amount:5}],placementPending}}));
 assert.match(render(['a']),/Gold for finishing places is pending/);
 assert.doesNotMatch(render(['a']),/finishing place<|0 Gold/);
 assert.doesNotMatch(render(),/pending/);
 const paid=renderToStaticMarkup(React.createElement(EventTreasury,{ready:true,
   treasury:{total:35,entries:[{component:'MAIN_PLACEMENT' as const,matchId:'a',amount:35}]}}));
 assert.match(paid,/Main Battle finishing place/);
});

test('Gold never infers punching up from challenge completion or victory amounts',()=>{
 const treasury={total:22,entries:[
   {component:'WARMUP_CHALLENGE_COMPLETION' as const,matchId:'a',amount:2},
   {component:'WARMUP_VICTORY' as const,matchId:'b',amount:20}
 ]};
 const render=(illustratedPunchUp?:string)=>renderToStaticMarkup(React.createElement(EventTreasury,{treasury,ready:true,illustratedPunchUp}));
 assert.match(render(),/Warmup challenge completion/);
 assert.doesNotMatch(render(),/punching up/);
 assert.doesNotMatch(render('a'),/punching up/);
 assert.match(render('b'),/Warmup victory · punching up/);
});
