import {useState} from 'react';
import {CouncilRecord} from './CouncilRecord';
import {Feather,Stamp,Swords,ScrollText} from 'lucide-react';
import {formatName,officialWinners,type MatchRecord,type PlayerRecord} from '../domain/league';
import {universal,type Choice,type CouncilView} from '../domain/council';
import {TeamStandard,teamSurvival,type SurvivalEvidence} from './TeamStandard';
import {RoundTableBanner} from './RoundTableSeats';
import {BattleOverlay} from './BattleOverlay';

type Category='Honour'|'Grievance'|'Reconciliation';
// Only server-offered, individually supported interpretations can be rendered.
const catalogue=new Map<string,[Category,string]>([
 [universal,['Honour','Their conduct earned my respect, whatever the outcome.']],
 ['Worthy Adversary',['Honour','They gave me a worthy contest.']],
 ['Faithful Companion',['Honour','Their help made a difference to me.']],
 ['Broken Trust',['Grievance','What happened shook my trust in you.']],
 ['Malice',['Grievance','I felt targeted.']],
 ['Other grievance',['Grievance','I want my experience heard.']],
 ['Olive Branch',['Reconciliation','Their help softened the conflict between us.']]
]);

function Declaration({player,choices,pending,seal,close,audience,battle}:{audience?:string;battle:string;player:PlayerRecord;choices:Choice[];
 pending:boolean;seal:(c:Choice)=>void;close:()=>void}){
 const [revision,select]=useState<string>();
 const [words,say]=useState('');
 const draft=choices.find(c=>c.revision===revision);
 return <BattleOverlay title="The Council" onClose={close}>
  <div className="declaration-scroll">
   <RoundTableBanner player={player}/><h3>{player.steamName}</h3>
   {pending&&<p>Some records are pending. You can wait before using your seal.</p>}
   {(['Honour','Grievance','Reconciliation'] as const).map(category=>{
    const rows=choices.filter(c=>catalogue.get(c.name)?.[0]===category);
    return rows.length>0&&<fieldset key={category}><legend>{category}</legend>
     {rows.map(c=><button type="button" key={c.revision} aria-pressed={draft===c} onClick={()=>{select(c.revision);say('');}}>
       <strong>{c.name}</strong>
       {c.context&&<small>Game {c.context.game} · {Math.floor(c.context.second/60)}:{String(c.context.second%60).padStart(2,'0')}</small>}
       <span>{catalogue.get(c.name)![1]}</span>
     </button>)}</fieldset>;
   })}
   {audience?<><p>{battle} · A personal account, never a finding of wrongdoing.</p>
    {draft&&<fieldset><legend>My words about this Battle</legend>{draft.phrases?.map(line=>
     <button type="button" key={line} aria-pressed={words===line} onClick={()=>say(line)}>{line}</button>)}</fieldset>}
    <p>Permanent and signed. Heard by {audience}. One honour and one grievance per Event, both optional.</p>
    {draft?.until&&<small>Seal before {new Date(draft.until).toLocaleString()}</small>}</>:
    <p>One private seal for this Event. Once sealed, your choice is final.</p>}
   <button className="council-seal" disabled={!draft||!!audience&&!words} onClick={()=>draft&&seal(audience?
    {name:draft.name,recipient:draft.recipient,revision:draft.revision,words}:draft)}>
    <Stamp size={18}/>{draft?'Seal '+draft.name:'Choose a declaration'}</button>
  </div>
 </BattleOverlay>;
}

export function CouncilField({matches,owner,evidence,view,seal}:{matches:MatchRecord[];owner:string;
 evidence?:SurvivalEvidence;view?:CouncilView;seal:(c:Choice)=>void}){
 const [selected,pick]=useState<string>();
 const [record,showRecord]=useState(false);
 const entries=(id:string,match:string)=>view?.entries?.filter(r=>r.battleId===match&&(r.slot==='reply'?r.author:r.recipient)===id)??[];
 const [battle,choose]=useState('');
 const names=new Map(matches.flatMap(m=>m.participants.map(p=>[p.playerId,p.steamName] as const)));
 const options=(id:string,match=battle)=>view?.state==='OPEN'&&id!==owner?
  view.choices.filter(c=>(!c.battleId||c.battleId===match)&&c.recipient===id&&catalogue.has(c.name)):[];
 const recipient=matches.flatMap(m=>m.participants).find(p=>p.playerId===selected);
 const sealed=view?.state==='SEALED'?view.choices[0]:undefined;
 return <>
  <div className="council-fields">{matches.map((m,i)=>{
   const players=m.participants,teams=[...new Set(players.map(p=>p.team))];
   const grouped=m.format!=='FFA'&&players.length>2&&teams.length===2&&teams.every(t=>t!=null);
   const opposed=grouped||players.length===2;
   const winners=officialWinners(m);
   const fallen=grouped&&winners?.length&&(!m.seriesRule||m.seriesRule.maxGames===1)?
    teamSurvival(evidence,m.matchId,players.map(p=>p.playerId)):undefined;
   const seat=(p:PlayerRecord)=>{
    const choices=options(p.playerId,m.matchId),marked=choices.some(c=>c.name!==universal&&c.name!=='Reply');
    const done=sealed?.recipient===p.playerId||view?.entries?.some(r=>r.author===owner&&r.recipient===p.playerId&&r.battleId===m.matchId&&r.slot!=='reply');
    const scroll=entries(p.playerId,m.matchId).length>0;
    const hint=scroll?'Read Council proceedings for '+p.steamName:done?'Your sealed choice':marked?'More declarations available':choices.length?'Choose a declaration':'';
    return <button type="button" key={p.playerId} className="council-seat" disabled={!choices.length&&!scroll}
     aria-haspopup={choices.length||scroll?'dialog':undefined} title={hint||undefined} onClick={()=>{choose(m.matchId);showRecord(scroll);pick(p.playerId);}}>
     <span className="council-arms" data-fallen={fallen?.get(p.playerId)==='FALLEN'||undefined}>
      <RoundTableBanner player={p}/>
      {scroll&&<ScrollText className="council-dispatch" aria-label={hint}/>}
      {done?<Stamp aria-label="Your sealed choice"/>:marked?<Feather aria-label={hint}/>:null}
     </span>
     <strong>{p.steamName}</strong>
     {p.playerId===owner&&<small>You</small>}
     {fallen?.get(p.playerId)==='FALLEN'&&<small>Fallen</small>}
     {!grouped&&winners?.includes(p.playerId)&&<small>Victory</small>}
    </button>;
   };
   const side=(index:number)=>{
    const members=grouped?players.filter(p=>p.team===teams[index]):[players[index]];
    return <div className="council-side">
     {grouped&&<TeamStandard team={teams[index]!} won={winners?.length?members.some(p=>winners.includes(p.playerId)):undefined}/>}
     <div>{members.map(seat)}</div></div>;
   };
   return <article key={m.matchId} className="council-field">
    <h4>Main Battle {matches.length>1?i+1:''} · {formatName(m.format)}</h4>
    {opposed?<div className="council-opposed">{side(0)}<Swords aria-hidden="true"/>{side(1)}</div>:
     <div className="council-free">{players.map(seat)}{m.aiOpponent&&<span>AI · {m.aiOpponent.difficulty}</span>}</div>}
   </article>;
  })}</div>
  {recipient&&record&&view&&entries(recipient.playerId,battle).length>0&&
   <BattleOverlay title={'Council · '+recipient.steamName} onClose={()=>pick(undefined)}>
    <CouncilRecord matches={matches} view={{...view,entries:entries(recipient.playerId,battle)}}
     seal={c=>{pick(undefined);seal(c);}}/>
    {!!options(recipient.playerId).length&&<div className="declaration-scroll">
     <button className="council-seal" onClick={()=>showRecord(false)}>Make a declaration</button></div>}
   </BattleOverlay>}
  {recipient&&!record&&options(recipient.playerId).length>0&&<Declaration key={recipient.playerId} player={recipient} audience={view?.audience?.map(id=>names.get(id)??'Player').join(', ')}
   battle={'Main Battle '+(matches.findIndex(m=>m.matchId===battle)+1)}
   choices={options(recipient.playerId)} pending={!!view?.pending} seal={c=>{pick(undefined);seal(c);}} close={()=>pick(undefined)}/>}
 </>;
}
