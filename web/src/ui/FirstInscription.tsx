import {Component,Suspense,lazy,useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight,Check,Feather,LoaderCircle} from 'lucide-react';
import type {LeagueRepository} from '../domain/league';
import {AofSeal} from './AofSeal';
import {answerFor,nextStep,previousStep,resumeIndex,sealReady,
  type CeremonyStep,type FirstInscriptionPrompt,type FirstInscriptionState} from '../domain/firstInscription';

const message=(reason:unknown)=>reason instanceof Error&&reason.message?reason.message:'The inscription could not be saved. Please try again.';
const staleCode=(reason:unknown)=>/aborted|changed/i.test(String((reason as {code?:string})?.code??'')+message(reason));

/** The drawings come in their own file. If it does not arrive, the page stays whole: every choice is told in words. */
const Art=lazy(()=>import('./InscriptionArt').catch(()=>({default:()=>null})));
class Quiet extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?null:this.props.children;}
}
const Drawing=({id,className}:{id:string;className:string})=><div className={className} aria-hidden="true"><Quiet><Suspense fallback={null}><Art id={id}/></Suspense></Quiet></div>;
/** The scene ends in its question, which is set apart. */
function sceneOf(prompt:FirstInscriptionPrompt){
  const cut=prompt.text.search(/[^.?!]*\?$/);
  return {scene:prompt.text.slice(0,cut).trim(),question:prompt.text.slice(cut).trim()};
}
const sealedOn=(ms:number)=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});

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
  const headingRef=useRef<HTMLHeadingElement>(null),errorRef=useRef<HTMLDivElement>(null),overlayRef=useRef<HTMLDivElement>(null);
  const stepKey=step.kind==='prompt'?'prompt-'+step.index:step.kind;
  // A new page begins at its top, also on a phone where the last one ended far below.
  useEffect(()=>{overlayRef.current?.scrollTo?.({top:0});headingRef.current?.focus({preventScroll:true});},[stepKey]);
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
  const total=state.prompts.length,resumed=state.answered.length>0,illustrated=state.prompts.every(p=>p.chapter);
  const leave=<button type="button" className="inscription-leave" onClick={signOut}>Leave for now · your answers are kept</button>;
  const status=<div className="inscription-status" role="status" aria-live="polite">{busy?<><LoaderCircle size={14} className="spin"/>Writing…</>:''}</div>;
  const problem=error&&<div className="inscription-error" role="alert" ref={errorRef} tabIndex={-1}><span>{error}</span>
    {stale?<button type="button" onClick={reload}>Reload and resume</button>:<button type="button" onClick={()=>setError('')}>Dismiss</button>}</div>;
  const back=<button type="button" className="inscription-turn" disabled={busy} onClick={()=>setStep(previousStep(state,step))}><ArrowLeft size={17} aria-hidden="true"/>Back</button>;

  let body:ReactNode;
  if(step.kind==='welcome'){
    body=<div className="inscription-front">
      <span className="inscription-chapter">The first page is yours</span>
      <h1 ref={headingRef} tabIndex={-1} id="inscription-title">Inscribe your name, {viewerName}</h1>
      <p>Every Retainer of the Empire has a book. Before others write in yours, you may say how you mean to play: {total===10?'ten':total===6?'six':total} short decisions, about three minutes. There are no wrong answers, and an uncertain one is honest. Your words are not a rating and they win you nothing.</p>
      {hasHistory&&<p className="inscription-preserved">Your deeds and history in the league remain exactly as they were.</p>}
      <div className="inscription-actions"><button type="button" className="inscription-turn forward" onClick={()=>setStep(resumed&&resumeIndex(state)<total?{kind:'prompt',index:resumeIndex(state)}:resumed?{kind:'seal'}:nextStep(state,step))}>
        <Feather size={17} aria-hidden="true"/>{resumed?'Resume the inscription':'Begin the inscription'}</button>{leave}</div>
    </div>;
  }else if(step.kind==='prompt'){
    const prompt=state.prompts[step.index],selected=queued?.promptId===prompt.id?queued.answerId:answerFor(state,prompt.id);
    const {scene,question}=sceneOf(prompt),last=step.index+1===total;
    const radio=(id:string)=><input type="radio" name={'inscription-'+prompt.id} value={id} checked={selected===id} onChange={()=>choose(prompt.id,id)}/>;
    body=<>
      <fieldset className="inscription-fieldset" aria-busy={busy}>
        <legend className="inscription-legend">{prompt.title??prompt.text}</legend>
        <div className="inscription-scene">
          <div className="inscription-telling">
            {prompt.chapter&&<span className="inscription-chapter">{prompt.chapter}</span>}
            <h2 ref={headingRef} tabIndex={-1} id="inscription-title">{prompt.title??prompt.text}</h2>
            {prompt.title&&<><p id="inscription-scene">{scene}</p><p className="inscription-question" id="inscription-question">{question}</p></>}
          </div>
          {prompt.chapter&&<Drawing id={prompt.id} className="inscription-map"/>}
        </div>
        <div className={'inscription-answers'+(prompt.chapter?' illustrated':'')} role="radiogroup" aria-labelledby="inscription-title" aria-describedby={prompt.title?'inscription-scene inscription-question':undefined}>
          {prompt.answers.map(answer=>prompt.chapter&&!answer.uncertain?
            <label key={answer.id} className={'inscription-card'+(selected===answer.id?' selected':'')}>
              <Drawing id={answer.id} className="inscription-picture"/>
              <span className="inscription-choice">{radio(answer.id)}<span><strong>{answer.label}</strong>{answer.line&&<em>{answer.line}</em>}</span></span>
              {selected===answer.id&&<Check className="inscription-mark" size={17} aria-hidden="true"/>}</label>:
            <label key={answer.id} className={(answer.uncertain?'inscription-uncertain':'inscription-answer')+(selected===answer.id?' selected':'')}>
              {radio(answer.id)}<span>{answer.label}</span></label>)}
        </div>
      </fieldset>
      {status}{problem}
      <div className="inscription-foot">
        {back}
        <div className="inscription-count"><div className="inscription-progress" aria-hidden="true">{state.prompts.map((p,i)=><span key={p.id} className={(i===step.index?'current ':'')+(answerFor(state,p.id)?'answered':'')}/>)}</div>
          <span>Question {step.index+1} of {total}</span></div>
        <button type="button" className="inscription-turn forward" disabled={!selected||busy||!!queued} onClick={()=>setStep(nextStep(state,step))}>{last?'Review':'Next'}<ArrowRight size={17} aria-hidden="true"/></button>
      </div>
      {leave}
    </>;
  }else if(step.kind==='seal'){
    body=<>
      <span className="inscription-chapter">Before it is sealed</span>
      <h2 ref={headingRef} tabIndex={-1} id="inscription-title">Your answers</h2>
      <ol className="inscription-review">{state.prompts.map((p,i)=>{const a=p.answers.find(x=>x.id===answerFor(state,p.id));
        return <li key={p.id}><span>{p.title??p.text}</span><strong>{a?.label??'Not yet answered'}</strong>
          <button type="button" disabled={busy} onClick={()=>setStep({kind:'prompt',index:i})} aria-label={'Change your answer: '+(p.title??p.text)}>Change</button></li>;})}</ol>
      <p className="inscription-vow">Once sealed, it is kept as it stands. Later deeds are written beside it, never over it.</p>
      {status}{problem}
      <div className="inscription-foot">{back}
        <button type="button" className="inscription-turn forward" disabled={busy||!sealReady(state)} onClick={seal}><Feather size={17} aria-hidden="true"/>Seal the Inscription</button></div>
      {leave}
    </>;
  }else{
    body=<div className="inscription-leaf">
      <span className="inscription-chapter">The first leaf</span>
      <h2 ref={headingRef} tabIndex={-1} id="inscription-title">{viewerName}</h2>
      {state.declaration&&<><p className="inscription-date">Sealed on {sealedOn(state.declaration.inscribedAtMs)}</p>
        <blockquote className="inscription-passage"><p>{state.declaration.openingPassage}</p></blockquote></>}
      <AofSeal variant="full" tone="ceremonial" size={104}/>
      {!canOpenChronicle&&<p className="inscription-vow">Enter the season to open your Chronicle beside the league.</p>}
      <div className="inscription-actions">{canOpenChronicle&&<button type="button" className="inscription-turn forward" onClick={()=>onFinished(state,true)}>Open your Chronicle</button>}
        <button type="button" className={'inscription-turn'+(canOpenChronicle?'':' forward')} onClick={()=>onFinished(state,false)}>Continue to the League</button></div>
    </div>;
  }
  return <div className="league-entry-overlay inscription-overlay" ref={overlayRef}>
    <section className={'inscription-book '+step.kind+(illustrated?' illustrated':'')} role="dialog" aria-modal="true" aria-labelledby="inscription-title">
      <header className="inscription-band"><strong>The First Inscription</strong><span>A Retainer’s Declaration</span></header>
      {step.kind!=='done'&&<div className="inscription-ribbon" aria-hidden="true"><AofSeal variant="full" tone="ceremonial" size={60}/></div>}
      <div className="inscription-page">{body}</div>
    </section>
  </div>;
}
