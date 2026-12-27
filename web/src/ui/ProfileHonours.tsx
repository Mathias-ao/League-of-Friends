import {useState,type ReactNode} from 'react';
import {ChevronRight} from 'lucide-react';
import type {AchievementSummary} from '../domain/league';
import {earnedIn} from '../domain/recognition';
import {HonourPicture} from './CourtArt';
import {Medal,Shield,familyOf} from './HonourArt';
import {TrophyRelief} from './TrophyCase';
import '../retainer-profile.css';

const RANKS=[[4,'Elite'],[3,'Expert'],[2,'Practiced'],[1,'Initiate']] as const;
const LABEL={HIGH_DISTINCTION:'High Distinction',TROPHY:'Trophy',RARE:'Rare Distinction',EPITHET:'Epithet'};

const picture=({kind,name,rank}:AchievementSummary)=><HonourPicture name={kind==='DISTINCTION'?familyOf(name):name} rank={kind==='DISTINCTION'?rank??1:null}>
  {kind==='HIGH_DISTINCTION'?<Medal name={name}/>:kind==='TROPHY'?<TrophyRelief name={name}/>:kind==='RARE'?<Shield name={name} rare/>:<Shield name={name} rank={rank??1}/>}</HonourPicture>;

/** The shelf: at most four earned objects. Up to three High Distinctions, the latest first, and at least one Distinction shield where there
 * is one; then whatever fills the four. Initiate and Practiced stay in the collection while a higher rank is held. */
export function honourShelf(honours:readonly AchievementSummary[]):AchievementSummary[]{
  const latest=(a:AchievementSummary,b:AchievementSummary)=>(b.firstAwardedAt??'').localeCompare(a.firstAwardedAt??'');
  const medals=honours.filter(honour=>honour.kind==='HIGH_DISTINCTION').sort(latest),ranked=honours.filter(honour=>honour.kind==='DISTINCTION').sort((a,b)=>(b.rank??1)-(a.rank??1)||latest(a,b));
  const shields=ranked.some(honour=>(honour.rank??1)>2)?ranked.filter(honour=>(honour.rank??1)>2):ranked;
  const shown=medals.slice(0,shields.length?3:4);
  return [...shown,...shields.slice(0,4-shown.length)];
}

/** What a Retainer has earned. The profile shows a shelf of at most four; every other earned honour is one step away in the collection.
 * Nothing says what is not earned, how much there is or who has more. A chosen honour tells below its row what it was given for. */
export function ProfileHonours({honours}:{honours:readonly AchievementSummary[]}){
  const [chosen,setChosen]=useState(''),[all,setAll]=useState(false);
  const known=honours.filter(honour=>honour.kind);
  const row=(className:string,rows:readonly AchievementSummary[],draw:(row:AchievementSummary)=>ReactNode)=>{
    const open=rows.find(honour=>honour.awardId===chosen);
    return rows.length>0&&<><ul className={className}>{rows.map(honour=><li key={honour.awardId}>
      <button type="button" data-kind={honour.kind} data-rank={honour.kind==='DISTINCTION'?honour.rank??1:undefined} aria-expanded={honour===open} onClick={()=>setChosen(honour===open?'':honour.awardId)}>{draw(honour)}</button>
    </li>)}</ul>{open&&<p className="honour-story" role="status"><strong>{open.name}</strong> {[open.description,earnedIn(open.battles)].filter(Boolean).join(' ')}</p>}</>;
  };
  const object=(honour:AchievementSummary)=>{
    const {kind,name,battles,rank}=honour,times=battles&&battles.length>1?' ×'+battles.length:'';
    return <>{kind!=='EPITHET'&&picture(honour)}<span><strong>{kind==='DISTINCTION'?familyOf(name):name}{times&&<b>{times}</b>}</strong>
      <small>{kind==='DISTINCTION'?RANKS.find(([step])=>step===(rank??1))?.[1]:LABEL[kind as keyof typeof LABEL]}</small></span></>;
  };
  const ranked=known.filter(honour=>honour.kind==='DISTINCTION').map(honour=>({...honour,rank:honour.rank??1}));
  const group=(title:string,rows:readonly AchievementSummary[])=>rows.length>0&&<section aria-label={title}><h4>{title}</h4>{row('honour-row',rows,object)}</section>;
  const high=ranked.filter(honour=>honour.rank>2),lower=ranked.filter(honour=>honour.rank<3);
  const shelf=honourShelf(known);
  return <section className={'profile-honours'+(all?' collection':'')} aria-label="Honours">
    <header className="profile-rule"><h3>Honours</h3>
      {(all||known.length>shelf.length)&&<button type="button" className="profile-link" aria-expanded={all} onClick={()=>{setAll(!all);setChosen('');}}>{all?'Back to the profile':'View all honours'}<ChevronRight size={16} aria-hidden="true"/></button>}</header>
    {!known.length?<p className="honour-none">No honours yet</p>:!all?row('honour-row shelf',shelf,object):<>
      {group('High Distinctions',known.filter(honour=>honour.kind==='HIGH_DISTINCTION'))}
      {group('Trophies and titles',known.filter(honour=>honour.kind==='TROPHY'||honour.kind==='EPITHET'))}
      {group('Rare Distinctions',known.filter(honour=>honour.kind==='RARE'))}
      {group('Distinctions',high.length?high:lower)}
      {high.length>0&&lower.length>0&&<details><summary>Practiced and Initiate</summary>{row('honour-row',lower,object)}</details>}</>}
  </section>;
}
