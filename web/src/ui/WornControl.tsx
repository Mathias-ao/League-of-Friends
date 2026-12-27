import {useState} from 'react';
import {Check} from 'lucide-react';
import {Player,type AchievementSummary,type LeagueRepository,type PlayerRecord,type WornChoice} from '../domain/league';
import {HonourPicture} from './CourtArt';
import {WornHonours,WornTitle} from './WornHonours';

const MOST=2;
type Wearing=NonNullable<PlayerRecord['worn']>;
const newestFirst=(honours:readonly AchievementSummary[],kind:AchievementSummary['kind'])=>honours.filter(honour=>honour.kind===kind)
  .sort((a,b)=>(b.firstAwardedAt??'').localeCompare(a.firstAwardedAt??'')||(a.name<b.name?-1:1));

/** What a choice looks like, by the server's own rule (14 §17). Trophies held are always worn. */
export function wearing(honours:readonly AchievementSummary[],choice:WornChoice):Wearing{
  const titles=newestFirst(honours,'EPITHET'),medals=newestFirst(honours,'HIGH_DISTINCTION');
  const picked=choice.medals==='NEWEST'?medals.slice(0,MOST):choice.medals==='NONE'?[]:choice.medals.flatMap(({awardId})=>medals.find(row=>row.awardId===awardId)??[]);
  const {title}=choice,named=title==='NEWEST'?titles[0]:title==='NONE'?undefined:titles.find(row=>row.awardId===title.awardId);
  return {title:named?.name,medals:picked.map(({name,rank})=>({name,rank})),trophies:honours.filter(honour=>honour.kind==='TROPHY').map(honour=>honour.name).sort()};
}

/** The player's own choice of what stands beside their name. The first line shows it exactly as everyone will see it. */
export function WornControl({player,honours,choice:stored,save,onSaved}:{player:PlayerRecord;honours:readonly AchievementSummary[];choice:WornChoice;
  save:NonNullable<LeagueRepository['setMyWornHonours']>;onSaved?:()=>void}){
  const [kept,setKept]=useState(stored),[choice,setChoice]=useState(stored),[open,setOpen]=useState(false),[state,setState]=useState<'IDLE'|'SAVING'|'SAVED'|string>('IDLE');
  const medals=newestFirst(honours,'HIGH_DISTINCTION'),titles=newestFirst(honours,'EPITHET');
  if(!medals.length&&!titles.length)return null;
  const worn={...player,worn:wearing(honours,choice)},chosen=Array.isArray(choice.medals)?choice.medals.map(row=>row.awardId):[];
  const change=(next:Partial<WornChoice>)=>{setChoice({...choice,...next});setState('IDLE');};
  const press=(awardId:string)=>{
    const next=chosen.includes(awardId)?chosen.filter(id=>id!==awardId):[...chosen,awardId];
    change({medals:next.length?next.map(id=>({awardId:id})):'NONE'});
  };
  const store=async()=>{
    setState('SAVING');
    try{const answer=await save(choice);setKept(answer.choice);setChoice(answer.choice);setState('SAVED');setOpen(false);onSaved?.();}
    catch(reason){setState(reason instanceof Error?reason.message:'Your choice could not be saved.');}
  };
  const option=(label:string,pressed:boolean,act:()=>void,name?:AchievementSummary,full=false)=><button key={label} type="button" aria-pressed={pressed} disabled={full&&!pressed||state==='SAVING'} onClick={act}>
    {name&&<HonourPicture name={name.name} rank={name.rank}/>}<span>{label}</span>{pressed&&<Check size={16} aria-hidden="true"/>}</button>;
  const title=choice.title;
  return <section className="worn-control" aria-label="Beside your name">
    <div className="worn-line"><small>Beside your name</small><strong>{new Player(player).name}<WornHonours player={worn}/><WornTitle player={worn}/></strong>
      {!open&&<button type="button" className="profile-link" onClick={()=>{setOpen(true);setState('IDLE');}}>Change</button>}</div>
    {open&&<>
      {medals.length>0&&<fieldset><legend>High Distinctions <small>up to two</small></legend>
        {option('Always my newest',choice.medals==='NEWEST',()=>change({medals:'NEWEST'}))}
        {medals.map(medal=>option(medal.name,chosen.includes(medal.awardId),()=>press(medal.awardId),medal,chosen.length>=MOST))}
        {option('None',choice.medals==='NONE',()=>change({medals:'NONE'}))}</fieldset>}
      {titles.length>0&&<fieldset><legend>Title</legend>
        {option('Always my newest title',title==='NEWEST',()=>change({title:'NEWEST'}))}
        {titles.map(row=>option(row.name,typeof title==='object'&&title.awardId===row.awardId,()=>change({title:{awardId:row.awardId}})))}
        {option('No title',title==='NONE',()=>change({title:'NONE'}))}</fieldset>}
      {worn.worn.trophies!.length>0&&<p>A trophy you hold always shows.</p>}
      <div className="worn-acts"><button type="button" className="worn-save" disabled={state==='SAVING'} onClick={()=>void store()}>{state==='SAVING'?'Saving…':'Save'}</button>
        <button type="button" className="profile-link" disabled={state==='SAVING'} onClick={()=>{setChoice(kept);setOpen(false);setState('IDLE');}}>Cancel</button></div></>}
    {state==='SAVED'?<p role="status">Saved.</p>:!['IDLE','SAVING'].includes(state)&&<p role="alert">{state}</p>}
  </section>;
}
