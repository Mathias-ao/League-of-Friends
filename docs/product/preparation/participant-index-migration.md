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
