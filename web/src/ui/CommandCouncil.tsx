import {useEffect,useRef,useState} from 'react';
import {BookOpen,Feather} from 'lucide-react';
import type {EventDetail,LeagueRepository,LeagueSnapshot,PlayerProfile} from '../domain/league';
import {councilEnabled,type Choice,type CouncilView} from '../domain/council';
import {privateChronicleInteractionsEnabled,hostedPrivateChronicleEnabled} from '../domain/privateChronicleInteractions';
import {PlayerChronicleBook} from './PlayerChronicleBook';
import './CommandCouncil.css';

const meanings:Record<string,string>={
 'Honourable Conduct':'Their conduct earned my respect, whatever the outcome.',
 'Worthy Adversary':'They gave me a worthy contest.',
 'Faithful Companion':'Their help made a difference to me.',
 'Undaunted Spirit':'They fought back against the odds.'
};

export function CouncilBallot({view,names,seal}:{view:CouncilView;names:Map<string,string>;seal:(choice:Choice)=>void}){
 const [recipient,choose]=useState(''),[draft,select]=useState<Choice>();
 if(view.state==='STALE')return <p>The record changed. Your former seal is set aside.</p>;
 if(view.state==='SEALED')return <p role="status">Sealed privately · {view.choices[0].name} for {names.get(view.choices[0].recipient)}</p>;
 return <>
  <p>You may honour one fellow participant. Your seal is private and final.</p>
  {view.pending&&<p role="status">Statistics are still arriving. Wait and refresh for more choices, or spend your only seal now.</p>}
  <label>Honour <select value={recipient} onChange={e=>{choose(e.target.value);select(undefined);}}>
    <option value="">Choose a player</option>
    {[...new Set(view.choices.map(c=>c.recipient))].map(id=><option key={id} value={id}>{names.get(id)??id}</option>)}
  </select></label>
  <div className="honour-choices">{view.choices.filter(c=>c.recipient===recipient).map(c=>
    <button type="button" key={c.revision} aria-pressed={draft===c} onClick={()=>select(c)}>
      <strong>{c.name}</strong>{meanings[c.name]}</button>)}</div>
  {draft&&<button type="button" onClick={()=>seal(draft)}><Feather size={16}/> Seal {draft.name} for {names.get(recipient)}</button>}
 </>;
}

export function CommandCouncil({repository,snapshot,authUid,data,preview,eligible}:{
 repository:LeagueRepository;snapshot:LeagueSnapshot;authUid?:string|null;data:EventDetail;preview:boolean;eligible:boolean;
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
 async function read(seal?:Choice){
  const n=++token.current;fail(false);setView(undefined);
  try{
   const next=await repository.myCouncil!(eventId,seal);
   if(next.owner!==owner||next.eventId!==eventId)throw Error();
   if(n===token.current&&current())setView(next);
  }catch{if(n===token.current)fail(true);}
 }
 useEffect(()=>{
  if(enabled&&current())void read();
  return ()=>{token.current++;};
 },[enabled,repository,key]);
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
 const names=new Map(data.matches.flatMap(m=>m.participants.map(p=>[p.playerId,p.steamName] as const)));
 return <section className="command-council" aria-label="The Council">
  <header><h3>The Council</h3>
   <button type="button" disabled={waiting} onClick={()=>void open()}>
    <BookOpen size={19}/> My Chronicle {questions.length>0&&<b>Question awaiting</b>}
   </button></header>
  {unknown&&<button type="button" onClick={()=>refresh(reload+1)}>Retry question check</button>}
  {error&&<p role="alert">Your Chronicle could not open. Try again.</p>}
  {book&&current()&&<PlayerChronicleBook repository={repository} snapshot={snapshot} authUid={authUid}
    initialPagePlayerId={owner} sourceProfile={book} invitationBattles={questions.length?questions:undefined} onClose={()=>setBook(undefined)}/>}
  {enabled?<>{failed?<p role="alert">Council unavailable or changed. Refresh to check your seal.</p>:
    view?<CouncilBallot view={view} names={names} seal={choice=>void read(choice)}/>:<p role="status">Consulting the record…</p>}
    {(failed||view)&&<button type="button" onClick={()=>void read()}>Refresh Council</button>}</>:
    <p>{eligible?'Declarations are closed.':'Declarations are reserved for participants after the Main Event.'}</p>}
 </section>;
}
