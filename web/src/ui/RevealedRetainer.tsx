import {useEffect,useRef,useState} from 'react';
import {Player,type LeagueRepository,type PlayerRecord} from '../domain/league';
import type {LivingHistory} from '../domain/livingHistory';
import {relationshipStages,reputationStages,trackTitle,type RetainerStanding,type Standing} from '../domain/retainerStanding';
import {ReadingMark} from './DetailSection';
import {ReputationInsignia} from './CourtArt';
import type {ReliefTrack} from './ReputationRelief';

const maturity={DEVELOPING:'Developing',EARLY_TENDENCY:'Early tendency',EMERGING:'Emerging',ESTABLISHED:'Established',MATURE:'Mature'} as const;

/** One owner-bound read with its own error and retry; an account change drops what was read. */
export function useOwnerRead<T extends {ownerPlayerId:string}>(repository:LeagueRepository,ownerId:string,read:(()=>Promise<T>)|undefined,enabled=true){
  const [state,setState]=useState<{owner:string;value:T|null;error:boolean}>({owner:ownerId,value:null,error:false});
  const attempt=useRef(0);
  const load=async()=>{
    const token=++attempt.current,uid=repository.currentAuthUid?.();
    setState({owner:ownerId,value:null,error:false});
    try{
      if(!read||uid===null)throw Error('Unavailable');
      const value=await read();
      if(token!==attempt.current||repository.currentAuthUid?.()!==uid)return;
      if(value.ownerPlayerId!==ownerId)throw Error('Owner changed');
      setState({owner:ownerId,value,error:false});
    }catch{if(token===attempt.current)setState({owner:ownerId,value:null,error:true});}
  };
  useEffect(()=>{
    if(!enabled)return;
    let uid=repository.currentAuthUid?.();
    void load();
    const stop=repository.onAuthChange(()=>{
      const next=repository.currentAuthUid?.();
      if(next===uid&&next!==undefined)return;
      uid=next;attempt.current++;setState({owner:ownerId,value:null,error:next===null});
    });
    return()=>{attempt.current++;stop();};
  },[repository,ownerId]);
  return {value:state.owner===ownerId?state.value:null,error:state.owner===ownerId&&state.error,retry:load};
}

export function Unread({error,retry,label,quiet=false}:{quiet?:boolean;error:boolean;retry:()=>void;label:string}){
  return error?<p role="alert" className="revealed-note">{label} is unavailable. <button type="button" onClick={()=>void retry()}>Retry</button></p>
    :quiet?<ReadingMark/>:<p role="status" className="revealed-note">Reading {label}…</p>;
}

export const standingText=(standing:Standing,names:string[])=>
  standing.state==='ESTABLISHED'?names[standing.stage!]:standing.state==='UNESTABLISHED'?names[0]
    :standing.state==='PENDING'?'Developing':'Unavailable';

/** The Retainer's own composition (design 12a §3): Personality about 40%, Reputation about 60%, shown
 * from the start; then, once the Grand Opening has revealed them, the relationships this Retainer is one
 * half of. The server decides what exists and what is veiled; nothing is derived here. */
export type StandingRead=ReturnType<typeof useOwnerRead<RetainerStanding>>;
export function RevealedRetainer({repository,ownerId,players,part,shared}:{repository:LeagueRepository;ownerId:string;players:PlayerRecord[];
  /** A standing already being read by the surrounding room; the derivation is heavy. */
  shared?:StandingRead;
  /** The Grand Opening shows one half at a time. */
  part?:'nature'|'company'}){
  const personality=useOwnerRead<LivingHistory>(repository,ownerId,repository.myLivingHistory?.bind(repository));
  const mine=useOwnerRead<RetainerStanding>(repository,ownerId,repository.myRetainerStanding?.bind(repository),!shared);
  const standing=shared??mine;
  const sliders=personality.value?.personality.status==='REVEALED'?personality.value.personality.sliders:null;
  const nameOf=(id:string)=>{const found=players.find(player=>player.playerId===id);return found?new Player(found).name:'A player';};
  const relationships=standing.value?.relationships??null;
  const pairs=[...new Set(relationships?.map(row=>row.otherPlayerId))]
    .sort((a,b)=>nameOf(a).localeCompare(nameOf(b)));
  return <section className="revealed-retainer" aria-label="Player composition">
    {part!=='company'&&<><section className="revealed-personality" aria-label="Personality"><h3>Personality</h3>
      {!personality.value?<Unread {...personality} quiet label="Personality"/>:!sliders?<p className="revealed-note">Unavailable.</p>:
        sliders.map(slider=>{
          const value=slider.status==='READY'&&typeof slider.value==='number'&&slider.value>=0&&slider.value<=100?slider.value:null;
          const label=slider.labels.join(' to ');
          return <div className="revealed-axis" key={slider.axis}>
            <div className="revealed-poles"><span>{slider.labels[0]}</span><span>{slider.labels[1]}</span></div>
            {value===null?<div className="revealed-track empty" aria-hidden="true"/>
              :<div className="revealed-track" role="img" aria-label={`${label}: ${value<40?'toward '+slider.labels[0]:value>60?'toward '+slider.labels[1]:'balanced'}`}><i style={{left:value+'%'}}/></div>}
            <small>{value===null?(slider.status==='CONTEXT_LIMITED'?'Context limited':'Developing')
              :maturity[slider.maturity]+(slider.variable?' · Variable':'')}</small>
          </div>;
        })}
      {personality.value?.personality.status==='REVEALED'&&personality.value.personality.includesDeclaration&&
        <p className="revealed-note">Your words at the First Inscription still colour this a little. With ten comparable Battles, only your deeds remain.</p>}
    </section>
    <section className="revealed-reputation" aria-label="Reputation"><h3>Reputation</h3>
      {!standing.value?<Unread {...standing} quiet label="Reputation"/>:
        <div className="revealed-reliefs">{standing.value.reputation.map(row=>{
          const text=standingText(row,reputationStages);
          return <figure key={row.track}>
            <ReputationInsignia track={row.track.toLowerCase() as ReliefTrack}
              stage={row.state==='ESTABLISHED'||row.state==='UNESTABLISHED'?row.stage??0:null} label={`${trackTitle[row.track]}: ${text}`}/>
            <figcaption><strong>{trackTitle[row.track]}</strong><span>{text}</span></figcaption>
          </figure>;
        })}</div>}
    </section></>}
    {part==='company'&&!standing.value&&<section><Unread {...standing} label="Relationships"/></section>}
    {part==='company'&&standing.value&&!relationships&&<section><p role="status" className="revealed-note">Not yet revealed.</p></section>}
    {part!=='nature'&&standing.value&&relationships&&<section className="revealed-relationships" aria-label="Relationships"><h3>The company you keep</h3>
      {!standing.value.complete&&<p role="status" className="revealed-note">Some records are not yet readable.</p>}
      {!pairs.length?<p className="revealed-note">{standing.value.complete?'No relationship is yet established.':'Developing.'}</p>:
        <ul>{pairs.map(other=><li key={other}><strong>{nameOf(other)}</strong>
          <dl>{relationships.filter(row=>row.otherPlayerId===other).map(row=><div key={row.track+row.direction}>
            <dt>{trackTitle[row.track]} · {row.direction==='OUTGOING'?'yours toward '+nameOf(other):nameOf(other)+'’s toward you'}</dt>
            <dd>{standingText(row,relationshipStages[row.track])}{row.dormant?' · Dormant':''}</dd></div>)}</dl></li>)}</ul>}
    </section>}
  </section>;
}
