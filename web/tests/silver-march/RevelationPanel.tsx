/** PREVIEW-ONLY gap filler. There is no approved Reputation or directional Relationship player
 *  component yet (the existing relationship UI is the legacy single-pair Chronicle surface with a
 *  different stage vocabulary). This panel exists so the owner can see the data through the real
 *  design vocabulary; it is rendered ONLY after the fictional revelation, never before, and it
 *  must not be read as an approved design. Internal units, banks and thresholds are not shown. */
import React from 'react';
import {nameOf,relationshipStage,reputationStage,trackTitle,type Visible,type ViewRow} from './model';

type Revealed=Extract<Visible,{revealed:true}>;
const label={REAL_EVALUATOR_SYNTHETIC_HISTORY:'Accepted evaluator · synthetic history',PRESENTATION_ONLY:'Presentation-only fixture'} as const;

export function Provenance({visible,state}:{visible:Visible;state:'pre'|'post'}){
  return <aside className="sm-provenance" aria-label="Fixture provenance">
    <strong>Provenance of what you are looking at</strong>
    <ul>
      <li>Identities and accomplishments: <em>{label.PRESENTATION_ONLY}</em> (no portrait artwork exists yet; names only).</li>
      {state==='pre'
        ?<li>Personality, Reputation and Relationships: <em>not present in this preview's payload</em> before the Grand Opening.</li>
        :<><li>Personality: <em>{label[(visible as Revealed).provenance.personality]}</em>.</li>
          <li>Reputation and Relationships: <em>{label[(visible as Revealed).provenance.relationshipsAndReputation]}</em>
            {(visible as Revealed).evaluatedGames>0&&<> · {(visible as Revealed).evaluatedGames} evaluated Games (eight-Game reader limit)</>}.</li></>}
      <li>No genuine recording participant is relabelled as a Retainer; genuine source admission is proved elsewhere.</li>
    </ul>
  </aside>;
}

function Row({row,owner}:{row:ViewRow;owner:string}){
  const names=row.track==='GALLANTRY'||row.track==='CHIVALRY'?reputationStage:relationshipStage[row.track];
  const other=row.otherPlayerId?nameOf(row.otherPlayerId):null;
  const arrow=row.direction==='INCOMING'?<>{other} <span aria-label="towards">→</span> {owner}</>:row.direction==='OUTGOING'?<>{owner} <span aria-label="towards">→</span> {other}</>:null;
  return <li className="sm-row" data-progression={row.progression}>
    <span className="sm-row-track">{trackTitle[row.track]??row.track}{arrow&&<small>{arrow}</small>}</span>
    {row.progression==='PRIVATE_PREVIEW'&&row.stage!==null
      ?<span className="sm-stage-name">{names[row.stage]??'Unestablished'}<small>Stage {['0','I','II','III','IV','V'][row.stage]}</small></span>
      :row.progression==='PENDING'?<span className="sm-honest">Developing · the evidence is still being read</span>
      :<span className="sm-honest">Temporarily unavailable · your history is not lost</span>}
  </li>;
}

export function RevelationPanel({visible}:{visible:Revealed}){
  const rows=visible.view?.rows??[];
  const reputation=rows.filter(r=>r.direction===null),directed=rows.filter(r=>r.direction!==null);
  const extension=visible.presentationOnly;
  const owner=visible.name;
  return <section className="sm-revelation" aria-label="Reputation and Relationships (preview only)">
    <p className="sm-preview-tag">PREVIEW-ONLY PANEL · no approved Reputation/Relationship component exists yet</p>
    <h3>Reputation</h3>
    {!reputation.length&&!extension.some(e=>e.direction===null)&&<p className="sm-honest">No Reputation has been recognised yet. Your deeds are still being written.</p>}
    <ul>
      {reputation.map(r=><Row key={r.track} row={r} owner={owner}/>)}
      {extension.filter(e=>e.direction===null).map(e=><li className="sm-row sm-extension" key={'x'+e.track}>
        <span className="sm-row-track">{trackTitle[e.track]}</span>
        <span className="sm-stage-name">{reputationStage[e.stage]}<small>Presentation-only · beyond the eight-Game reader</small></span></li>)}
      <li className="sm-row" data-progression="PENDING"><span className="sm-row-track">Cruelty</span>
        <span className="sm-honest">Not shown in this preview</span></li>
    </ul>
    <h3>Relationships</h3>
    {!directed.length&&!extension.some(e=>e.direction)&&<p className="sm-honest">No bonds or rivalries are recognised yet.</p>}
    <ul>
      {directed.map(r=><Row key={r.track+r.direction+r.otherPlayerId} row={r} owner={owner}/>)}
      {extension.filter(e=>e.direction).map(e=><li className="sm-row sm-extension" key={'x'+e.track+e.otherPlayerId}>
        <span className="sm-row-track">{trackTitle[e.track]}<small>{owner} → {nameOf(e.otherPlayerId)}</small></span>
        <span className="sm-stage-name">{relationshipStage[e.track][e.stage]}<small>Presentation-only · beyond the eight-Game reader</small></span></li>)}
    </ul>
    {visible.view&&!visible.view.coverage.complete&&<p className="sm-honest" role="status">Some sources are not yet readable. Nothing shown is a verified zero.</p>}
  </section>;
}
