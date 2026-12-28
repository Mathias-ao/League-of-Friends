import {Castle,Crown,Flag,Landmark,Map,Mountain,Shield,Swords,Trophy,ScrollText} from 'lucide-react';
import type {EventDetail,MatchRecord,PlayerRecord} from '../domain/league';
import {formatName} from '../domain/league';
import {TeamStandard,teamSurvival,type SurvivalEvidence} from './TeamStandard';
import {RoundTableBanner} from './RoundTableSeats';
import './EventField.css';

type Config=EventDetail['event']['gameConfig'];
const friendly=(code:string)=>code.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
export function victoryName(config:Config){
  const v=config?.victory;
  return v&&[v.conquest&&'Conquest',v.wonder&&'Wonder',v.relic&&'Relics',v.customRuleCode&&friendly(v.customRuleCode)].filter(Boolean).join(' · ');
}

export function Rules({config}:{config:Config}){
  if(!config)return <p>Settings unavailable</p>;
  const {maps,civilizations:civ,additionalSettings={}}=config;
  // The configuration contract treats omitted values as game defaults.
  const settings=Object.entries(additionalSettings).filter(([key,v])=>v!=null&&v!==''&&key!=='agreedCivilizations');
  const label=([key,v]:[string,unknown])=>friendly(key)+' '+friendly(String(v))+(key==='treatyLength'?' min':'');
  const usual:Record<string,string|number>={mapStyle:'STANDARD',resources:'STANDARD',gameSpeed:'NORMAL',revealMap:'NORMAL',treatyLength:0};
  const important=settings.filter(([key,v])=>v!==usual[key]);
  return <div className="compact-rules">
    <span><Map size={15}/>{maps.selectionMode!=='ADMIN'&&maps.pool.length>0?friendly(maps.selectionMode)+' · ':''}{maps.pool.join(', ')||'Open map pool'}</span>
    {victoryName(config)&&<span><Trophy size={15}/>{victoryName(config)}</span>}
    <span><Castle size={15}/>{civ.mode==='UNRESTRICTED'?'All civilizations':friendly(civ.mode)}
      {!!civ.allowed?.length&&' · Allowed '+civ.allowed.join(', ')}
      {!!civ.banned?.length&&' · Banned '+civ.banned.join(', ')}</span>
    {config.diplomacyEnabled!=null&&<span><Flag size={15}/>Diplomacy {config.diplomacyEnabled?'on':'off'}</span>}
    {civ.customRuleCode&&<span><ScrollText size={15}/>{friendly(civ.customRuleCode)}</span>}
    {important.map(pair=><span key={pair[0]}><ScrollText size={15}/>{label(pair)}</span>)}
    {settings.length>important.length&&<details><summary>All lobby settings</summary>{settings.map(label).join(' · ')}</details>}
  </div>;
}

export function EventRules({data}:{data:EventDetail}){
  const options=data.warmup?.formats??[];
  return <div className="field-rules">
    {data.event.warmupEnabled!==false&&<section><h4>Warmup</h4>
      {options.length?options.map((option,i)=><div key={i}>
        {options.length>1&&<b>{option.label} · {formatName(option.format)}</b>}
        <Rules config={option.gameConfig}/>
      </div>):<Rules config={data.event.warmupGameConfig}/>}
    </section>}
    <section><h4>Main Battle</h4><Rules config={data.event.gameConfig}/></section>
  </div>;
}

function Standard({config}:{config:Config}){
  const code=config?.victory.customRuleCode?.toUpperCase().replace(/[ -]/g,'_');
  if(code==='REGICIDE')return <Crown aria-label="Regicide"/>;
  if(code==='KING_OF_THE_HILL'||code==='KOTH')return <span className="monument" aria-label="King of the Hill"><Landmark/><Mountain/></span>;
  if(code&&code!=='STANDARD')return <Flag aria-label={friendly(code)}/>;
  if(config?.victory.wonder&&!config.victory.conquest&&!config.victory.relic)return <Landmark aria-label="Wonder"/>;
  return <Swords aria-label="Standard Battle"/>;
}

const perSide:Record<string,number>={ONE_V_ONE:1,TWO_V_TWO:2,THREE_V_THREE:3,FOUR_V_FOUR:4};
function Seat({player,viewer,fallen}:{fallen?:boolean;player?:PlayerRecord;viewer:string}){
  return <span className="field-seat" data-fallen={fallen||undefined}>{player?<><RoundTableBanner player={player}/>{fallen&&<small>Fallen</small>}<strong>{player.steamName}{player.playerId===viewer?' · You':''}</strong></>:
    <Shield className="empty-seat" aria-label="Unassigned seat"/>}</span>;
}

export function Formation({event,viewer,match,evidence,compact=false}:{evidence?:SurvivalEvidence;event:EventDetail['event'];viewer:string;match?:MatchRecord;compact?:boolean}){
  const format=match?match.format:event.competitionStyle;
  const players=match?.participants??[];
  const sides=[...new Set(players.map(p=>p.team))];
  const size=format&&Object.hasOwn(perSide,format)?perSide[format]:0;
  const ffa=format==='FFA';
  const empty=!players.length;
  const emblem=<span className="field-device">{compact?<Swords/>:<Standard config={event.gameConfig}/>}</span>;
  const winners=match?.status==='COMPLETED'&&!match.replacementMatchId?match.officialWinningPlayerIds:null;
  const team=!compact&&sides.length===2&&sides.every(t=>t!=null)&&players.length>2;
  const survival=team&&match&&winners?.length&&(!match.seriesRule||match.seriesRule.maxGames===1)?
    teamSurvival(evidence,match.matchId,players.map(p=>p.playerId)):undefined;
  const seats=(members:PlayerRecord[],count:number)=>Array.from({length:Math.max(count,members.length)},(_,i)=>
    <Seat key={members[i]?.playerId??i} player={members[i]} fallen={survival?.get(members[i]?.playerId)==='FALLEN'} viewer={viewer}/>);
  const grouped=sides.length===2&&sides.every(t=>t!=null);
  const duel=size===1&&players.length===2;
  const opposed=!ffa&&(empty?!!size:grouped||duel);
  if(ffa&&!compact){
    // Before publication the Event limit is capacity only, never an assignment.
    const capacity=event.maxParticipants;
    const count=players.length||(capacity&&capacity>=2&&capacity<=8?capacity:0);
    return <div className="field-circle" aria-label={empty?'Unassigned free-for-all capacity':'Individual opponents'}>{emblem}
      {seats(players,count).map((seat,i)=>{
        const angle=i*2*Math.PI/count;
        return <span key={i} style={{left:50+39*Math.sin(angle)+'%',top:50-38*Math.cos(angle)+'%'}}>{seat}</span>;
      })}
    </div>;
  }
  return <span className={'formation'+(compact?' compact':'')+(opposed?' opposed':'')}>
    {opposed?[0,1].map(side=>{
      const members=grouped?players.filter(p=>p.team===sides[side]):players.slice(side,side+1);
      return <span className="field-side" key={side}>{team&&<TeamStandard team={sides[side]!} won={winners?.length?members.some(p=>winners.includes(p.playerId)):undefined}/>}{seats(members,compact?0:size)}</span>;
    }):<span className="field-side">{seats(players,players.length)}{match?.aiOpponent&&'AI · '+match.aiOpponent.difficulty}</span>}
    {emblem}
  </span>;
}
