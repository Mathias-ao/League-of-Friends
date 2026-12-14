import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readDeclarations, type Declarations } from '../domain/ledgerDiplomacy';
import type { GameRecord, LeagueRepository } from '../domain/league';
import type { GameStatistics } from '../domain/statistics';

export function LedgerDiplomacy({
  repository,
  record,
  viewerId,
  game,
  enabled,
  sample,
  children,
}: {
  repository?: LeagueRepository;
  record?: GameRecord;
  viewerId?: string;
  game: GameStatistics;
  enabled: boolean;
  sample?: Declarations;
  children: (rows?: Declarations) => ReactNode;
}) {
  const [rows, setRows] = useState<Declarations>();
  const [state, set] = useState<'ready' | 'loading' | 'failed'>('ready');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const history = sample ?? rows;
  const load = async () => {
    if (!repository || !record || !viewerId || state === 'loading') return;
    const controller = new AbortController();
    active.current = controller;
    set('loading');
    try {
      const result = await readDeclarations(repository, game, record, controller.signal, viewerId);
      if (!controller.signal.aborted) {
        setRows(result);
        set('ready');
      }
    } catch {
      if (!controller.signal.aborted) set('failed');
    }
  };
  return (
    <>
      {enabled && (
        <div className="bl-declarations">
          {history ? (
            <span>
              {Array.from(history.values()).reduce((n, list) => n + list.length, 0)} recorded declarations · Orders
              show requests, not effective alliances.
            </span>
          ) : repository ? (
            <>
              <button disabled={state === 'loading'} onClick={load}>
                {state === 'loading'
                  ? 'Reading declarations…'
                  : state === 'failed'
                    ? 'Retry diplomacy'
                    : 'Load diplomacy orders'}
              </button>
              {state === 'failed' && <span role="status">No verified history available.</span>}
            </>
          ) : (
            <span>Diplomacy orders unavailable for this source.</span>
          )}
        </div>
      )}
      {children(enabled ? history : undefined)}
    </>
  );
}
