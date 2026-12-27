import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SeasonView,EventsView,BattlesView,PlayersView,StatisticsView,EventDialog,MatchDialog,ProfileDialog} from '../src/ui/Views';
import {WarRoomView} from '../src/ui/WarRoom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';

test('all six sections and three detail surfaces render representative player data',async()=>{
  const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('D’Karius','','K7M4Q9');
  const snapshot=await repository.load();
  const props={repository,snapshot,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},act:async()=>true,enter:()=>{},navigate:()=>{}};
  const nodes=[
    React.createElement(SeasonView,{...props,onRules:()=>{}}),
    React.createElement(EventsView,props),React.createElement(BattlesView,props),
    React.createElement(PlayersView,{snapshot,profile:()=>null}),React.createElement(WarRoomView,props),React.createElement(StatisticsView)
  ];
  for(const node of nodes)assert.ok(renderToStaticMarkup(node).length>100);
  assert.match(renderToStaticMarkup(React.createElement(EventDialog,{...props,data:await repository.event('E001'),onUpdated:()=>{}})),/Call to Arms/);
  assert.match(renderToStaticMarkup(React.createElement(MatchDialog,{...props,data:await repository.match('sample-duel'),onUpdated:()=>{}})),/Dispute result/);
  assert.match(renderToStaticMarkup(React.createElement(ProfileDialog,{...props,data:await repository.player('sample-you')})),/Selected Distinctions/);
});


test('completed draft recovery is visible only to administrators',async()=>{
  const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('D’Karius','','K7M4Q9');
  const snapshot=await repository.load();
  const players=[
    {playerId:'p1',steamName:'Player One',team:1,slot:1,civilization:'FRANKS'},
    {playerId:'p2',steamName:'Player Two',team:2,slot:2,civilization:'BRITONS'}
  ];
  const detail:any={
    match:{matchId:'draft-match',format:'ONE_V_ONE',status:'READY',participants:players},
    viewer:{playerId:'p1',isParticipant:true},
    games:[{
      gameId:'G1',gameNumber:1,status:'READY',players,draftRequired:true,result:null,resultDisputeOpen:false,
      draft:{
        draftId:'G1',ruleVersion:'AOF_CIV_DRAFT_V1',status:'COMPLETED',revision:1,stateVersion:3,gameNumber:1,
        turnOrder:'TEAM_INTERLEAVED',reusePolicy:'RESET_EACH_GAME',uniqueWithinGame:true,
        pool:['FRANKS','BRITONS'],available:[],viewerAvailable:[],currentTurnIndex:null,viewerCanPick:false,
        turns:[
          {index:0,playerId:'p1',team:1,slot:1,status:'COMPLETED',civilization:'FRANKS'},
          {index:1,playerId:'p2',team:2,slot:2,status:'COMPLETED',civilization:'BRITONS'}
        ],
        selections:[
          {turnIndex:0,playerId:'p1',team:1,civilization:'FRANKS'},
          {turnIndex:1,playerId:'p2',team:2,civilization:'BRITONS'}
        ]
      }
    }]
  };
  const baseProps={repository,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},act:async()=>true,enter:()=>{},navigate:()=>{},onUpdated:()=>{}};
  const adminSnapshot={...snapshot,viewer:{...snapshot.viewer!,role:'ADMIN' as const}};
  const playerSnapshot={...snapshot,viewer:{...snapshot.viewer!,role:'PLAYER' as const}};
  const adminMarkup=renderToStaticMarkup(React.createElement(MatchDialog,{...baseProps,snapshot:adminSnapshot,data:detail}));
  const playerMarkup=renderToStaticMarkup(React.createElement(MatchDialog,{...baseProps,snapshot:playerSnapshot,data:detail}));
  assert.ok(adminMarkup.includes('battle-crown'));
  assert.ok(!playerMarkup.includes('battle-crown'));
  assert.ok(!adminMarkup.includes('Reset / reroll draft'),'closed council does not mount privileged forms');
  assert.ok(!playerMarkup.includes('Reset / reroll draft'));
});

test('profile public rendering omits historical Steam aliases even from a legacy payload',async()=>{
  const repository=new PreviewLeagueRepository();await repository.signIn();
  const snapshot=await repository.load(),data=await repository.player('sample-you');
  data.player.nicknames=['Private historical Steam persona'];
  const html=renderToStaticMarkup(React.createElement(ProfileDialog,{repository,snapshot,data,preview:true} as any));
  assert.ok(html.includes(data.player.steamName));assert.doesNotMatch(html,/Private historical Steam persona|Earlier Steam names/);
});

test('announced Season Points read the settlement amounts for every scoring Battle',async()=>{
  const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('D’Karius','','K7M4Q9');
  const snapshot=await repository.load(),duel=await repository.match('sample-duel');
  const props={repository,snapshot,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},act:async()=>true,enter:()=>{},navigate:()=>{},onUpdated:()=>{}};
  const text=(node:React.ReactElement)=>renderToStaticMarkup(node).replace(/<[^>]+>/g,'').replaceAll('&#x27;',"'");
  const announced=(scoringAct:string,format:string,diplomacyEnabled:boolean|null,extra={},rules={})=>text(React.createElement(MatchDialog,{...props,data:{...duel,
    match:{...duel.match,...extra,format,scoringAct,scoringRules:{modelVersion:'AOF_SEASON_POINTS_V1',diplomacyEnabled,...rules}}} as never}));
  assert.ok(announced('WARMUP','ONE_V_ONE',false).includes('SEASON POINTS1 for participation · +2 for victory'));
  assert.ok(announced('WARMUP','ONE_V_ONE',false,{opponentKind:'AI'}).includes('1 for participation; no victory bonus'));
  assert.ok(announced('MAIN','TWO_V_TWO',null).includes('4 for participation · +6 for victory · +2 for eligible winners against the Emperor'));
  assert.ok(announced('MAIN','FFA',true).includes('4 for participation · 6 victory points shared equally by the official winners · +2 for eligible winners against the Emperor'));
  const second={modelVersion:'AOF_SEASON_POINTS_V2'};
  assert.ok(announced('MAIN','FFA',false).includes('4 for participation · +6 for victory'));
  assert.ok(announced('MAIN','FFA',false,{},second).includes('4 for participation · +9 for victory · +2 for eligible winners against the Emperor'));
  assert.ok(announced('MAIN','FFA',true,{},second).includes('4 for participation · 9 victory points shared equally by the official winners'));
  for(const act of ['MAIN','WARMUP'])assert.equal(announced(act,'ONE_V_ONE',false,{},second),announced(act,'ONE_V_ONE',false));
  assert.ok(!announced('MAIN','FFA',false,{},{modelVersion:'UNKNOWN'}).includes('Season Points ·'),'an unknown version announces no amounts');
  assert.ok(announced('MAIN','FFA',false).includes('Second: +2 with at least 3 starters. Third: +1 with at least 5 starters. Placements require verified results.'));
});
