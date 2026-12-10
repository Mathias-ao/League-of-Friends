/** Fictional Chronicle books for the Silver March preview. The Battles below are hand-authored; the
 *  accounts are written by the accepted Chronicle writer and response allowlist, with no social
 *  history at all, so nothing in them derives from hidden standing. It proves composition and
 *  presentation, not genuine source admission. */
import {projectPlayerChronicle} from '../../lib/engines/playerChronicleCore.js';
import {playerChronicleResponse} from '../../lib/queries/getPlayerChronicle.js';

export const SILVER_MARCH_EVENTS={
  'sm-thaw':{title:'The Thaw Muster',date:Date.UTC(2026,2,14)},
  'sm-fords':{title:'The Contest of the Fords',date:Date.UTC(2026,4,9)},
  'sm-harvest':{title:'The Harvest War',date:Date.UTC(2026,8,5)},
  'sm-frost':{title:'The Frost Reckoning',date:Date.UTC(2026,10,21)},
};

/** [event, counterpart, how they stood, winner ('own'|'them'|'both'|'none'), deed] */
const BOOKS={
  // Mature: a long opposition with reversals, a long fellowship, and one grave turn.
  A:[['sm-thaw','D','OPPOSED','them'],['sm-thaw','E','LOCKED_TEAMMATES','both'],['sm-thaw','D','OPPOSED','them'],
    ['sm-fords','D','OPPOSED','them'],['sm-fords','E','LOCKED_TEAMMATES','both','AID'],['sm-fords','D','OPPOSED','own'],
    ['sm-fords','G','OPEN_DIPLOMACY','own'],['sm-harvest','D','OPPOSED','own'],['sm-harvest','E','LOCKED_TEAMMATES','none','DEFENCE'],
    ['sm-harvest','D','OPPOSED','own'],['sm-harvest','G','OPEN_DIPLOMACY','them','RUPTURE'],['sm-frost','D','OPPOSED','them'],
    ['sm-frost','E','OPPOSED','own'],['sm-frost','D','OPPOSED','own']],
  // Developing: three Battles, two losses and a first victory.
  B:[['sm-harvest','C','OPPOSED','them'],['sm-harvest','C','OPPOSED','them'],['sm-frost','C','OPPOSED','own']],
};

const moment=atMs=>({atMs,operationOrdinal:0});
function beats(deed,id){
  const beat=(suffix,kind,atMs,actor,target,extra={})=>
    ({id:id+suffix,kind,moment:moment(atMs),actorPlayerId:actor,targetPlayerId:target,sourceEventIds:[id+suffix+'-source'],...extra});
  if(deed==='AID')return [beat('aid','MATERIAL_AID_ORDER',600000,2,1,{resourceAmounts:{food:500,gold:200}})];
  if(deed==='DEFENCE')return [beat('def','SUPPORT_PARTICIPATION',900000,1,2,{supportKind:'DEFENSIVE_PARTICIPATION'})];
  if(deed==='RUPTURE')return [
    beat('ally1','DECLARATION_ESTABLISHED',10000,1,2,{previousDeclaration:'UNKNOWN',declaration:'ALLY'}),
    beat('ally2','DECLARATION_ESTABLISHED',12000,2,1,{previousDeclaration:'UNKNOWN',declaration:'ALLY'}),
    beat('mutual','RECIPROCAL_ALLY_DECLARATIONS',12000,2,1),
    beat('turn','ALLY_DECLARATION_WITHDRAWN',900000,2,1,{previousDeclaration:'ALLY',declaration:'ENEMY'}),
    beat('crown','QUALIFIED_KING_LOSS_TREACHERY',1500000,2,1)];
  return [];
}

function book(key,ids,names){
  const owner=ids[key],seen={};
  const chapters=BOOKS[key].map(([eventId,other,context,winner,deed],index)=>{
    const counterpart=ids[other],battleId='sm-'+key.toLowerCase()+'-'+String(index+1).padStart(2,'0');
    seen[eventId]=(seen[eventId]??0)+1;
    return {accepted:true,battleId,gameIdentity:battleId+'/g1',order:index+1,chronologyQualified:true,sourceRevision:'preview',
      eventId,seasonId:'sm-season',playedAtMs:SILVER_MARCH_EVENTS[eventId].date+seen[eventId]*3600000,
      battleOutcome:{qualification:'OFFICIAL',resultRevision:1,
        winningPlayerIds:winner==='own'?[owner]:winner==='them'?[counterpart]:winner==='both'?[owner,counterpart]:[]},
      review:{status:'REVIEW_AVAILABLE',chronicle:beats(deed,battleId),
        exposure:[{pairPlayerIds:[1,2],context}],
        participants:[{playerId:1,leaguePlayerId:owner,name:names[owner]},{playerId:2,leaguePlayerId:counterpart,name:names[counterpart]}]}};
  });
  const chronicle=projectPlayerChronicle({ownerPlayerId:owner,chapters,names,
    history:{modelVersion:'AOF_SOCIAL_HISTORY_V1',pairs:[],contributions:[],profiles:[]}});
  const count=chapters.length;
  return playerChronicleResponse({success:true,status:'AVAILABLE',names,chronicle,
    coverage:{completedBattles:count,scannedBattles:count,scannedGames:count,unresolvedOutcomeGames:0,chronologyPendingBattles:0,
      readableAcceptedGames:count,excludedGames:0,opportunityCompleteness:'UNKNOWN'}},owner);
}

export function silverMarchChronicles(ids,names){
  return Object.fromEntries(Object.keys(BOOKS).map(key=>[key,book(key,ids,names)]));
}
