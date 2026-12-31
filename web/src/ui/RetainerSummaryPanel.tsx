import type {LeagueRepository} from '../domain/league';
import {reputationStages,trackTitle} from '../domain/retainerStanding';
import {summaryKinds,type RetainerSummary,type SummaryKind} from '../domain/retainerSummary';
import {standingText} from './RevealedRetainer';
import {ReadingMark} from './DetailSection';
import {ReputationInsignia} from './CourtArt';
import type {ReliefTrack} from './ReputationRelief';
import {useServerRead} from './useServerRead';

type SummaryReader=Pick<LeagueRepository,'retainerSummary'>;
const title:Record<SummaryKind,string>={IDENTITY:'Earned identity',PERSONALITY:'Personality',REPUTATION:'Reputation'};

function One({repository,playerId,kind,pending='Developing.',emperor=false}:{repository:SummaryReader;playerId:string;kind:SummaryKind;pending?:string;emperor?:boolean}){
  const read=useServerRead<RetainerSummary|'sealed'>(repository.retainerSummary?async()=>{
    try{return await repository.retainerSummary!(playerId,kind);}
    catch(error){
      const reason=error as {code?:string;message?:string}|null;
      if(reason?.code==='functions/failed-precondition'&&reason.message==='That Retainer summary is not open.')return 'sealed';
      throw error;
    }
  }:undefined);
  const value=read.value;
  if(emperor&&kind==='IDENTITY'&&value&&value!=='sealed'&&
    (value.state==='PENDING'||'identity' in value&&value.identity.id==='RETAINER'))return null;
  return <section aria-label={title[kind]}><h4 className={pending==='Retainer'?'visually-hidden':undefined}>{title[kind]}</h4>
    {read.error||value==='sealed'?<p role="alert">{value==='sealed'?'Not open to you yet.':'Summary unavailable.'} <button type="button" disabled={read.loading} onClick={()=>void read.retry()}>Retry</button></p>
      :!value?<ReadingMark/>
      :value.state==='PENDING'?<p>{pending}</p>
      :'identity' in value?<p>{value.identity.name}</p>
      :'sliders' in value?<ul>{value.sliders.map(slider=><li key={slider.axis} className="summary-axis">
          <strong className="revealed-poles"><span>{slider.labels[0]}</span><span>{slider.labels[1]}</span></strong>
          <small>{slider.status==='READY'&&slider.direction?(slider.direction==='LEFT'?'Toward '+slider.labels[0]:slider.direction==='RIGHT'?'Toward '+slider.labels[1]:'Balanced')
            :slider.status==='CONTEXT_LIMITED'?'Context limited':'Developing'}</small></li>)}</ul>
      :<div className="revealed-reliefs">{value.reputation.map(row=>{
          const name=trackTitle[row.track as keyof typeof trackTitle]??row.track,text=standingText(row,reputationStages);
          return <figure key={row.track}>
            <ReputationInsignia track={row.track.toLowerCase() as ReliefTrack}
              stage={row.state==='ESTABLISHED'||row.state==='UNESTABLISHED'?row.stage??0:null} label={`${name}: ${text}`}/>
            <figcaption><strong>{name}</strong><span>{text}</span></figcaption>
          </figure>;
        })}</div>}
  </section>;
}

/** What one player may see of another. Each summary reads on its own, so a sealed or slow one never hides
 * the rest. `part` splits them for the profile: the identity stands under the name, the nature below. */
export function RetainerSummaryPanel({repository,playerId,part,emperor=false}:{repository:SummaryReader;emperor?:boolean;playerId:string;part?:'identity'|'nature'}){
  if(part==='identity')return <One emperor={emperor} key={playerId} repository={repository} playerId={playerId} kind="IDENTITY" pending="Retainer"/>;
  return <div className="retainer-summary revealed-retainer" aria-label="Player summary">
    {summaryKinds.filter(kind=>!part||kind!=='IDENTITY').map(kind=><One emperor={emperor} key={playerId+kind} repository={repository} playerId={playerId} kind={kind}/>)}
  </div>;
}
