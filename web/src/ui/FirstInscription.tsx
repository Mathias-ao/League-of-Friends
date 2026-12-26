import {useEffect,useRef,useState} from 'react';
import {Feather,LoaderCircle} from 'lucide-react';
import type {LeagueRepository} from '../domain/league';
import {AofSeal} from './AofSeal';
import {answerFor,nextStep,previousStep,resumeIndex,sealReady,
  type CeremonyStep,type FirstInscriptionState} from '../domain/firstInscription';

const message=(reason:unknown)=>reason instanceof Error&&reason.message?reason.message:'The inscription could not be saved. Please try again.';
const staleCode=(reason:unknown)=>/aborted|changed/i.test(String((reason as {code?:string})?.code??'')+message(reason));

/** The Retainer's First Inscription: a ceremonial frontispiece and the manuscript prompts the server sends (design 11 section 3, 11a
 * section 2.2). Answers are saved as they are chosen so the ceremony resumes where it stopped. Nothing here shows a
 * score, a measured trait or a mapping, and completion grants nothing but the opening of the personal Chronicle. */
export function FirstInscriptionCeremony({repository,initial,viewerName,hasHistory,canOpenChronicle,signOut,onFinished}:{
  repository:LeagueRepository;initial:FirstInscriptionState;viewerName:string;hasHistory:boolean;canOpenChronicle:boolean;
  signOut:()=>void;onFinished:(state:FirstInscriptionState,openChronicle:boolean)=>void}){
  const [state,setState]=useState(initial),[step,setStep]=useState<CeremonyStep>({kind:'welcome'});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[stale,setStale]=useState(false);
  // The latest choice made while a save is in flight. Controls stay enabled so keyboard focus is never dropped.
  const [queued,setQueued]=useState<{promptId:string;answerId:string}|null>(null);
  const headingRef=useRef<HTMLHeadingElement>(null),errorRef=useRef<HTMLDivElement>(null);
  const stepKey=step.kind==='prompt'?'prompt-'+step.index:step.kind;
  useEffect(()=>{headingRef.current?.focus();},[stepKey]);
  // A failed seal disables then re-enables its button; move focus to the explanation instead of losing it.
  useEffect(()=>{if(error&&step.kind==='seal')errorRef.current?.focus();},[error,step.kind]);
  const run=async(work:()=>Promise<FirstInscriptionState|null>,after?:(next:FirstInscriptionState)=>void)=>{
    setBusy(true);setError('');
    try{const next=await work();if(next){setState(next);setStale(false);after?.(next);}}
    catch(reason){setQueued(null);setError(message(reason));setStale(staleCode(reason));}
    finally{setBusy(false);}
  };
  const reload=()=>void run(async()=>await repository.firstInscription!(),next=>{
    if(next.status==='COMPLETED')setStep({kind:'done'});});
  const choose=(promptId:string,answerId:string)=>{
    if(busy){setQueued({promptId,answerId});return;}
    if(answerFor(state,promptId)===answerId)return;
    void run(()=>repository.saveFirstInscriptionAnswer!(promptId,answerId,state.revision));
  };
  useEffect(()=>{
    if(busy||!queued)return;
    setQueued(null);choose(queued.promptId,queued.answerId);
  },[busy,queued]);
  const seal=()=>void run(()=>repository.completeFirstInscription!(state.revision),()=>setStep({kind:'done'}));
  const total=state.prompts.length,resumed=state.answered.length>0;
  const actions=(children:React.ReactNode)=><div className="league-entry-actions inscription-actions">{children}</div>;
  const leave=<button type="button" className="inscription-leave" onClick={signOut}>Leave for now · your answers are kept</button>;
  const status=<div className="inscription-status" role="status" aria-live="polite">{busy?<><LoaderCircle size={14} className="spin"/>Writing…</>:''}</div>;
  const problem=error&&<div className="inscription-error" role="alert" ref={errorRef} tabIndex={-1}><span>{error}</span>
    {stale?<button type="button" onClick={reload}>Reload and resume</button>:<button type="button" onClick={()=>setError('')}>Dismiss</button>}</div>;

  let body:React.ReactNode;
  if(step.kind==='welcome'){
    body=<>
      <AofSeal variant="full" tone="ceremonial" size={92}/>
      <span className="eyebrow">THE RETAINER'S FIRST INSCRIPTION</span>
      <h1 ref={headingRef} tabIndex={-1} id="inscription-title">Inscribe your name, {viewerName}</h1>
      <p className="league-entry-lead">Before you take the field, the Chronicle asks {total===10?'ten':total===6?'six':total} short questions. There are no wrong answers, and an uncertain one is honest. Your words are kept as your own declaration. They are not a rating and they win you nothing.</p>
      {hasHistory&&<p className="league-entry-lead inscription-preserved">Your deeds and history in the league remain exactly as they were.</p>}
      <div className="league-entry-rule"/>
      {actions(<><button type="button" className="league-entry-primary" onClick={()=>setStep(resumed&&resumeIndex(state)<total?{kind:'prompt',index:resumeIndex(state)}:resumed?{kind:'seal'}:nextStep(state,step))}>
        <Feather size={18}/>{resumed?'Resume the inscription':'Begin the inscription'}</button>{leave}</>)}
    </>;
  }else if(step.kind==='prompt'){
    const prompt=state.prompts[step.index],selected=queued?.promptId===prompt.id?queued.answerId:answerFor(state,prompt.id);
    body=<>
      <span className="eyebrow">QUESTION {step.index+1} OF {total}</span>
      <div className="inscription-progress" aria-hidden="true">{state.prompts.map((p,i)=><span key={p.id} className={i===step.index?'current':answerFor(state,p.id)?'answered':''}/>)}</div>
      <fieldset className="inscription-fieldset" aria-busy={busy}>
        <legend><h2 ref={headingRef} tabIndex={-1} id="inscription-title">{prompt.title??prompt.text}</h2></legend>
        {prompt.title&&<p className="league-entry-lead">{prompt.text}</p>}
        <div className="inscription-answers" role="radiogroup" aria-labelledby="inscription-title">
          {prompt.answers.map(answer=><label key={answer.id} className={'inscription-answer'+(selected===answer.id?' selected':'')}>
            <input type="radio" name={'inscription-'+prompt.id} value={answer.id} checked={selected===answer.id} onChange={()=>choose(prompt.id,answer.id)}/>
            <span>{answer.label}</span></label>)}
        </div>
      </fieldset>
      {status}{problem}
      {actions(<>
        <button type="button" className="league-entry-primary" disabled={!selected||busy||!!queued} onClick={()=>setStep(nextStep(state,step))}>{step.index+1<total?'Next question':'Review the inscription'}</button>
        <button type="button" className="league-entry-secondary" disabled={busy} onClick={()=>setStep(previousStep(state,step))}>Back</button>{leave}</>)}
    </>;
  }else if(step.kind==='seal'){
    body=<>
      <span className="eyebrow">BEFORE IT IS SEALED</span>
      <h2 ref={headingRef} tabIndex={-1} id="inscription-title">Your words, as they will be written</h2>
      <ol className="inscription-review">{state.prompts.map((p,i)=>{const a=p.answers.find(x=>x.id===answerFor(state,p.id));
        return <li key={p.id}><span>{p.title??p.text}</span><strong>{a?.label??'Not yet answered'}</strong>
          <button type="button" disabled={busy} onClick={()=>setStep({kind:'prompt',index:i})} aria-label={'Change your answer: '+(p.title??p.text)}>Change</button></li>;})}</ol>
      <p className="league-entry-lead">Once sealed, this inscription is kept as it stands. Later deeds will be written beside it, never over it.</p>
      {status}{problem}
      {actions(<>
        <button type="button" className="league-entry-primary" disabled={busy||!sealReady(state)} onClick={seal}><Feather size={18}/>Seal the inscription</button>
        <button type="button" className="league-entry-secondary" disabled={busy} onClick={()=>setStep(previousStep(state,step))}>Back</button>{leave}</>)}
    </>;
  }else{
    const passage=state.declaration?.openingPassage??'';
    body=<>
      <AofSeal variant="full" tone="ceremonial" size={80}/>
      <span className="eyebrow">THE INSCRIPTION IS SEALED</span>
      <h2 ref={headingRef} tabIndex={-1} id="inscription-title">Your first leaf</h2>
      <blockquote className="inscription-passage"><p>{passage}</p></blockquote>
      <p className="league-entry-lead">No Battle has yet been written. {canOpenChronicle?'Your Chronicle is open.':'Enter the season to open your Chronicle beside the league.'}</p>
      {actions(canOpenChronicle?<>
        <button type="button" className="league-entry-primary" onClick={()=>onFinished(state,true)}>Open your Chronicle</button>
        <button type="button" className="league-entry-secondary" onClick={()=>onFinished(state,false)}>Continue to the League</button></>:
        <button type="button" className="league-entry-primary" onClick={()=>onFinished(state,false)}>Continue to the League</button>)}
    </>;
  }
  return <div className="league-entry-overlay inscription-overlay">
    <section className="league-entry-slab inscription-slab" role="dialog" aria-modal="true" aria-labelledby="inscription-title">{body}</section>
  </div>;
}
