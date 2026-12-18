# Age of Friends

**Age of Friends** is a private, persistent Age of Empires II: Definitive Edition league for friends. Real games become standings, statistics, achievements, player identities, rivalries, War Room activity and a shared league history.

The technical repository retains its original name, **League of Friends**.

## Project status

The repository contains a substantial Firebase backend and replay-analysis foundation. It is beyond the original “Phase 2 backend foundation” label, but it is not yet a production-ready application.

Implemented foundations include:

- a Node.js 22 and TypeScript Firebase Functions backend;
- membership, seasons, event signup/check-in and flexible match planning;
- canonical Game results, disputes, corrections and versioned processing jobs;
- rewards, ratings, statistics, records, achievements, activity and the existing rivalry engine;
- War Room challenges and read-model queries;
- a Python `mgz-fast` replay adapter, CanonicalReplay v1 (schema 1.1.0) export and golden conformance tooling;
- derived replay statistics and Match Analysis through V1.4;
- player-facing brand, Season I and Event I content.

Ordinary native AUTO upload integration and authenticated read-only Social Evidence V1a are merged in source (PRs #119/#120), but full staged/cloud/browser acceptance, activated social progression and production release are **not** established. The older relationship engine predates the approved split between player-owned **Reputation (Gallantry / Cruelty / Chivalry)** and directional pair **Relationships (Rivalry / Hostility / Bond)**. **Treachery** is an exceptional qualified turning-point event, not a Reputation track. See the [17 October V1 Social Launch Roadmap](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/SOCIAL-V1-LAUNCH-ROADMAP-2026-10-17.md).

## Start here

Every task should begin with the latest `main` branch and these sources:

| Source | Authority |
|---|---|
| [`docs/project/CORE-IDENTITY.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/CORE-IDENTITY.md) | Lasting product rules, including the authoritative [Season event contract](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/CORE-IDENTITY.md#season-event-contract). |
| [`docs/project/PROJECT-CONTINUITY.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/PROJECT-CONTINUITY.md) | Project identity, locked decisions, source authority and cross-workstream rules. |
| [`docs/project/CURRENT-STATE.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/CURRENT-STATE.md) | Implemented state, known gaps, open decisions and routing for the next task. |
| [`docs/project/SOCIAL-V1-LAUNCH-ROADMAP-2026-10-17.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/SOCIAL-V1-LAUNCH-ROADMAP-2026-10-17.md) | Integrated social V1 launch goal, six worker findings, evidence limitations, critical path and owner approvals. |
| [`docs/project/ORGANISER-2-HANDOVER-2026-10-17.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/ORGANISER-2-HANDOVER-2026-10-17.md) | Organizer handover, current code checkpoint and next worker delegation. |
| Current code and configuration | Implemented behavior. Code outranks a stale implementation description. |
| [`docs/architecture/`](docs/architecture/) | Firestore, statistics and replay extraction contracts. |
| [`docs/design/statistics-experience.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/design/statistics-experience.md) | Player-facing Battle/Event/Player/Season statistics structure, records, Economy presentation and relationship-system boundaries. |
| [`docs/replay-foundation/`](docs/replay-foundation/) | Replay research, CanonicalReplay schema pointer and TownBell capability traceability. |
| [`branding/site.json`](branding/site.json), [`seasons/`](seasons/), [`events/`](events/) | Player-facing brand and persisted season/event content. |

The authority order and fresh-task procedure are defined in the continuity file. Old chats are historical context only after their decisions have been recorded here.

## Locked direction

- Competition and data truth come first; narrative must be earned from real match evidence.
- Admins handle exceptions while automation runs the normal flow.
- A **Match** is a league encounter and contains one or more **Games**. One `.aoe2record` describes one Game.
- Original recordings are retained permanently by content hash. Derived output must be reproducible.
- Parser facts, deterministic reconstruction, inferred analysis and league scoring are separately versioned layers.
- Players upload the replay after a Game; they do not manually enter statistics.
- Results normally become final directly and retain a small dispute option. Only one active result contributes.
- Season Events follow the [core Season event contract](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/CORE-IDENTITY.md#season-event-contract): week-before warmups, guest challenge before AI fallback for an odd roster, standings-based uneven main teams, and validated updates without waiting for Emperor finalisation. See CURRENT-STATE.md for implementation gaps.
- Authentication UID, durable league `playerId`, external profile ID, replay slot and object instance ID are different identities.
- League Points, War Room Points and Gold are separate systems.
- Player-owned Reputation tracks are **Gallantry, Cruelty and Chivalry**; separate directional pair Relationship tracks are **Rivalry, Hostility and Bond**. Exceptional Treachery is a distinct event/Relationship interpretation, not a Reputation track. Detailed qualitative SOC/REL rules are approved; numeric progression and source-proven qualifications remain unconfigured, and the older engine must not be reused as if it were the approved successor.
- Player portraits reflect sustained production commitment across recent and lifetime evidence, with confidence and hysteresis.

## Current competition

- **Season I:** The Fiefdom of Bad Neighbors.
- **Event I:** The War for Lombardia — 4v4, Lombardia, Standard Victory.
- Attendance contingencies may produce asymmetric teams or FFA. Match planning, drafting and replay analysis must use the approved Game shape instead of assuming the advertised format.
- **Event II direction:** multiple 2v2 Mediterranean matches with naval play and players sharing a landmass. Its final persisted configuration is still outstanding.

## Replay direction

The extraction requirements are settled in [`docs/architecture/replay-extraction-contract-v1.md`](docs/architecture/replay-extraction-contract-v1.md). Parser implementation is a later workstream.

CanonicalReplay v1 is the durable evidence contract; the current explicit schema revision is 1.1.0. See [extraction and conformance](replay-tools/README.md) for the completed slice and qualification limits. The 320 TownBell-shaped capabilities remain a benchmark and projection catalogue. Queue commands prove requested production, not completed units; exact trained/live-unit claims require an independently qualified state source. Match Analysis V1.4 consumes existing canonical facts and must not trigger corpus reparsing by itself.

## Repository map

```text
branding/                  Player-facing brand configuration
docs/project/              Continuity, status and task routing
docs/architecture/         Backend and replay contracts
docs/replay-foundation/    Preserved replay research and capability matrix
docs/design/               UI/product design decisions
events/                    Modular player-facing event content
seasons/                   Modular player-facing season content
functions/                 Firebase Functions backend (TypeScript)
replay-tools/              Python replay adapter and canonical schema
scripts/                   Emulator, ingestion, corpus and smoke-test tools
```

## Local development

A production Firebase project is not committed. Use the Emulator Suite with a demo project ID.

```bash
npm --prefix functions install
npm --prefix functions run build
firebase emulators:start --project demo-league-of-friends
```

For rapid statistics iteration without Firebase or the player website, run the development-only **AoF Replay Lab**:

```bash
npm --prefix replay-lab start
```

It extracts CanonicalReplay once, then recalculates statistics from retained canonical evidence without reparsing the recording. See [`replay-lab/README.md`](replay-lab/README.md).

Replay installation and corpus instructions are in [`README-TEST.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/README-TEST.md). V1.4 analysis instructions are in [`README-MATCH-ANALYSIS-V1_4.md`](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/README-MATCH-ANALYSIS-V1_4.md). Never commit service-account keys, replay files containing private player data, or other secrets.
