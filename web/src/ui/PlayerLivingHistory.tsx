import {useEffect,useRef,useState} from 'react';
import type {LeagueRepository} from '../domain/league';
import {ReadingMark} from './DetailSection';
import type {LivingHistory} from '../domain/livingHistory';

const affinity={DORMANT:'Dormant',OCCASIONAL:'Occasional',PRACTISED:'Practised',FAVOURED:'Favoured'} as const;
const maturity={DEVELOPING:'Developing',EARLY_TENDENCY:'Early tendency',EMERGING:'Emerging',
  ESTABLISHED:'Established',MATURE:'Mature'} as const;
const axisIds=['PROSPEROUS_MILITARIST','CAUTIOUS_DARING','TRADITIONALIST_INNOVATOR','SETTLER_EXPANSIONIST'];

/** `book` is the owner's own Chronicle, the only place for the comparison with the First Inscription. */
export function PlayerLivingHistory({repository,ownerId,emperor=false,identityOnly=false,book=false}:{repository:LeagueRepository;ownerId:string;emperor?:boolean;identityOnly?:boolean;book?:boolean}){
  const attempt=useRef(0);
  const [read,setRead]=useState<{owner:string;value:LivingHistory}|null>(null);
  const [pending,setPending]=useState(false),[error,setError]=useState(false),[open,setOpen]=useState(false);
  const history=read?.owner===ownerId?read.value:null;
  async function load(identityId?:string){
    const operation=identityId===undefined?repository.myLivingHistory?.bind(repository):
      repository.selectEarnedIdentity?.bind(repository,identityId);
    if(!operation)return;
    const token=++attempt.current;
    setPending(true);
    setError(false);
    try{
      const value=await operation();
      if(token!==attempt.current)return;
      if(value.version!=='AOF_LIVING_HISTORY_PLAYER_V1'||value.ownerPlayerId!==ownerId)
        throw Error('Living History owner changed');
      setRead({owner:ownerId,value});
    }catch{
      if(token===attempt.current){setRead(null);setError(true);}
    }finally{
      if(token===attempt.current)setPending(false);
    }
  }
  useEffect(()=>{
    const reset=()=>{attempt.current++;setRead(null);setError(false);setPending(false);setOpen(false);};
    reset();
    let uid=repository.currentAuthUid?.();
    if(uid!==null)void load();
    const unsubscribe=repository.onAuthChange(()=>{
      const current=repository.currentAuthUid?.();
      if(current!==undefined&&current===uid)return;
      uid=current;
      reset();
      if(uid!==null)void load();
    });
    return()=>{attempt.current++;unsubscribe();};
  },[repository,ownerId]);
  if(!repository.myLivingHistory)return null;
  const selected=history?.identities.find(identity=>identity.id===history.selectedIdentityId);
  // The gallery holds identity alone, whatever has been revealed.
  // RETAINER is the legacy key for no earned identity. It never sets the player's title.
  const earned=selected?.id==='RETAINER'?undefined:selected?.name;
  const heading=earned??(emperor?(book?'Emperor':null):'Retainer');
  const sliders=!identityOnly&&history?.personality.status==='REVEALED'?history.personality.sliders:null;
  const showSliders=sliders?.length===axisIds.length&&axisIds.every(id=>sliders.some(slider=>slider.axis===id));
  return <section aria-label="Living History">
    {heading&&<h3>{heading}</h3>}
    {pending&&<ReadingMark/>}
    {error&&<p role="alert">Living History is unavailable. <button onClick={()=>void load()}>Retry</button></p>}
    {history&&<><button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>Identity collection</button>
      {open&&<ul>{history.identities.map(identity=><li key={identity.id}>
        <button type="button" aria-pressed={history.selectedIdentityId===identity.id}
          disabled={pending||!repository.selectEarnedIdentity||history.selectedIdentityId===identity.id}
          onClick={()=>void load(identity.id)}>{identity.id==='RETAINER'?'Show title only':identity.name}</button>
        {identity.affinityBand&&<span> {affinity[identity.affinityBand]}</span>}
      </li>)}</ul>}</>}
    {book&&!!history?.laterPlay?.length&&<div className="chronicle-later-play"><h4>Words and deeds</h4>
      {history.laterPlay.map(note=><p key={note.axis}>{note.text} <time dateTime={new Date(note.throughMs).toISOString()}>Battles to {new Date(note.throughMs).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</time></p>)}</div>}
    {showSliders&&<div aria-label="Personality"><h4>Personality</h4>
      {sliders.map(slider=>{
        const label=slider.labels.join(' ↔ ');
        const score=slider.status==='READY'&&typeof slider.value==='number'&&
          Number.isFinite(slider.value)&&slider.value>=0&&slider.value<=100?slider.value:null;
        return <div key={slider.axis}><strong>{label}</strong>
          {score===null?<p>{slider.status==='CONTEXT_LIMITED'?'Context limited':'Developing'}</p>:
            <p><meter min={0} max={100} value={score} aria-label={label}/>{' '}
              {score.toFixed(1)} / 100 · {maturity[slider.maturity]}{slider.variable?' · Variable':''}</p>}
        </div>;
      })}
    </div>}
  </section>;
}
