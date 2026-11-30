import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {BattleResultHeading} from '../src/ui/BattleDetails';
import {BattleResultConfirmation} from '../src/ui/BattleResultConfirmation';
import type {LeagueRepository,MatchDetail} from '../src/domain/league';

const players=[{playerId:'one',steamName:'Hawk',team:1},{playerId:'two',steamName:'Lark',team:2}];
const official:MatchDetail={match:{matchId:'m',format:'ONE_V_ONE',status:'COMPLETED',participants:players,
  officialWinningPlayerIds:['one'],scoringState:'PENDING',scoringAct:'MAIN'},
  games:[],viewer:{playerId:'one',isParticipant:true}};

test('accepted winner is prominent while Season points are pending',()=>{
  const html=renderToStaticMarkup(createElement(BattleResultHeading,{data:official}));
  assert.match(html,/OFFICIAL BATTLE RESULT/);
  assert.match(html,/<h3>Hawk wins<\/h3>/);
  assert.match(html,/Season points are being calculated/);
  const disputed={...official,match:{...official.match,status:'DISPUTED'}};
  const disputedHtml=renderToStaticMarkup(createElement(BattleResultHeading,{data:disputed}));
  assert.doesNotMatch(disputedHtml,/Hawk wins/);
  assert.match(disputedHtml,/Result under review/);
});

test('ordinary undefined outcome exposes a manual report affordance only for a Special participant',()=>{
  const game={gameId:'G1',gameNumber:1,status:'READY',players,result:null,resultDisputeOpen:false};
  const repository={submitGameResult:async()=>({submissionId:'one'})} as LeagueRepository;
  const special:MatchDetail={...official,match:{...official.match,status:'READY',warmupMode:'SPECIAL'},games:[game]};
  const render=(data:MatchDetail)=>renderToStaticMarkup(createElement(BattleResultConfirmation,
    {data,game,repository,onUpdated:()=>{}}));
  assert.match(render(special),/Report played result/);
  assert.equal(render({...special,match:{...special.match,warmupMode:'RIGID'}}),'');
  assert.equal(render({...special,viewer:{...special.viewer,isParticipant:false}}),'');
});
