/** Silver March Retainer preview. Local Vite-only witness: fictional Retainers, no Firebase,
 *  no hosted data, no administrative bypass, never part of `npm run build`. The real profile
 *  surface (ProfileDialogWithIdentity + PlayerLivingHistory) is mounted unchanged; only the
 *  repository behind it is a fixture. */
import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PreviewLeagueRepository} from '../../src/data/PreviewLeagueRepository';
import {ProfileDialogWithIdentity} from '../../src/ui/StatisticsExperience';
import {PlayerChronicleBook} from '../../src/ui/PlayerChronicleBook';
import {ReputationRelief,type ReliefTrack} from '../../src/ui/ReputationRelief';
import {RetainerGallery} from '../../src/ui/RetainerGallery';
import type {CeremonialDisplay} from '../../src/ui/LivingWarRoom';
import {Modal} from '../../src/ui/Primitives';
import '../../src/war-room.css';
import type {LeagueRepository} from '../../src/domain/league';
import type {LeagueSnapshot,PlayerProfile,PlayerRecord} from '../../src/domain/league';
import type {LivingHistory} from '../../src/domain/livingHistory';
import {closedWarRoom,mayAnswerWarChallenge,type WarRoomChallenge} from '../../src/domain/warRoom';
import '@fontsource/cinzel/500';
import '@fontsource/cinzel/600';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '../../src/styles.css';
import '../../src/aof-seal.css';
import '../../src/stone-shell.css';
import '../../src/stone-content.css';
import '../../src/player-profile-refinement.css';
import '../../src/relationship-chronicle.css';
import '../../src/first-inscription.css';
import '../../src/personal-leaf.css';
import '../../src/statistics-experience.css';
import '../../src/retainer.css';
import '../../src/ruby-scrollbar.css';
import {data,retainerByKey,reputationStage,visibleTo,type RevelationState,type Visible} from './model';
import {Provenance as ProvenanceNote} from './RevelationPanel';
import {projectRetainerStanding} from '../../../functions/src/domain/retainerStanding';
import './silver-march.css';
import {WarRoomFrontPage} from './war-room-front-page';
import {composeOpeningPassage,firstInscriptionCatalogue,type Answers} from '../../../functions/src/engines/firstInscriptionCatalogue';
import type {PlayerChronicleResponse} from '../../src/domain/league';

const params=new URLSearchParams(location.search);

/** Presentation-only Personal Leaf material. */
const DATES=[Date.UTC(2026,2,14),Date.UTC(2026,4,9),Date.UTC(2026,8,5),Date.UTC(2026,10,21)];
const RECORDS:Record<string,{code:string;value:number;unit:string}[]>={A:[{code:'FASTEST_CASTLE_AGE',value:1012,unit:'seconds'},
  {code:'MOST_RELICS',value:5,unit:'relics'},{code:'LONGEST_DEFENCE',value:2710,unit:'seconds'},{code:'MOST_UNITS_TRAINED',value:412,unit:'units'}],
  B:[{code:'FASTEST_FEUDAL_AGE',value:598,unit:'seconds'}]};
const reliefs=[['GALLANTRY','Gallantry'],['CRUELTY','Cruelty'],['CHIVALRY','Chivalry']] as const;
type PublishedSlider={axis:string;labels:[string,string];status:string;value:number|null;maturity:string;variable?:boolean};

function PublishedRetainerSummary({subject}:{subject:Extract<Visible,{revealed:true}>}){
  const reputation=[...subject.presentationOnly,...(subject.view?.rows??[])];
  return <section className="revealed-retainer ico-published-standing" aria-label="Published Retainer summary">
    <section className="revealed-personality" aria-label="Personality"><h3>Personality</h3>
      {(subject.sliders as PublishedSlider[]).map(slider=>{
        const value=slider.status==='READY'&&typeof slider.value==='number'&&slider.value>=0&&slider.value<=100?slider.value:null;
        return <div key={slider.axis} className="revealed-axis">
          <div className="revealed-poles"><span>{slider.labels[0]}</span><span>{slider.labels[1]}</span></div>
          {value===null?<div className="revealed-track empty" aria-hidden="true"/>:
            <div className="revealed-track" role="img" aria-label={slider.labels.join(' to ')+': '+(value<40?'leans '+slider.labels[0]:value>60?'leans '+slider.labels[1]:'balanced')}>
              <i style={{left:value+'%'}}/>
            </div>}
          <small>{value===null?'Developing':slider.maturity.toLowerCase().replaceAll('_',' ')+(slider.variable?' · Variable':'')}</small>
        </div>;
      })}
    </section>
    <section className="revealed-reputation" aria-label="Reputation"><h3>Reputation</h3>
      <div className="revealed-reliefs">{reliefs.map(([kind,name])=>{
        const stage=reputation.find(row=>row.track===kind&&row.direction===null&&row.otherPlayerId===null)?.stage??null;
        const label=stage===null?'Unavailable':reputationStage[stage];
        return <figure key={kind}>
          <ReputationRelief track={kind.toLowerCase() as ReliefTrack} stage={stage} label={name+': '+label}/>
          <figcaption><strong>{name}</strong><span>{label}</span></figcaption>
        </figure>;
      })}</div>
    </section>
  </section>;
}
function openingPage(name:string,seed:number){
  const answers=Object.fromEntries(firstInscriptionCatalogue().map((prompt,i)=>[prompt.id,prompt.answers[(seed+i)%prompt.answers.length].id])) as Answers;
  return {openingPassage:composeOpeningPassage(name,answers),inscribedAtMs:Date.UTC(2026,2,1)};
}
function chronicleOf(key:string,playerId:string,name:string):PlayerChronicleResponse{
  const written=data.chronicles[key] as PlayerChronicleResponse|undefined;
  const empty={success:true as const,status:'AVAILABLE' as const,names:{[playerId]:name},
    chronicle:{modelVersion:'AOF_PLAYER_CHRONICLE_V2',ownerPlayerId:playerId,status:'AVAILABLE' as const,pages:[]},
    coverage:{completedBattles:0,readableAcceptedGames:0,excludedGames:0,opportunityCompleteness:'UNKNOWN'}} as unknown as PlayerChronicleResponse;
  return structuredClone(written??empty);
}

const rosterOptions=['Small','Established','Expanded'] as const;
type Roster=typeof rosterOptions[number];
const occupied: CeremonialDisplay={
  trophies:{'Fast Castle':{holder:'Emperor Aldric',record:'16:52'},Wonder:{holder:'Duncan',record:'The Long Siege'}},
  deed:{title:'The Relief of the Eastern March',description:'The Silver March remembers the company that held the ford.'},
};
const additionalRetainers=[
  ['silver-ives','Ives'],['silver-matilda','Matilda'],['silver-owen','Owen'],['silver-robert','Robert'],
] as const;

async function build(visible:Visible,roster:Roster,showOccupied:boolean){
  const base=new PreviewLeagueRepository();
  await base.signIn();await base.requestMembership('Silver March','','K7M4Q9');await base.enterSeason();
  const snapshot:LeagueSnapshot=await base.load();
  const record=(r:{playerId:string;name:string;rating:number}):PlayerRecord=>({playerId:r.playerId,steamName:r.name,leagueAlias:r.name,
    role:r.playerId==='silver-aldric'?'ADMIN':'PLAYER',currentPowerRating:r.rating,provisionalRating:r.playerId==='silver-hugh',leaguePoints:0,wins:0,losses:0});
  const players=data.retainers.filter(r=>roster!=='Small'||
    [data.retainers[0].playerId,visible.playerId,'silver-duncan','silver-baldwin'].includes(r.playerId)).map(record);
  if(roster==='Expanded')players.push(...additionalRetainers.map(([playerId,name])=>record({playerId,name,rating:1000})));
  const viewer=players.find(p=>p.playerId===visible.playerId)!;
  const mine:LeagueSnapshot={...snapshot,revelation:{open:visible.revealed,openedAt:null},viewer,players,emperor:players[0],standings:[],matches:[],
    events:data.events.map(event=>({...snapshot.events[0],...event,status:'COMPLETED'}))};
  let selected=visible.selectedIdentityId;
  const history=():LivingHistory=>({version:'AOF_LIVING_HISTORY_PLAYER_V1',ownerPlayerId:visible.playerId,selectedIdentityId:selected,
    identities:visible.identities,
    personality:visible.revealed?{status:'REVEALED',sliders:visible.sliders as never}:{status:'VEILED'}});
  // Evaluator rows pass through the production disclosure projection; presentation-only stages top them up.
  const standing=()=>{
    if(!visible.revealed)throw Error('Veiled');
    const rows=[...(visible.view?.rows??[])] as never as Parameters<typeof projectRetainerStanding>[0]['rows'][number][];
    const same=(a:{track:string;direction:unknown;otherPlayerId:unknown},b:{track:string;direction:unknown;otherPlayerId:unknown})=>
      a.track===b.track&&a.direction===b.direction&&a.otherPlayerId===b.otherPlayerId;
    const extras=[...visible.presentationOnly];
    if(showOccupied&&visible.key==='D')extras.push(
      {track:'BOND',direction:'OUTGOING',otherPlayerId:'silver-baldwin',stage:3},
      {track:'RIVALRY',direction:'INCOMING',otherPlayerId:'silver-baldwin',stage:3},
      {track:'RIVALRY',direction:'OUTGOING',otherPlayerId:'silver-baldwin',stage:3},
    );
    for(const extra of extras)for(let i=rows.length-1;i>=0;i--)if(same(rows[i],extra))rows.splice(i,1);
    for(const extra of extras)rows.unshift({track:extra.track,direction:extra.direction,
      otherPlayerId:extra.otherPlayerId,progression:'PRIVATE_PREVIEW',stage:extra.stage} as never);
    return projectRetainerStanding({ownerPlayerId:visible.playerId,rows,
      coverage:{complete:visible.view?.coverage.complete??true} as never},true);
  };
  const repository=Object.assign(base,{
    load:async()=>structuredClone(mine),
    playerChronicle:async()=>chronicleOf(visible.key,visible.playerId,viewer.steamName),
    firstInscription:async()=>({declaration:openingPage(viewer.steamName,visible.key.charCodeAt(0))}),
    setShowcasedRecords:async(codes:string[])=>({codes}),
    currentAuthUid:()=>'silver-march-'+visible.playerId,
    myLivingHistory:async()=>history(),
    selectEarnedIdentity:async(id:string)=>{if(visible.identities.some(i=>i.id===id))selected=id;return history();},
    myRetainerStanding:async()=>standing()});
  // Independent fictional issue, response and history witnesses. All writes stay in this visit.
  const opponent=showOccupied&&visible.key==='D'?players.find(player=>player.playerId==='silver-baldwin'):undefined;
  if(opponent&&mine.season){
    const ledger=closedWarRoom(viewer.playerId,{seasonId:mine.season.seasonId,name:mine.season.name});
    ledger.status='OPEN';
    ledger.qualification={status:'VERIFIED',canIssueChallenges:true,canRespond:true};
    ledger.viewer.canChallenge=true;
    ledger.viewer.qualifiedRivals=[opponent];
    const makeChallenge=(id:string,challenger:PlayerRecord,challenged:PlayerRecord,
      fields:Partial<WarRoomChallenge>={}):WarRoomChallenge=>({
      challengeId:id,challengeRevision:1,pairId:[challenger.playerId,challenged.playerId].sort().join('-'),
      challenger,challenged,status:'PENDING',matchId:null,winners:[],
      createdAt:new Date(DATES[3]).toISOString(),respondedAt:null,completedAt:null,
      eligibilityReview:'VERIFIED',canRespond:false,...fields,
    });
    const cedric=players.find(player=>player.playerId==='silver-cedric');
    const edmund=players.find(player=>player.playerId==='silver-edmund');
    const geoffrey=players.find(player=>player.playerId==='silver-geoffrey');
    ledger.viewerChallenges=[
      ...(cedric?[makeChallenge('silver-march-cedric-invitation',cedric,viewer,{canRespond:true})]:[]),
      ...(edmund?[makeChallenge('silver-march-edmund-invitation',edmund,viewer,{canRespond:true})]:[]),
      makeChallenge('silver-march-aldric-upcoming',viewer,players[0],{status:'ACCEPTED',respondedAt:new Date(DATES[3]).toISOString()}),
      ...(geoffrey?[makeChallenge('silver-march-geoffrey-past',geoffrey,viewer,{
        status:'COMPLETED',createdAt:new Date(DATES[1]).toISOString(),completedAt:new Date(DATES[2]).toISOString(),
      })]:[]),
    ];
    Object.assign(repository,{
      warRoom:async()=>structuredClone(ledger),
      createWarRoomChallenge:async(id:string)=>{
        if(id!==opponent.playerId||!ledger.viewer.canChallenge)throw new Error('No current fictional invitation is available.');
        ledger.viewer.canChallenge=false;
        ledger.viewer.qualifiedRivals=[];
        ledger.viewerChallenges.unshift(makeChallenge('silver-march-duncan-baldwin',viewer,opponent,
          {createdAt:new Date().toISOString()}));
      },
      respondWarRoomChallenge:async(id:string,response:'ACCEPT'|'DECLINE')=>{
        const row=ledger.viewerChallenges.find(challenge=>challenge.challengeId===id);
        if(!row||!mayAnswerWarChallenge(ledger,row))throw new Error('No current fictional reply is available.');
        row.status=response==='ACCEPT'?'ACCEPTED':'DECLINED';
        row.respondedAt=new Date().toISOString();
        row.canRespond=false;
      },
    });
  }
  const profile:PlayerProfile={player:viewer,lifetime:{competition:null,recordsHeld:RECORDS[visible.key]??[]},chronicleShowcase:{selectedRecords:[]},
    activeSeason:{leaguePoints:0,competition:{matchesPlayed:visible.career.battles,matchesWon:0,matchesLost:0},recordsHeld:[]},
    achievements:visible.achievements.map((award,i)=>({...award,firstAwardedAt:new Date(DATES[i%DATES.length]).toISOString()})),opponents:[],teammates:[]};
  // The gallery reads identity only from a live repository.
  const gallery={mode:'live',myLivingHistory:async()=>history(),selectEarnedIdentity:repository.selectEarnedIdentity,
    currentAuthUid:repository.currentAuthUid,onAuthChange:()=>()=>{}} as unknown as LeagueRepository;
  return {repository,gallery,snapshot:mine,profile};
}

function Preview(){
  const [key,setKey]=useState(params.get('retainer')?.toUpperCase()??'E');
  const [state,setState]=useState<RevelationState>(params.get('state')==='post'?'post':'pre');
  const [roster,setRoster]=useState<Roster>(()=>rosterOptions.find(option=>option.toLowerCase()===params.get('roster'))??'Established');
  const [deeds,setDeeds]=useState(params.get('deeds')==='occupied');
  const [profileDialog,setProfileDialog]=useState(params.get('profile')==='dialog');
  const retainer=retainerByKey(key);
  const visible=useMemo(()=>visibleTo(retainer,state),[retainer,state]);
  const [ready,setReady]=useState<Awaited<ReturnType<typeof build>>|null>(null);
  useEffect(()=>{let live=true;setReady(null);void build(visible,roster,deeds).then(r=>{if(live)setReady(r);});return()=>{live=false;};},[visible,roster,deeds]);
  useEffect(()=>{
    const url=new URL(location.href);
    url.searchParams.set('retainer',key);
    url.searchParams.set('state',state);
    url.searchParams.set('roster',roster.toLowerCase());
    url.searchParams.set('deeds',deeds?'occupied':'quiet');
    history.replaceState(null,'',url);
  },[key,state,roster,deeds]);
  const noop=()=>{};
  const openProfile=(id:string)=>{
    const found=data.retainers.find(r=>r.playerId===id);
    if(!found)return;
    setKey(found.key);
    setProfileDialog(true);
  };
  const renderProfile=(player:PlayerRecord,openChronicleOnLoad=false)=>{
    if(!ready)return <p role="status">Preparing the fictional Retainer…</p>;
    const own=player.playerId===ready.snapshot.viewer?.playerId;
    const sample=data.retainers.find(retainer=>retainer.playerId===player.playerId);
    const subject=!own&&sample?visibleTo(sample,state):null;
    return <div className={subject?.revealed?'ico-public-profile':undefined}>
      <ProfileDialogWithIdentity key={player.playerId+state} snapshot={ready.snapshot} preview={false} busy={false}
        repository={ready.repository} openEvent={noop} openMatch={noop} openPlayer={noop} act={async()=>false} enter={noop}
        navigate={noop} data={own?ready.profile:{
          player,lifetime:{competition:null},activeSeason:null,
          achievements:(subject?.achievements??[]).map((award,i)=>({...award,firstAwardedAt:new Date(DATES[i%DATES.length]).toISOString()})),
          opponents:[],teammates:[],
        }} summaryPlayer={player} openChronicleOnLoad={openChronicleOnLoad}/>
      {subject?.revealed&&<PublishedRetainerSummary subject={subject}/>}
    </div>;
  };
  const sharedAccounts=(retainerId:string)=>{
    if(!ready)return [];
    if(deeds&&key==='D'&&retainerId==='silver-baldwin')return [
      {title:'The contest was answered',text:'Duncan pressed Baldwin’s position in the first contest. Baldwin answered with deliberate counterplay in a later Battle.'},
      {title:'The ford held',text:'Baldwin reinforced Duncan at the ford in the Silver March. Duncan later repaid the help when Baldwin’s line needed support.'},
    ];
    const book=chronicleOf(key,ready.profile.player.playerId,ready.profile.player.steamName);
    const page=book.chronicle?.pages.find(entry=>entry.counterpartPlayerId===retainerId);
    return (page?.entries??[]).filter(entry=>entry.chronologyStatus==='QUALIFIED'&&
      ['MATERIAL AID','SUPPORT RECORDED'].includes(entry.rubric)).slice(0,6)
      .map(entry=>({title:entry.title,text:entry.paragraphs.join(' ')}));
  };
  const profile=ready?renderProfile(ready.profile.player,params.get('chronicle')==='1'):null;
  return <div className="sm-page">
    <header className="sm-banner" role="note"><strong>THE SILVER MARCH · FICTIONAL RETAINER PREVIEW</strong>
      <span>Local witness only. Fictional league, no friends, no hosted service, no deployment or runtime activation. Not owner experience acceptance.</span></header>
    <nav className="sm-controls" aria-label="Preview controls">
      <div role="group" aria-label="Retainer">{data.retainers.map(r=>
        <button key={r.key} type="button" aria-pressed={r.key===key} onClick={()=>setKey(r.key)}>{r.name}<small>{r.career.id} · {r.career.battles} Battles</small></button>)}</div>
      <div role="group" aria-label="Grand Opening">
        <button type="button" aria-pressed={state==='pre'} onClick={()=>setState('pre')}>Before the Grand Opening</button>
        <button type="button" aria-pressed={state==='post'} onClick={()=>setState('post')}>After authorized (fictional) revelation</button></div>
      <div role="group" aria-label="Roster size">{rosterOptions.map(option=>
        <button key={option} type="button" aria-pressed={roster===option} onClick={()=>setRoster(option)}>{option} roster</button>)}</div>
      {visible.revealed&&<div role="group" aria-label="Fictional ceremonial state">
        <button type="button" aria-pressed={!deeds} onClick={()=>setDeeds(false)}>Quiet ceremony</button>
        <button type="button" aria-pressed={deeds} onClick={()=>setDeeds(true)}>Occupied ceremony (fictional)</button>
      </div>}
    </nav>
    <ProvenanceNote visible={visible} state={state}/>
    <main className="sm-stage">
      {ready&&!visible.revealed&&<RetainerGallery key={'gallery'+key+state} snapshot={ready.snapshot} repository={ready.gallery}
        openPlayer={openProfile}/>}
      {ready&&visible.revealed&&!(params.get('profile')==='dialog'&&profileDialog)&&<WarRoomFrontPage
        key={'war'+key+roster+deeds} snapshot={ready.snapshot} repository={ready.repository}
        ceremonial={deeds?occupied:undefined} renderProfile={renderProfile} sharedAccounts={sharedAccounts}
        renderChronicle={onClose=><PlayerChronicleBook repository={ready.repository} snapshot={ready.snapshot}
          sourceProfile={ready.profile} initialPagePlayerId={ready.profile.player.playerId} onClose={onClose}/>}/>}
      {profileDialog?<Modal title="Retainer profile" wide onClose={()=>setProfileDialog(false)}>{profile}</Modal>
        :!visible.revealed&&<section className="modal sm-profile" aria-label="Retainer profile">{profile}</section>}
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Preview/>);
