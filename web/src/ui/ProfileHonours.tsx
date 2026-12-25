import {useState,type ReactNode} from 'react';
import type {AchievementSummary} from '../domain/league';
import {earnedIn} from '../domain/recognition';
import {Medal,Shield,familyOf} from './HonourArt';
import {TrophyRelief} from './TrophyCase';
import './ProfileHonours.css';

const RANKS=[[4,'Elite'],[3,'Expert'],[2,'Practiced'],[1,'Initiate']] as const;
const LABEL={HIGH_DISTINCTION:'High Distinction',TROPHY:'Trophy',RARE:'Rare Distinction',EPITHET:'Epithet'};

/** Every earned honour of a Retainer (owner, 25 December 2026), the weightiest first and largest. Nothing says what is
 * not earned, how much there is or who has more. A chosen honour tells below its row what it was given for. */
export function ProfileHonours({honours}:{honours:readonly AchievementSummary[]}){
  const [chosen,setChosen]=useState('');
  const row=(className:string,rows:readonly AchievementSummary[],draw:(row:AchievementSummary)=>ReactNode)=>{
    const open=rows.find(honour=>honour.awardId===chosen);
    return rows.length>0&&<><ul className={className}>{rows.map(honour=><li key={honour.awardId}>
      <button type="button" data-kind={honour.kind} aria-expanded={honour===open} onClick={()=>setChosen(honour===open?'':honour.awardId)}>{draw(honour)}</button>
    </li>)}</ul>{open&&<p className="honour-story" role="status"><strong>{open.name}</strong> {[open.description,earnedIn(open.battles)].filter(Boolean).join(' ')}</p>}</>;
  };
  const ranked=honours.filter(honour=>honour.kind==='DISTINCTION').map(honour=>({...honour,rank:honour.rank??1}));
  const ranks=(rows:readonly (readonly [number,string])[])=>rows.map(([rank,title])=>{
    const held=ranked.filter(honour=>honour.rank===rank);
    return held.length>0&&<section key={rank} data-rank={rank}><h4><i aria-hidden="true">{'◆'.repeat(rank)}</i>{title}</h4>
      <div>{row('honour-shields',held,honour=><><Shield name={honour.name} rank={rank}/><span>{familyOf(honour.name)}</span></>)}</div></section>;
  });
  const lower=ranked.some(honour=>honour.rank<3);
  return <section className="profile-honours" aria-label="Honours">
    {row('honour-frames',honours.filter(honour=>honour.kind&&honour.kind!=='DISTINCTION'),({kind,name,battles})=><>
      {kind==='HIGH_DISTINCTION'?<Medal name={name}/>:kind==='TROPHY'?<TrophyRelief name={name}/>:kind==='RARE'&&<Shield name={name} rare/>}
      <span><small>{LABEL[kind as keyof typeof LABEL]}</small><strong>{name}{battles&&battles.length>1&&<b> ×{battles.length}</b>}</strong></span></>)}
    {ranks(RANKS.slice(0,2))}
    {lower&&(ranked.some(honour=>honour.rank>2)?<details><summary>Practiced and Initiate</summary>{ranks(RANKS.slice(2))}</details>:ranks(RANKS.slice(2)))}
    {!honours.some(honour=>honour.kind)&&<p className="honour-none">No honours yet</p>}
  </section>;
}
