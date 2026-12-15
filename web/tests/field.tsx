import React from 'react';
import {EXPERIENCE_VERSION} from '../src/domain/statistics';
import {createRoot} from 'react-dom/client';
import '@fontsource/cinzel/600';
import '@fontsource/inter/400.css';
import '../src/styles.css';
import '../src/stone-shell.css';
import '../src/stone-content.css';
import '../src/battle-details.css';
import '../src/ruby-scrollbar.css';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {defaultEventGame} from '../src/domain/eventAdministration';
import {BattleDetails} from '../src/ui/BattleDetails';
import {Modal} from '../src/ui/Primitives';
import {Decoration} from '../src/ui/VerdictArt';
import '../src/ui/ImperialVerdict.css';

async function witness(){
 const state=new URLSearchParams(location.search).get('state');
 const repository=new PreviewLeagueRepository();
 await repository.signIn();await repository.requestMembership('Arthur','','K7M4Q9');
 const snapshot=await repository.load(),data=await repository.match(state==='team'?'sample-team':'sample-duel');
 data.viewer.isParticipant=true;
 data.viewer.playerId=data.games[0].players[1].playerId;
 data.viewer.battleGold=[{matchId:data.match.matchId,component:'MATCH_COMPLETION',amount:10}];
 snapshot.viewer!.role=state==='admin'||state==='binding'?'ADMIN':'PLAYER';
 const game=data.games[0];
 Object.assign(data.match,{eventId:snapshot.events[0].eventId,scoringAct:'MAIN',scoringRules:{modelVersion:'AOF_SEASON_POINTS_V1'}});
 game.gameConfig=defaultEventGame();
 if(state==='team'){
   const load=repository.statisticsExperience.bind(repository);
   repository.statisticsExperience=async scope=>({...await load(scope),reckoning:[{
     method:'RECKONING_VICTIM_TESTIMONY_V1',matchId:data.match.matchId,coverage:'PARTIAL',eliminations:[],
     participants:game.players.map((p,i)=>({playerId:p.playerId,survival:i===1||i===3?'FALLEN':'STANDING'}))
   }]});
 }
 if(state==='rules')game.gameConfig.additionalSettings={mapSize:'MEDIUM',population:250,resources:'STANDARD',gameSpeed:'FAST',treatyLength:10};
 if(['rules','ready','processing','scheduled','binding'].includes(state??'')){
   if(state==='scheduled')data.match.playOpensAt=new Date(Date.now()+3600000).toISOString();
   game.status=data.match.status='READY';game.result=data.match.result=null;
   game.replay=state==='processing'?{statisticsState:'PENDING'}:undefined;
   repository.statisticsExperience=async()=>({version:EXPERIENCE_VERSION,unavailableGames:0,games:[]});
 }else if(state==='dispute'){game.resultDisputeOpen=true;data.match.status='DISPUTED';}
 else data.match.scoringBreakdown=game.players.map(p=>({playerId:p.playerId,matchCompletion:4,matchWin:game.result?.winningPlayerIds.includes(p.playerId)?6:0,placement:0,emperor:0,placementState:'COMPLETE'}));
 const root=createRoot(document.getElementById('root')!);
 root.render(<Modal className="battle-modal event-frame" wide title="Field of Battle" onClose={()=>{}}>
 {state==='tiers'?<div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',textAlign:'center',gap:12}}>
 {(['NOTABLE','EXCEPTIONAL','EXTRAORDINARY','SPECIAL'] as const).map(tier=><div key={tier} data-tier={tier}>{tier}
 {(['helmet','hourglass','banner'] as const).map(emblem=><div key={emblem}><Decoration item={{tier,emblem}}/></div>)}</div>)}</div>:
 <BattleDetails data={data} snapshot={snapshot} repository={repository} busy={false} preview act={async()=>false} enter={()=>{}} navigate={()=>{}} openPlayer={()=>{}} openEvent={()=>{}} openMatch={()=>{}} onUpdated={()=>{}}/>}
 </Modal>);
}
void witness();
