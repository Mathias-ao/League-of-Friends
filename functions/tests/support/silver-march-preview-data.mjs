/** Silver March Retainer preview data. PROVENANCE IS EXPLICIT PER SECTION:
 *  - REAL_EVALUATOR_SYNTHETIC_HISTORY: Rivalry/Bond/Chivalry rows come from the accepted
 *    evaluator (projectSocialEventProgression + projectLivingHistoryView) run over the disclosed
 *    synthetic INT-C2A/C2B post-binding fixtures; ids are relabelled to the fictional Retainers.
 *    It proves history semantics and presentation, NOT genuine source admission.
 *  - PRESENTATION_ONLY: identities, Personality sliders, accomplishments and the labelled mature
 *    extension are hand-authored fictional fixtures; no evaluator produced them.
 *  - No genuine-recording participant is relabelled as a Retainer. Genuine recordings are proved by
 *    the hash-pinned Python suite and the INT-C2B emulator job, not by this preview.
 *  The eight-Game complete-read budget is respected for every evaluated history. */
import {bound,bind,world} from './recording-history-fixture.mjs';
import {projectSocialEventProgression} from '../../lib/integration/socialEventProgression.js';
import {projectLivingHistoryView} from '../../lib/integration/livingHistoryView.js';
import {silverMarchChronicles,SILVER_MARCH_EVENTS} from './silver-march-chronicle.mjs';

export const SILVER_MARCH_PREVIEW_VERSION='AOF_SILVER_MARCH_PREVIEW_1';
const MAX=8;
const ids={A:'silver-aldric',B:'silver-baldwin',C:'silver-cedric',D:'silver-duncan',E:'silver-edmund',F:'silver-frederic',G:'silver-geoffrey',H:'silver-hugh'};
const people=[
  ['A','Emperor Aldric',1200,1000,'C4','Mature Empire',30],['B','Baldwin',1000,500,'C1','First Campaigns',3],
  ['C','Cedric',1400,800,'C2','Emerging Empire',8],['D','Duncan',1100,600,'C3','Established Empire',16],
  ['E','Edmund',1000,1000,'C3','Established Empire',16],['F','Frederic',900,300,'C2','Emerging Empire',8],
  ['G','Geoffrey',1250,49,'C2','Emerging Empire',8],['H','Hugh',1000,0,'C0','New Empire',0]];

/** Owner is p1 (helper/challenger) or p2 (beneficiary) of the synthetic contest episode, n Games. */
function evaluated({games,as,pending=[],counterpart}){
  const inputs=Array.from({length:Math.min(games,MAX)},(_,i)=>bound(i+1,{protective:true}));
  const owner=as==='helper'?'p1':'p2';
  const groups=projectSocialEventProgression(owner,world(inputs,{official:true}),[],true,bind(inputs,()=>true,owner));
  const view=projectLivingHistoryView({owner,groups,pendingSources:pending,
    coverage:{ownBattles:inputs.length,ownGames:inputs.length,currentSources:inputs.length}});
  const text=JSON.stringify(view).replaceAll('"'+owner+'"','"owner"').replaceAll('"p1"','"'+counterpart+'"').replaceAll('"p2"','"'+counterpart+'"');
  return {games:inputs.length,text};
}

/** Player-facing projection: stage and honest state only. Banks, career units, thresholds and
 *  reciprocity never leave the evaluator view into the preview payload. */
const playerFacing=v=>({coverage:{complete:v.coverage.complete},
  rows:v.rows.map(r=>({track:r.track,direction:r.direction,otherPlayerId:r.otherPlayerId,progression:r.progression,stage:r.stage,reasonCodes:r.reasonCodes})),
  pendingTracks:v.pendingTracks.map(t=>({track:t.track}))});
const identity=(id,name,band)=>({id,name,affinityBand:band});
const axes=[['PROSPEROUS_MILITARIST',['Prosperous','Militarist']],['CAUTIOUS_DARING',['Cautious','Daring']],
  ['TRADITIONALIST_INNOVATOR',['Traditionalist','Innovator']],['SETTLER_EXPANSIONIST',['Settler','Expansionist']]];
/** row: [status,value,maturity,tendency,comparableBattles,variable?] */
const sliders=rows=>axes.map(([axis,labels],i)=>({axis,labels,status:rows[i][0],value:rows[i][1],maturity:rows[i][2],
  tendency:rows[i][3],comparableBattles:rows[i][4],variable:rows[i][5]??false}));
const dev=['DEVELOPING',null,'DEVELOPING',null,2],limited=['CONTEXT_LIMITED',null,'DEVELOPING',null,1];
const NEUTRAL=identity('RETAINER','Retainer',null);

const spec={
  H:{eval:null,identities:[NEUTRAL],selected:'RETAINER',achievements:[],sliders:sliders([dev,dev,dev,dev].map(r=>[...r.slice(0,4),0]))},
  B:{eval:{games:3,as:'helper',counterpart:ids.C},identities:[NEUTRAL,identity('INFANTRY_1','Footman','OCCASIONAL')],selected:'RETAINER',
    achievements:[{awardId:'sm-b-1',name:'First Rivalry',description:'Challenged a superior opponent in a recorded Battle.'}],
    sliders:sliders([dev,dev,limited,dev])},
  C:{eval:{games:2,as:'beneficiary',counterpart:ids.B,pending:[{seasonId:null,rosterPlayerIds:null}]},
    identities:[NEUTRAL,identity('LEVIED_FORCES_1','Conscript','PRACTISED'),identity('ARCHERS_1','Bowman','OCCASIONAL')],selected:'LEVIED_FORCES_1',achievements:[],
    sliders:sliders([['READY',38.5,'EARLY_TENDENCY','LEANING_LEFT',5],dev,['READY',61.0,'EARLY_TENDENCY','LEANING_RIGHT',5],limited])},
  D:{eval:{games:8,as:'beneficiary',counterpart:ids.A},
    identities:[NEUTRAL,identity('GOLD_CAVALRY_1','Knight','FAVOURED'),identity('GOLD_CAVALRY_2','Cavalier','PRACTISED'),identity('INFANTRY_1','Footman','DORMANT')],selected:'GOLD_CAVALRY_2',
    achievements:[{awardId:'sm-d-1',name:'First Rivalry',description:'Established a recurring contest across recorded Battles.'}],
    sliders:sliders([['READY',72.0,'ESTABLISHED','LEANING_RIGHT',14],['READY',55.5,'EMERGING','MIXED',11],['READY',31.0,'ESTABLISHED','LEANING_LEFT',14,true],['READY',64.0,'EMERGING','LEANING_RIGHT',10]])},
  E:{eval:{games:6,as:'helper',counterpart:ids.F},
    identities:[NEUTRAL,identity('MONKS_1','Friar','PRACTISED'),identity('MONKS_2','Monk','FAVOURED'),identity('ECONOMY_1','Settler','OCCASIONAL')],selected:'MONKS_2',
    achievements:[{awardId:'sm-e-1',name:'Field Companion',description:'Recorded repeated qualified cooperative participation.'}],
    sliders:sliders([['READY',44.0,'ESTABLISHED','MIXED',15],['READY',28.0,'ESTABLISHED','LEANING_LEFT',15],['READY',49.5,'EMERGING','MIXED',12],['READY',22.0,'EMERGING','LEANING_LEFT',12]])},
  F:{eval:{games:6,as:'beneficiary',counterpart:ids.E},
    identities:[NEUTRAL,identity('CAMELS_1','Camel Rider','PRACTISED')],selected:'CAMELS_1',achievements:[],
    sliders:sliders([['READY',58.0,'EARLY_TENDENCY','LEANING_RIGHT',6],dev,dev,['READY',47.0,'EARLY_TENDENCY','MIXED',6]])},
  G:{eval:{games:4,as:'helper',counterpart:ids.B,pending:[{seasonId:'s1',rosterPlayerIds:['p1','p2'],reason:'WORKER_TRANSPORT_UNAVAILABLE'}]},
    identities:[NEUTRAL,identity('SIEGE_1','Sapper','OCCASIONAL')],selected:'RETAINER',achievements:[],sliders:sliders([dev,dev,dev,limited])},
  A:{eval:{games:8,as:'helper',counterpart:ids.D},
    identities:[NEUTRAL,identity('GOLD_CAVALRY_1','Knight','PRACTISED'),identity('GOLD_CAVALRY_2','Cavalier','FAVOURED'),identity('GOLD_CAVALRY_3','Paladin','FAVOURED'),
      identity('INFANTRY_1','Footman','PRACTISED'),identity('INFANTRY_2','Man-at-Arms','OCCASIONAL'),identity('ECONOMY_1','Settler','PRACTISED'),identity('ECONOMY_2','Guildsman','OCCASIONAL')],selected:'GOLD_CAVALRY_3',
    achievements:[{awardId:'sm-a-1',name:'First Rivalry',description:'Established a recurring contest across recorded Battles.'},{awardId:'sm-a-2',name:'Field Companion',description:'Recorded repeated qualified cooperative participation.'}],
    sliders:sliders([['READY',83.0,'MATURE','STRONG_RIGHT',29],['READY',66.0,'MATURE','LEANING_RIGHT',27],['READY',35.0,'ESTABLISHED','LEANING_LEFT',24],['READY',70.5,'MATURE','LEANING_RIGHT',28,true]]),
    /** Beyond the eight-Game reader budget: hand-authored, labelled on screen, never evaluator output. */
    presentationOnly:[{track:'GALLANTRY',direction:null,otherPlayerId:null,stage:4},{track:'RIVALRY',direction:'OUTGOING',otherPlayerId:ids.D,stage:3}]}
};

export function buildSilverMarchPreviewData(){
  return {version:SILVER_MARCH_PREVIEW_VERSION,
    provenanceKinds:{REAL_EVALUATOR_SYNTHETIC_HISTORY:'Accepted evaluator over disclosed synthetic post-binding history; proves semantics, not genuine source admission',
      PRESENTATION_ONLY:'Hand-authored fictional fixture; no evaluator produced it'},
    noGenuineParticipantsRelabelled:true,
    events:Object.entries(SILVER_MARCH_EVENTS).map(([eventId,event])=>({eventId,title:event.title})),
    chronicles:silverMarchChronicles(ids,Object.fromEntries(people.map(([key,name])=>[ids[key],name]))),
    retainers:people.map(([key,name,rating,gold,career,careerName,battles])=>{
      const s=spec[key],e=s.eval?evaluated(s.eval):null;
      return {key,playerId:ids[key],name,rating,gold,career:{id:career,name:careerName,battles},
        evaluatedGames:e?.games??0,view:e?playerFacing(JSON.parse(e.text.replaceAll('"owner"','"'+ids[key]+'"'))):null,
        presentationOnly:s.presentationOnly??[],identities:s.identities,selectedIdentityId:s.selected,sliders:s.sliders,achievements:s.achievements,
        provenance:{relationshipsAndReputation:e?'REAL_EVALUATOR_SYNTHETIC_HISTORY':'PRESENTATION_ONLY',
          identity:'PRESENTATION_ONLY',personality:'PRESENTATION_ONLY',accomplishments:'PRESENTATION_ONLY'}};
    })};
}
