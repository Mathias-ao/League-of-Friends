import {useEffect,useRef,useState} from 'react';
import {BookOpen,RefreshCw,Stamp} from 'lucide-react';
import type {EventDetail,LeagueRepository,LeagueSnapshot,PlayerProfile} from '../domain/league';
import {visibleCouncil,universal,councilEnabled,type Choice,type CouncilView} from '../domain/council';
import {privateChronicleInteractionsEnabled,hostedPrivateChronicleEnabled} from '../domain/privateChronicleInteractions';
import {PlayerChronicleBook} from './PlayerChronicleBook';
import './CommandCouncil.css';

import {CouncilRecord} from './CouncilRecord';
import {CouncilField} from './CouncilField';
import type {SurvivalEvidence} from './TeamStandard';

export function CommandCouncil({repository,snapshot,authUid,data,evidence,preview,eligible}:{
 repository:LeagueRepository;snapshot:LeagueSnapshot;authUid?:string|null;data:EventDetail;preview:boolean;eligible:boolean;evidence?:SurvivalEvidence;
}){
 const owner=data.viewer.playerId,eventId=data.event.eventId;
 const enabled=eligible&&!preview&&councilEnabled(import.meta.env)&&!!repository.myCouncil;
 const [view,setView]=useState<CouncilView>(),[failed,fail]=useState(false);
 const [book,setBook]=useState<PlayerProfile>(),[error,setError]=useState(false);
 const [waiting,setWaiting]=useState(false),[reload,refresh]=useState(0);
 const [questions,setQuestions]=useState<string[]>([]),[unknown,setUnknown]=useState(false);
 const token=useRef(0);
 const current=()=>!repository.currentAuthUid||repository.currentAuthUid()===authUid;
 const battles=data.matches.filter(m=>!m.replacementMatchId&&!['VOID','CANCELLED','SUPERSEDED','PROPOSED'].includes(m.status)).map(m=>m.matchId);
 const key=JSON.stringify(battles);

 const opened=snapshot.revelation?.open===true;
 const mains=(data.event.officialMatchIds??[]).flatMap(id=>data.matches.filter(m=>m.matchId===id&&m.scoringAct==='MAIN'&&battles.includes(id)));
 const [checking,check]=useState(false);
 async function read(seal?:Choice){
  if(!enabled||!current())return;
  const n=++token.current;
  const valid=()=>n===token.current&&current()&&!document.hidden;
  fail(false);setView(undefined);check(false);
  try{
   const first=await repository.myCouncil!(eventId,seal);
   if(!valid())return;
   const basic=visibleCouncil(first,owner,eventId,opened);
   setView(basic);
   if(seal&&basic.audience){void read();return;}
   if(!seal&&basic.detailsAvailable&&(basic.state==='OPEN'||basic.state==='HELD')){
    check(true);
    const full=await repository.myCouncil!(eventId,undefined,true);
    if(valid())setView(visibleCouncil(full,owner,eventId,opened));
   }
  }catch{if(valid())fail(true);}
  finally{if(valid())check(false);}
 }
 useEffect(()=>{
  if(!enabled)return;
  const clear=()=>{token.current++;setView(undefined);setBook(undefined);setQuestions([]);check(false);};
  const restore=()=>{if(document.hidden)clear();else{refresh(r=>r+1);void read();}};
  const stop=repository.onAuthChange(()=>{if(!current())clear();});
  document.addEventListener('visibilitychange',restore);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',restore);
  if(current()&&!document.hidden)void read();
  return ()=>{token.current++;stop();document.removeEventListener('visibilitychange',restore);
    window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',restore);};
 },[enabled,repository,key,opened,owner,eventId,authUid]);
 useEffect(()=>{
  if(!view?.detailsAvailable&&!view?.audience)return;
  const timeout=setTimeout(()=>{token.current++;setView(undefined);check(false);
    if(!document.hidden&&current())void read();},
    Math.max(0,Math.min(120000,view.expiresAt!-Date.now(),...view.choices.map(c=>(c.until??Infinity)-Date.now()))));
  return ()=>clearTimeout(timeout);
 },[view,owner,eventId]);
 useEffect(()=>{
  let live=true;
  if(book)return;
  setQuestions([]);setUnknown(false);
  if(!preview&&current()&&privateChronicleInteractionsEnabled(import.meta.env)&&repository.myChronicleInvitations)
   void repository.myChronicleInvitations().then(v=>{
    if(!live||!current())return;
    if(v.visibility!=='OWNER_ONLY'||v.ownerPlayerId!==owner||v.testOnly===hostedPrivateChronicleEnabled(import.meta.env))throw Error();
    setQuestions(v.invitations.filter(i=>i.respondentPlayerId===owner&&battles.includes(i.battleId)&&i.sourceCurrent&&
      (i.state==='OFFERED'||i.state==='DEFERRED')).map(i=>i.battleId));
   }).catch(()=>{if(live)setUnknown(true);});
  return ()=>{live=false;};
 },[repository,book,key,reload,preview]);
 async function open(){
  setWaiting(true);setError(false);
  try{
   const profile=await repository.player(owner);
   if(profile.player.playerId!==owner||!current())throw Error();
   setBook(profile);
  }catch{setError(true);}finally{setWaiting(false);}
 }

 const active=enabled&&current()?view:undefined;
 const saved=active?.state==='SEALED'?active.choices[0]:undefined;
 const name=mains.flatMap(m=>m.participants).find(p=>p.playerId===saved?.recipient)?.steamName;
 return <section className="command-council" aria-label="The Council">
  <div className="council-hall">
   <img alt="The Emperor convenes the Council beneath the imperial banner" src="/council-hall.png"/>
   <div className="council-heading">
    <h3>The Council</h3>
    <button type="button" className="council-book" disabled={waiting} onClick={()=>void open()}
      title={questions.length?'An Event question awaits your answer':'Open your personal Chronicle'}>
      <BookOpen size={25}/><span>My Chronicle</span>{questions.length>0&&<b>Question awaiting</b>}
    </button>
   </div>
  </div>
  {unknown&&<button type="button" onClick={()=>refresh(reload+1)}>Retry question check</button>}
  {error&&<p role="alert">Your Chronicle could not open. Try again.</p>}
  {book&&current()&&<PlayerChronicleBook repository={repository} snapshot={snapshot} authUid={authUid}
    councilLeaf={active?.audience&&<CouncilRecord view={active} matches={mains}/>} initialPagePlayerId={owner} sourceProfile={book} invitationBattles={questions.length?questions:undefined} onClose={()=>setBook(undefined)}/>}
  <CouncilField matches={mains} owner={owner} evidence={evidence} view={active} seal={choice=>void read(choice)}/>
  {active?.audience&&<CouncilRecord view={active} matches={mains} seal={choice=>void read(choice)}/>}
  <div className="council-note">
   <span role="status">{!eligible?'Declarations are reserved for Main Battle participants after results settle.':
    !enabled?'Declarations are closed.':active?.audience?(active.choices.some(c=>c.name!=='Reply')?'Choose a shield to speak before the Council.':'The proceedings are recorded.'):saved?<><Stamp size={16}/> Sealed privately · {saved.name} for {name}</>:
    active?.state==='STALE'?'The record changed. Your former seal is set aside.':
    active?.state==='HELD'?'Your private seal is held.':
    active?.state==='OPEN'?'Choose a fellow participant’s shield to honour them.':
    !failed?'Consulting the record…':''}
    {active?.state==='OPEN'&&active.choices.some(c=>active.audience?['Worthy Adversary','Undaunted Spirit'].includes(c.name):c.name!==universal)&&' A quill marks additional choices.'}
    {checking?' Checking Battle records…':active?.pending?' Some records are pending. Refresh later for further choices.':''}
   </span>
   {failed&&<span role="alert">Unable to verify the full record. Refresh to check your seal.</span>}
   {enabled&&(active||failed)&&<button type="button" title="Refresh Council" aria-label="Refresh Council" onClick={()=>void read()}><RefreshCw size={16}/></button>}
  </div>
 </section>;
}
