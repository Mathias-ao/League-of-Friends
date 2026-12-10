/** Provenance label for the Silver March fixtures. The revealed surface itself is the production component. */
import React from 'react';
import type {Visible} from './model';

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
