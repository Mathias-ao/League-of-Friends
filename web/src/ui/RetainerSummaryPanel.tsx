import type {LeagueRepository} from '../domain/league';
import {reputationStages,trackTitle} from '../domain/retainerStanding';
import {summaryKinds,type RetainerSummary,type SummaryKind} from '../domain/retainerSummary';
import {standingText} from './RevealedRetainer';
import {useServerRead} from './useServerRead';

type SummaryReader=Pick<LeagueRepository,'retainerSummary'>;
const title:Record<SummaryKind,string>={IDENTITY:'Earned identity',PERSONALITY:'Personality',REPUTATION:'Reputation'};

function One({repository,playerId,kind}:{repository:SummaryReader;playerId:string;kind:SummaryKind}){
  const read=useServerRead<RetainerSummary|'sealed'>(repository.retainerSummary?async()=>{
    try{return await repository.retainerSummary!(playerId,kind);}
    catch(error){
      const reason=error as {code?:string;message?:string}|null;
      if(reason?.code==='functions/failed-precondition'&&reason.message==='That Retainer summary is not open.')return 'sealed';
      throw error;
    }
  }:undefined);
  const value=read.value;
  return <section aria-label={title[kind]}><h4>{title[kind]}</h4>
    {read.error||value==='sealed'?<p role="alert">{value==='sealed'?'Not open to you yet.':'Summary unavailable.'} <button type="button" disabled={read.loading} onClick={()=>void read.retry()}>Retry</button></p>
      :!value?<p role="status">Reading…</p>
      :value.state==='PENDING'?<p>Developing.</p>
      :'identity' in value?<p>{value.identity.name}</p>
      :'sliders' in value?<ul>{value.sliders.map(slider=><li key={slider.axis}>{slider.labels.join(' to ')}:{' '}
          {slider.status==='READY'&&typeof slider.value==='number'?(slider.value<40?'toward '+slider.labels[0]:slider.value>60?'toward '+slider.labels[1]:'balanced')
            :slider.status==='CONTEXT_LIMITED'?'context limited':'developing'}</li>)}</ul>
      :<ul>{value.reputation.map(row=><li key={row.track}>{trackTitle[row.track as keyof typeof trackTitle]??row.track}: {standingText(row,reputationStages)}</li>)}</ul>}
  </section>;
}

/** What one Retainer may see of another. Each summary reads on its own, so a sealed or slow one never hides
 * the rest; before the opening only the earned identity is asked for. */
export function RetainerSummaryPanel({repository,playerId,opened}:{repository:SummaryReader;playerId:string;opened:boolean}){
  return <div className={opened?'retainer-summary revealed-retainer':'retainer-summary'} aria-label="Retainer summary">
    {summaryKinds(opened).map(kind=><One key={playerId+kind} repository={repository} playerId={playerId} kind={kind}/>)}
  </div>;
}
