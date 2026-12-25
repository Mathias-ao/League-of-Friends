import {useId} from 'react';
import type {ShowcaseEmblem} from '../domain/eventRoundoffShowcase';
import {ACCOMPLISHMENT_EMBLEMS} from './AccomplishmentEmblem';
import './HonourArt.css';

/** One symbol for each Distinction family, whatever its rank (14 companion §1.2). They are the engraved emblems that
 * exist, so some families share one until each has artwork of its own. */
const FAMILIES:Record<ShowcaseEmblem,string>={
  crown:'House an Allied King',laurel:'Win in Under 20 Minutes|Win Diplomacy Game|Last Man Standing',axes:'Raids Performed|Turn on Ally|King Slayer Treachery',
  shield:'Walls|Defensive Assists',swords:'Drush|Drush Flush|Archer Rush|Part of Battles %',coins:'Gold Control|Set Up Trade|Thriving Trade|Set Up Trade in Diplomacy|Extortion',
  castle:'Fast Castle|Castle Count',tower:'Tower Rush|Forward Castle',helmet:'Scout Rush|Research Spies',wheat:'Farms at 20 Minutes|Fish Trapper',villager:'Boom',
  settlement:'Town Center Count|Eco Zones at 30|Persian Douche',banner:'Military Investment at 20|Neutral',compass:'Fish Boom|Water Opening|Naval Rush|Scout Enemy',
  hourglass:'Perfect Dark Age|Perfect Dark Age to Feudal|Town Center Idle at 20',hand:'Relic Touch|Tribute to Allies|Successfully Ally N Times',pickaxe:'Resources Committed at 20|Monk–Siege',
};
const EMBLEM=new Map(Object.entries(FAMILIES).flatMap(([emblem,names])=>names.split('|').map(name=>[name,emblem as ShowcaseEmblem])));
/** A Distinction is called "Family · Rank". */
export const familyOf=(name:string)=>name.split(' · ')[0];

const ring=(points:number,outer:number,inner:number)=>'M'+Array.from({length:points*2},(_,i)=>{
  const angle=Math.PI*i/points-Math.PI/2,r=i%2?inner:outer;
  return (100+r*Math.cos(angle)).toFixed(1)+' '+(100+r*Math.sin(angle)).toFixed(1);
}).join('L')+'Z';
const STAR=ring(5,98,56),SUN=ring(16,96,78),SEAL=ring(28,96,87),CROSS='M76 4H124L112 62Q112 88 138 88L196 76V124L138 112Q112 112 112 138L124 196H76L88 138Q88 112 62 112L4 124V76L62 88Q88 88 88 62Z';
/** High Distinctions have a silhouette of their own each (companion §1.3); the round seal stands for the rest. */
const MEDALS:Record<string,[string,ShowcaseEmblem]>={'The Seal of Prosperity':[SEAL,'settlement'],'The Gilded Dominion':[SUN,'pickaxe'],
  'Guardian’s Star of Salvation':[STAR,'hand'],'Holy Cross':[CROSS,'shield']};

const METALS={bronze:['#d09a6c','#8d5a35','#4f2f1a'],silver:['#eef0f1','#a3a8ad','#5d6267'],gilded:['#fbf3dc','#c3bda9','#76694b'],gold:['#fff0b8','#dca83f','#7f5316']};
const metal=(id:string,[light,mid,dark]:string[])=><linearGradient id={id} x2=".8" y2="1">{[light,mid,light,mid,dark].map((color,i)=><stop key={i} offset={i/4} stopColor={color}/>)}</linearGradient>;
const enamel=(id:string,[light,dark]:string[])=><radialGradient id={id} cy=".3"><stop stopColor={light}/><stop offset="1" stopColor={dark}/></radialGradient>;
const useIds=()=>{const id=useId().replaceAll(':','');return {at:(part:string)=>id+part,fill:(part:string)=>`url(#${id+part})`};};

/** Gold and crimson enamel in one imperial ring, for High Distinctions only. */
export function Medal({name}:{name:string}){
  const {at,fill}=useIds(),[form,emblem]=MEDALS[name]??[SEAL,'laurel'];
  return <svg className="honour-medal" viewBox="0 0 200 200" aria-hidden="true">
    <defs>{metal(at('m'),METALS.gold)}{enamel(at('e'),['#b3221f','#4d080c'])}</defs>
    <path d={form} fill={fill('m')} stroke="#43260c" strokeWidth="1.5"/>
    <path d={form} transform="translate(9 9) scale(.91)" fill={form===CROSS?'#7d1416':'none'} stroke="#6b431a" strokeWidth="1.6"/>
    <circle cx="100" cy="100" r="62" fill={fill('m')} stroke="#43260c" strokeWidth="1.5"/>
    <circle cx="100" cy="100" r="56" fill="none" stroke="#fff0bd" strokeWidth="5" strokeDasharray=".1 9.67" strokeLinecap="round"/>
    <circle cx="100" cy="100" r="50" fill={fill('e')} stroke="#43260c" strokeWidth="2"/>
    <path d={ACCOMPLISHMENT_EMBLEMS[emblem]} transform="translate(65 65) scale(2.2)" fill={fill('m')} fillRule="evenodd" stroke="#ffedb5" strokeWidth=".35"/>
  </svg>;
}

const SHIELD='M50 24C60 32 76 34 88 31V64C88 90 70 106 50 116 30 106 12 90 12 64V31C24 34 40 32 50 24Z';
const LEAVES=[[4,44,-128],[6,58,-124],[10,72,-120],[18,86,-116],[29,99,-112],[6,52,-62],[8,66,-54],[14,80,-46],[24,93,-38]];
const FIELDS=[['#5b3a25','#38220f'],['#4a5057','#25292e'],['#3b4a63','#1b2433'],['#a3201f','#4d0b0e']];
/** The shield of a Distinction. Every rank adds a form and not only a metal, so it can be told without colour:
 * plain, bordered, with crest and scrolls, with crown and laurels. `rare` is the banner shield of an earned rare Distinction. */
export function Shield({name,rank,rare=false}:{name:string;rank?:number|null;rare?:boolean}){
  const {at,fill}=useIds(),grade=rare?3:Math.min(4,Math.max(1,rank??1)),gold=fill('g'),rich=grade>=3;
  const [frame,field]=rare?[METALS.gilded,['#5a4a86','#251b42']]:[[METALS.bronze,METALS.silver,METALS.gilded,METALS.gold][grade-1],FIELDS[grade-1]];
  return <svg className="honour-shield" viewBox="-14 -6 128 126" aria-hidden="true" data-rank={rare?undefined:grade}>
    <defs>{metal(at('m'),frame)}{metal(at('g'),METALS.gold)}{enamel(at('e'),field)}</defs>
    <g fill={gold} stroke="#5d3a10" strokeWidth=".8">
      {grade===4&&<>{[1,-1].map(side=><g key={side} transform={side===1?'translate(-1)':'translate(101) scale(-1 1)'}>
        {LEAVES.map(([x,y,turn],i)=><path key={i} d="M0 0C6-7 14-7 19-2 13 5 5 5 0 0Z" transform={`translate(${x} ${y}) rotate(${turn})`}/>)}</g>)}
        <path d="M28 27 24 4 37 14 50-3 63 14 76 4 72 27Q50 19 28 27Z"/></>}
      {rare?<path d="M4 12H96L90 21 96 30H4L10 21Z"/>:grade===3&&<><path d="M50 4 55 14 66 12 61 21 50 28 39 21 34 12 45 14Z"/>
        <path d="M10 44C0 46-3 56 3 61 8 64 11 58 7 56M90 44C100 46 103 56 97 61 92 64 89 58 93 56" fill="none" stroke={gold} strokeWidth="3.6" strokeLinecap="round"/></>}
    </g>
    <path d={SHIELD} fill={fill('m')} stroke="#1a0f08" strokeWidth="1.4"/>
    {grade>1&&<path d={SHIELD} transform="translate(5 7) scale(.9)" fill="#1a110b"/>}
    {rich&&<path d={SHIELD} transform="translate(7 10) scale(.86)" fill={gold}/>}
    <path d={SHIELD} transform={rich?'translate(10 14) scale(.8)':'translate(7 10) scale(.86)'} fill={fill('e')}/>
    <path d={ACCOMPLISHMENT_EMBLEMS[rare?'crown':EMBLEM.get(familyOf(name))??'laurel']} transform="translate(25 41) scale(1.5)" fill={rich?gold:fill('m')} fillRule="evenodd"/>
  </svg>;
}
