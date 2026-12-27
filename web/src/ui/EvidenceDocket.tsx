import {useEffect,useId,useRef,type KeyboardEvent} from 'react';
import {ArrowRight,X} from 'lucide-react';
import {seasonMetricEligible,type SeasonDisplayMode,type SeasonMetricDefinition,type SeasonStatisticsExperience} from '../domain/seasonStatistics';
import {MIN_QUALIFIED_BATTLES,gameMetricValue,isTotal,qualificationStatus,writeFigure} from '../domain/statisticsReading';
import {displayMetricLabel} from './ComparisonLedger';

function aggregation(metric:SeasonMetricDefinition,mode:SeasonDisplayMode){
  if(metric.kind==='category')return 'Most common result across eligible Battles';
  if(isTotal(metric,mode))return 'Cumulative total of accepted compatible Game contributions in the selected Season';
  return metric.aggregation==='median'?'Median across eligible Battles':'One Battle-weighted average of Game measurements';
}

/** The sources of one figure: every Game, what it measured, and whether it counts. */
export function EvidenceDocket({selection,name,engine,mode,close,openMatch}:{selection:{playerId:string;metric:SeasonMetricDefinition};name:string;engine:SeasonStatisticsExperience;mode:SeasonDisplayMode;close:()=>void;openMatch:(id:string)=>void}){
  const {playerId,metric}=selection,titleId=useId(),docket=useRef<HTMLElement>(null),closing=useRef(close);closing.current=close;
  const samples=engine.games.flatMap(game=>{const result=gameMetricValue(game,playerId,metric);return result?[{game,...result}]:[];}).reverse();
  const coverage=engine.aggregate(mode).find(row=>row.playerId===playerId)?.values[metric.id];
  const status=qualificationStatus(metric,coverage,engine.leaderComparison(metric.id,MIN_QUALIFIED_BATTLES,mode),playerId);
  useEffect(()=>{
    const before=document.activeElement as HTMLElement|null;
    const onKeyDown=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape')closing.current();};
    document.addEventListener('keydown',onKeyDown);docket.current?.querySelector('button')?.focus();
    return()=>{document.removeEventListener('keydown',onKeyDown);if(before?.isConnected)before.focus({preventScroll:true});};
  },[]);
  const contain=(event:KeyboardEvent)=>{
    if(event.key!=='Tab')return;
    const buttons=[...docket.current!.querySelectorAll<HTMLElement>('button')],edge=event.shiftKey?buttons[0]:buttons.at(-1);
    if(document.activeElement===edge){event.preventDefault();(event.shiftKey?buttons.at(-1):buttons[0])!.focus();}
  };
  const view=mode==='perBattle'?'Per Battle':'Season total';
  return <div className="evidence-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)close();}}>
    <section ref={docket} className="evidence-docket" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-label="Statistic evidence" onKeyDown={contain}>
      <header><div><span>Evidence Docket</span><h2 id={titleId}>{displayMetricLabel(metric)}</h2><p>{name}</p></div><button type="button" onClick={close} aria-label="Close evidence"><X size={20}/></button></header>
      <dl>
        <div><dt>Aggregation</dt><dd>{aggregation(metric,mode)}</dd></div>
        <div><dt>Eligibility</dt><dd>{metric.eligibility==='team'?'Team Battles with a same-team ally':'All eligible Battles'}</dd></div>
        <div><dt>Coverage</dt><dd>{coverage?.samples??0}/{coverage?.eligibleBattles??0} eligible Battles · {coverage?.observedGames??0}/{coverage?.eligibleGames??0} compatible Games · {coverage?.completeBattles??0}/{coverage?.eligibleBattles??0} complete Battles for selected method</dd></div>
        <div><dt>Method</dt><dd>{metric.hint}</dd></div>
        {coverage?.selectedModel&&<div><dt>Measurement method</dt><dd>{coverage.selectedModel}{coverage.excludedModels?.length?` · excluded: ${coverage.excludedModels.join(', ')}`:''}</dd></div>}
        {status&&<div><dt>Comparison</dt><dd>{status.detail}</dd></div>}
      </dl>
      <h3>Game Evidence by Battle</h3><p>Select a source to open the Battle record.</p>
      <div className="docket-sources">{samples.map(({game,player,text,value})=>{
        const model=player.models[metric.id],missing=metric.kind==='category'?!text:value===null;
        const note=!seasonMetricEligible(metric,game,player)?'Not eligible for this Season metric':missing?player.unavailable[metric.id]??'Not observed':
          model!==(coverage?.selectedModel??null)?`Excluded from ${metric.kind==='category'?'mode':'average'} · incompatible model`:
          coverage?.contributingBattleIds?.includes(game.matchId)?`Included in displayed ${view} result`:`Not included in displayed ${view} result · incomplete Battle or insufficient compatible source`;
        return <button type="button" key={game.matchId+game.gameId} onClick={()=>{close();openMatch(game.matchId);}}>
          <span><b>{game.orderAtMs>0?new Date(game.orderAtMs).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'Battle date pending'}</b><small>{game.matchId} / {game.gameId}{player.civilization?` · ${player.civilization[0]+player.civilization.slice(1).toLowerCase()}`:''}</small></span>
          <strong>{missing?'—':text??writeFigure(value!,metric)}</strong><small>{!game.eligible&&game.sourceMeasurementsEligible?'Official result pending · ':''}{note}</small><ArrowRight size={16} aria-hidden="true"/></button>;
      })}</div>
    </section></div>;
}
