# Match `participantIds` — coverage audit, migration plan and cutover contract (preparation)

Engineering preparation, not product authority and not an executed migration. Approved direction: #218 (Organiser, 11 December). Nothing here backfills, deploys, enables a flag or switches a reader.

## What exists after increment 1
- `participantIds`: sorted, unique, valid player ids derived only from the same document's `participants` (`functions/src/domain/matchParticipants.ts`). No second authority, no separate collection.
- Written in the same transaction as every writer that creates or changes `participants`: `respondToWarRoomChallenge`, `approveMatchPlan`, `createEventWarmups`, `services/warmupLifecycle`, `services/formalDuel` (create); `adjustMainEventBattle`, `confirmMatchStarters` (roster mutation). A writer refuses (`MATCH_PARTICIPANTS_NOT_INDEXABLE`) rather than store a roster it cannot index. A source-scan test fails if a Match write carrying `participants` omits the index.
- Clients cannot write it: `firestore.rules` denies client writes to `matches` (catch-all `allow write: if false`; read is admin-only).
- `adminAuditMatchParticipantIndex` (`AOF_PARTICIPANT_INDEX_AUDIT=v1`, default off, admin): read-only, ≤200 Matches per call, cursor by document id, counts for CORRECT / MISSING / MALFORMED / DUPLICATE / STALE / NO_PARTICIPANTS and ≤10 example ids per class. Every page reports `proof: PAGE_SNAPSHOT_ONLY`.
- Existing history readers are unchanged.

## Writers not covered, to be re-audited before cutover
Production writers were enumerated by source scan (seven above). Not covered by a production code path: `scripts/native-ready-emulator-operator.mjs` (emulator tooling), pre-existing and seeded Matches, and any manual console edit. These show up as MISSING/STALE in the audit; they are never inferred correct.

## Backfill plan (to be built and reviewed as a separate increment; not run)
1. Audit all pages; record counts per state.
2. Dry-run backfill script (admin, emulator and an authorised project only): for each MISSING/STALE/MALFORMED/DUPLICATE Match whose `participants` is valid, compute the canonical array; print the planned write, write nothing. NO_PARTICIPANTS Matches are reported and left for an Organiser decision, never guessed.
3. Apply mode: idempotent, one transaction per Match that re-reads `participants` and writes `participantIds` only if still absent or different (a concurrent roster correction wins and re-derives), per-Season batches, resumable by cursor, and an audit entry per run.
4. Re-audit to zero non-CORRECT.

## Cutover contract (durable, versioned; not implemented)
A read may use the indexed query only when a coverage record `{version, auditRevision, writersUpgradedAtRevision, nonCorrectCount:0, fence}` exists and the fence still matches. A clean earlier audit alone is not proof: the fence must change whenever a Match is created or its roster changes by any path not stamped by an upgraded writer, and the reader must otherwise take the existing complete scan only within its existing bounds or return an explicit incomplete/unavailable state, never a truncated history. The indexed read must use an own-scope change token (own Matches only), keep every source, occurrence and correction fence, and the Chronicle interaction and Event evidence scans must be moved with it (they are further league-wide scans).

## Index definitions
`where('participantIds','array-contains',id).orderBy('__name__')` is validated on the emulator for pagination and completeness. The emulator does not enforce composite indexes; whether production needs a composite beyond the automatic single-field array index is **unverified until a hosted dry run** and no `firestore.indexes.json` change is made now.

## Measured: current complete collector (emulator, 11 December; `functions/tests/support/history-read-measure.mjs`)
Real `collectMyCurrentBattleHistory`, one Game per Battle, Games without recordings (so no Storage retrieval, evidence projection or revalidation of sources is represented), Firestore emulator on one developer machine. Latency is emulator latency; hosted latency will be higher and must be re-measured at the hosted gate.

| own Battles (Games) | unrelated Battles | outcome | ms | Firestore calls | docs read |
|---|---|---|---|---|---|
| 8 | 0 | OK | 882 | 72 | 86 |
| 32 | 0 | OK | 2872 | 264 | 326 |
| 64 | 0 | OK | 5728 | 522 | 646 |
| 65 | 0 | resource-exhausted (own-Game cap, no truncation) | 4880 | 453 | 516 |
| 32 | 200 | OK | 2993 | 270 | 726 |
| 32 | 300 | resource-exhausted (256 league-wide cap) | 79 | 7 | 322 |
| 64 | 1000 | resource-exhausted (256 league-wide cap) | 99 | 7 | 322 |
| 128 | 0 | resource-exhausted | 5262 | 454 | 579 |
| 512 | 0 | resource-exhausted | 83 | 7 | 322 |

Reading: about 10 documents and 8 calls per own Battle (the Game query, Event, Season and occurrence checkpoints, then revalidation), roughly 90 ms per Battle on the emulator, linear in own Battles. Unrelated Battles add 2 documents each (the scan is repeated for revalidation) and fail outright above 256 league-wide, before any own work. Linear extrapolation to 512 own Games is about 5,100 documents and 46 s on the emulator **before** Storage downloads (one per Game), evidence projection and hosted latency; that is under the existing 100 s per-read budget on the emulator, but Storage downloads (one per Game), evidence projection and hosted latency are all unmeasured and could push a mature career past it. Whether bounded reusable per-Battle summaries are needed is therefore a question for the hosted measurement, not something these figures settle. The 65, 128 and 512 rows refuse explicitly; nothing is truncated.

## Migration tooling (increment 2; built, not run anywhere)
- `adminBackfillMatchParticipantIndex` (`AOF_PARTICIPANT_INDEX_BACKFILL=v1`, admin, default off): dry run by default; `apply:true` needs `confirm: BACKFILL_MATCH_PARTICIPANT_INDEX`. Pages of at most 100 by document id. Per Match, one transaction re-reads the document and writes only `participantIds` derived from its current `participants`; a Match corrected or already indexed in the meantime is not overwritten from a stale plan. Unindexable rosters (`NO_PARTICIPANTS`) are reported, never guessed. One admin audit entry per written Match, in the same transaction as the write (an interrupted page leaves no unaudited change; if the audit cannot be written the Match is not). Idempotent: a second sweep writes nothing.
- `adminRecordMatchIndexCoverage` (same flag, needs `confirm: RECORD_MATCH_INDEX_COVERAGE`): a full bounded scan (at most 5000 Matches); records `matchIndexCoverage/current` `{version, status: COMPLETE, revision, matchCount, scanStartedAtMs, verifiedAtMs}` only if every Match is CORRECT and no drift marker is newer than the scan start; otherwise records nothing and says why.
- `flagMatchIndexDrift` (trigger, same flag): any Match written without a correct index writes one of eight `matchIndexCoverage/drift-N` shards (by Match id, to avoid contention; never skipped), any of which revokes coverage (`coverageCurrent`). Fail closed but not instantaneous: a reader at cutover must also verify what it reads and treat an unreadable coverage or drift record as unavailable.
- Operating order (separately authorised, not done): audit, dry run, apply sweep, resolve unindexable rosters, record coverage, then the reader transition (increment 3).

## Reader transition (increment 3; `AOF_PARTICIPANT_HISTORY_DISCOVERY`, unset: behaviour unchanged)
- `complete-scan`: every Match authoritative `participants` is read (projected, paginated, at most 1000, provisional); only own Matches are then read and bound into the change token, so unrelated growth no longer aborts a read. Completeness does not depend on the index. Above the bound: explicit `resource-exhausted`.
- `indexed`: queries `participantIds` only while the fence holds in that same read: coverage current, and live Match count equal to the certified count plus creations counted by the five creating writers in their own transactions (`matchIndexCoverage/fence`). Otherwise the complete scan. Any returned Match whose index disagrees with its roster also forces the scan.
- **Residual, not closed by code:** an in-place roster edit of an existing Match made outside the application writers (console, ad hoc script), with its index left stale, is invisible to the indexed query until the delayed drift trigger. Also a simultaneous out-of-band create and delete keeps the count. Both are tested or stated; `indexed` should not be enabled unless the Organiser accepts an operating rule that such edits first delete `matchIndexCoverage/current`. `complete-scan` has no such residual.
- The other league-wide scans (`chronicleInteractionService`, `eventEvidence`) and the 64-Game, evidence and response caps are not moved yet.
