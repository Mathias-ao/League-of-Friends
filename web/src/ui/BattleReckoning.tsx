import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {Crown,ScrollText} from 'lucide-react';
import type {BattleReckoning,BattleTestimony,ReckoningReviewClaim,TestimonyKind} from '../domain/battleReckoning';
import {Player,type LeagueRepository,type MatchDetail} from '../domain/league';
import {RoundTableBanner,RoundTableDialog} from './RoundTableSeats';
import './RoundTable.css';
import './BattleReckoning.css';

const testimonyLabels:Record<TestimonyKind,string>={
  ELIMINATED_BY:'Eliminated by another Retainer',
  SURVIVED:'I survived the Battle',
  STANDING_DEFEAT:'I remained standing despite defeat',
  RESIGNED:'I resigned voluntarily',
  DISCONNECTED:'Technical failure or disconnect',
  UNATTRIBUTED:'Elimination uncertain or unattributed',
};
const alternatives=(Object.keys(testimonyLabels) as TestimonyKind[]).filter(kind=>kind!=='ELIMINATED_BY');
type Response={data?:BattleReckoning;error?:string};

export function ReckoningCeremony({data,view,busy,onSubmit,onVerdict,onReview}:{
  data:MatchDetail;view:BattleReckoning;busy:boolean;onSubmit:(testimony:BattleTestimony)=>void;onVerdict?:()=>void;onReview?:(fallenPlayerId:string)=>void;
}){
  const [selected,setSelected]=useState<string|null>(null);
  const [choice,setChoice]=useState<TestimonyKind>('UNATTRIBUTED');
  const opener=useRef<HTMLButtonElement|null>(null);
  const returnFocus=useCallback(()=>opener.current?.focus(),[]);
  const markerId=useId();
  const revealed=view.phase==='REVEALED';
  const roster=[...data.match.participants].sort((a,b)=>a.playerId.localeCompare(b.playerId));
  const evidence=new Map(view.participants.map(player=>[player.playerId,player]));
  const seatPosition=new Map(roster.map((player,index)=>{
    const angle=(index/roster.length)*Math.PI*2-Math.PI/2;
    return [player.playerId,{x:50+39*Math.cos(angle),y:50+38*Math.sin(angle)}];
  }));
  const viewer=evidence.get(view.viewerPlayerId);
  const waiting=!revealed&&(viewer?.readiness==='SEALED'||viewer?.readiness==='VERIFIED_SURVIVOR');
  const ready=view.participants.filter(player=>player.readiness!=='PENDING').length;
  const name=(id:string)=>roster.find(player=>player.playerId===id)?.steamName??'Retainer';
  const detail=selected&&evidence.get(selected);
  const open=(playerId:string,button:HTMLButtonElement)=>{opener.current=button;setSelected(playerId);};
  const canReview=detail&&detail.testimony?.kind==='ELIMINATED_BY'&&!detail.attributionDisputed&&detail.attribution!=='REJECTED'&&
    (detail.playerId===view.viewerPlayerId||detail.testimony.eliminatorPlayerId===view.viewerPlayerId);
  const seal=(testimony:BattleTestimony)=>{setSelected(null);onSubmit(testimony);};
  return <section className="reckoning" aria-label="Elimination testimony">
    <h3>Elimination testimony</h3>
    <div className={'reckoning-table'+(waiting?' is-sealed':'')}>
      <div className="reckoning-board" aria-hidden="true"/>
      {revealed&&<svg className="reckoning-arrows" aria-hidden="true" viewBox="0 0 100 100">
        <defs><marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>
        {view.participants.map(player=>{
          const eliminator=player.testimony?.eliminatorPlayerId;
          const from=eliminator&&seatPosition.get(eliminator),to=seatPosition.get(player.playerId);
          if(player.attribution!=='CREDITED'||!from||!to)return null;
          return <line key={player.playerId} x1={from.x+(to.x-from.x)*.18} y1={from.y+(to.y-from.y)*.18}
            x2={to.x+(from.x-to.x)*.18} y2={to.y+(from.y-to.y)*.18} markerEnd={`url(#${markerId})`}/>;
        })}
      </svg>}
      <ul className="reckoning-seats" aria-label="Participating Retainers">{roster.map(player=>{
        const row=evidence.get(player.playerId),position=seatPosition.get(player.playerId)!;
        const winner=revealed&&row?.officialWinner===true;
        const fallen=revealed&&row?.survival==='FALLEN';
        const label=new Player(player).name;
        return <li key={player.playerId} style={{left:`${position.x}%`,top:`${position.y}%`}}>
          <button type="button" className={'reckoning-seat'+(fallen?' is-fallen':'')}
            disabled={!revealed&&(!view.canSubmit||player.playerId===view.viewerPlayerId)}
            aria-label={[label,winner&&'official victor',fallen&&'fallen',!revealed&&row?.submitted&&'testimony sealed'].filter(Boolean).join(', ')}
            aria-haspopup="dialog" onClick={event=>open(player.playerId,event.currentTarget)}>
            {winner&&<Crown className="reckoning-crown" aria-hidden="true"/>}
            <RoundTableBanner player={player}/><strong title={label}>{label}</strong>
            {!revealed&&row?.submitted&&<ScrollText size={13} aria-hidden="true"/>}
          </button>
        </li>;
      })}</ul>
      <div className="reckoning-scroll" aria-live="polite">
        {revealed?<><strong>The Grand Reveal</strong>{onVerdict&&<button type="button" className="text-button" onClick={onVerdict}>Open The Imperial Verdict</button>}</>
          :waiting?<><ScrollText size={22} aria-hidden="true"/><strong>{viewer?.readiness==='SEALED'?'Your testimony is sealed':'Your survival is verified'}</strong>
            <span>{ready} of {view.participants.length} Retainers ready</span>
            {view.cutoffAt&&<time dateTime={view.cutoffAt}>Closes {new Date(view.cutoffAt).toLocaleString()}</time>}</>
          :<><strong>The Retainers Assemble</strong>
            <span>{view.canSubmit?'Select a Retainer to name your eliminator.':'Testimony is pending.'}</span>
            {view.canSubmit&&<button type="button" className="text-button" onClick={event=>open(view.viewerPlayerId,event.currentTarget)}>Other testimony</button>}</>}
      </div>
    </div>
    {selected&&<RoundTableDialog title={revealed?name(selected):'Seal your testimony'} onClose={()=>setSelected(null)} returnFocus={returnFocus}>
      {revealed?<div className="reckoning-cards">
        <p>{detail&&detail.officialWinner===true?'Official victory':detail&&detail.officialWinner===false?'Official defeat':'Official result pending'}</p>
        <p>{detail&&detail.survival==='FALLEN'?'Fallen':detail&&detail.survival==='STANDING'?'Remained standing':'Survival or elimination unverified'}</p>
        {detail&&detail.attribution==='CREDITED'&&detail.testimony?.eliminatorPlayerId
          ?<p>Elimination credited to {name(detail.testimony.eliminatorPlayerId)}{typeof detail.gold==='number'&&` · ${detail.gold} Gold eligible`}</p>
          :detail&&detail.attribution&&<p>{detail.attribution==='REJECTED'?'Elimination attribution rejected':
            detail.attribution==='REVIEW'?'Elimination attribution under review':'Elimination attribution pending'}</p>}
        {canReview&&onReview&&selected&&<button type="button" className="text-button" disabled={busy}
          onClick={()=>onReview(selected)}>Request attribution review</button>}
      </div>:view.canSubmit&&selected===view.viewerPlayerId?
        <form className="reckoning-cards" onSubmit={event=>{event.preventDefault();seal({kind:choice});}}>
          <label>What happened?<select value={choice} onChange={event=>setChoice(event.target.value as TestimonyKind)}>
            {alternatives.filter(kind=>!data.match.finalReckoning||kind!=='STANDING_DEFEAT'&&kind!=='SURVIVED')
              .map(kind=><option key={kind} value={kind}>{testimonyLabels[kind]}</option>)}
          </select></label>
          <button type="submit" className="primary" disabled={busy}>Seal your testimony</button>
        </form>:view.canSubmit&&<div className="reckoning-cards">
          <p>Was {name(selected)} primarily responsible for your elimination?</p>
          <button type="button" className="primary" disabled={busy} onClick={()=>seal({kind:'ELIMINATED_BY',eliminatorPlayerId:selected})}>Seal your testimony</button>
        </div>}
    </RoundTableDialog>}
  </section>;
}

export function BattleReckoningReview({data,repository,onUpdated}:{
  data:MatchDetail; repository:LeagueRepository; onUpdated:()=>void;
}) {
  const [claims,setClaims]=useState<ReckoningReviewClaim[]|null>(null);
  const [claim,setClaim]=useState<ReckoningReviewClaim|null>(null);
  const [reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const name=(id:string)=>data.match.participants.find(player=>player.playerId===id)?.steamName??'Retainer';
  const perform=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');
    try {await action();}
    catch(failure){setError(failure instanceof Error?failure.message:'The review could not be saved.');}
    finally{setBusy(false);}
  };
  const read=async()=>setClaims((await repository.battleReckoningReviews!(data.match.matchId)).claims);
  return <details className="draft-admin"><summary>Exceptional elimination testimony review</summary>
    <button type="button" disabled={busy} onClick={()=>void perform(read)}>Check disputed attributions</button>
    {claims?.length===0&&<p>No claims are available to you for independent review.</p>}
    {claims?.map(row=><button key={row.fallenPlayerId} type="button" disabled={busy} onClick={()=>setClaim(row)}>
      {name(row.eliminatorPlayerId)} · {name(row.fallenPlayerId)}</button>)}
    {claim&&<div><label>Review reason<textarea value={reason} onChange={event=>setReason(event.target.value)} maxLength={1000}/></label>
      {(['UPHOLD','REJECT'] as const).map(decision=><button key={decision} type="button" disabled={busy||reason.trim().length<8}
        onClick={()=>void perform(async()=>{await repository.resolveBattleReckoningReview!(data.match.matchId,claim,decision,reason);
          setClaim(null);setReason('');await read();onUpdated();})}>
        {decision==='UPHOLD'?'Uphold attribution':'Reject attribution'}</button>)}</div>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}

export function BattleReckoningPanel({data,repository,onVerdict}:{
  data:MatchDetail;repository:LeagueRepository;onVerdict?:()=>void;
}){
  const [state,setState]=useState<Response>({});
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const request=useRef(0);
  const {match,viewer}=data;
  useEffect(()=>{
    let active=true;
    const uid=repository.currentAuthUid?.();
    const current=(sequence:number)=>active&&sequence===request.current&&uid===repository.currentAuthUid?.();
    const read=async()=>{
      if(!repository.battleReckoning)return;
      const sequence=++request.current;
      try{
        const result=await repository.battleReckoning(match.matchId);
        if(current(sequence)&&result.matchId===match.matchId&&result.viewerPlayerId===viewer.playerId)setState({data:result});
      }catch(error){
        if(current(sequence))setState({error:error instanceof Error?error.message:'Try again.'});
      }
    };
    if(!busy)void read();
    const timer=setInterval(()=>{if(!busy)void read();},8000);
    const stop=repository.onAuthChange(()=>{if(uid!==repository.currentAuthUid?.()){active=false;request.current++;setState({});}});
    return ()=>{active=false;clearInterval(timer);stop();};
  },[repository,match.matchId,viewer.playerId,retry,busy]);
  const mutate=async(action:()=>Promise<BattleReckoning>)=>{
    if(busy)return;
    const uid=repository.currentAuthUid?.();
    setBusy(true);
    ++request.current;
    try{
      const result=await action();
      if(uid===repository.currentAuthUid?.()&&result.matchId===match.matchId&&result.viewerPlayerId===viewer.playerId)setState({data:result});
    }catch(error){
      if(uid===repository.currentAuthUid?.())setState(previous=>({...previous,error:error instanceof Error?error.message:'Try again.'}));
    }finally{setBusy(false);}
  };
  return <>
    {state.data&&<ReckoningCeremony data={data} view={state.data} busy={busy} onSubmit={value=>{
      if(repository.submitBattleReckoning)void mutate(()=>repository.submitBattleReckoning!(match.matchId,value));
    }} onReview={repository.requestBattleReckoningReview?fallen=>void mutate(()=>repository.requestBattleReckoningReview!(match.matchId,fallen)):undefined}
      onVerdict={onVerdict}/>}
    {state.error&&<p role="alert">Elimination testimony could not be updated. {state.error} <button type="button" onClick={()=>setRetry(value=>value+1)}>Retry</button></p>}
  </>;
}
