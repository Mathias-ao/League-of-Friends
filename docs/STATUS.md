# Status — Age of Friends V1

**Updated 20 December 2026 · processing speed release live on EU staging.** The Organiser keeps this file current at milestones, and the implementer updates it when a merge changes what is live or pending. History is in [DEVELOPMENT-HISTORY](DEVELOPMENT-HISTORY.md), the rules in [AGENTS](../AGENTS.md), procedures in [OPERATIONS](OPERATIONS.md) and policy in the [Design Library](product/README.md).

## Phase

The major V1 features are built. The remaining work is consolidation, the owner's genuine hosted E2E, artistic polish, then launch and maintenance.

## Environments

| Environment | Project | State |
|---|---|---|
| EU staging | `age-of-friends-staging-eu` (Firestore `(default)`, `europe-west1`) | Release #418, #422 and #423 is live since 20 December: source `9ffd6eed`, tree `9793917a`, processor `322900fd…`, all 165 Functions, the worker and the website. The runtime, disclosure and Duel approval records match it. Personality and Reputation summaries are visible before the Grand Opening; Relationships stay veiled. Council V2 (#396) and the privacy rules (#397, sha256 `9bf8ebfb…`) are live. Uploads are on, and the release check passes with the normal settings file. |
| Old US staging | `age-of-friends-staging` (`nam5`) | Archived unchanged. It holds the original four recordings and accounts. |
| Production | Not yet created | The EU production project and the launch data reset are owner decisions. `.firebaserc` still names pre-EU projects. |

Not yet on staging: the Grand Opening, conditional Council disclosure and Council effects on Living History. The War Room is closed.

## Next step

**The architecture review** (below). Processing speed plan tasks 2, 3 and 3b are live on EU staging ([release report](https://github.com/Mathias-ao/League-of-Friends/pull/422)); task 4 ([#425](https://github.com/Mathias-ao/League-of-Friends/pull/425)) is in review. After the architecture review decision (below), the **owner's first genuine Warmup upload on EU staging** follows, deferred until the owner creates the next Event. Then check READY, qualification, Statistics, Activity and the veil before the Main Battle, followed by the signed-in owner exercise of Council sealing, reply and Chronicle presentation.

## Milestones (player-facing)

| Milestone | Where it stands |
|---|---|
| M1 Event journey | The owner accepted the rendered journey at #375 on 13 December, with detailed polish deferred. The hosted genuine journey is next. |
| M2 Retainer identity | Gallery, four-axis Personality and Reputation are integrated. On 19 December the owner confirmed, signed in on EU staging, that profiles show Personality and Reputation before the Grand Opening with Relationships veiled. Their presentation needs further design work (owner, later). Final portrait artwork is missing. |
| M3 Relationships | Event and recording deeds (R2, G2, B1, CH1, C1) are integrated with a common private read. Hostility, C2, weakening, dormancy and Legendary transitions are Pending. Event/recording overlap fails closed. |
| M4 Chronicle | First Inscription (owner-approved locally on 10 December), Living Chronicle, Personal Leaf and Council V2 testimony are integrated. Narration of challenges, Mercenary service and Reckoning eliminations is missing (#400). |
| M5 Living War Room | Grand Opening, Formal Duel and settlement triggers are built and off by default. They await the owner's Grand Opening. |
| M6 Living League | Not assessed. Needs the hosted E2E across several Events. |

## Open items

- **#400:** Chronicle narration of completed challenges, Mercenary service and Reckoning eliminations. The owner decides whether it is part of V1.
- **Uploads:** a real hosted recording reaching READY through gzip upload with processor `322900fd…` is not yet proven.
- **Security:** reduce the legacy Editor IAM roles (#262).
- **CI:** the random `trigger-acceptance` failures came with five emulator test files sharing one Firestore emulator at once; they now run one at a time (parallel failed 3 of 10 local runs, one at a time 0 of 10). CI is four workflows: `ci.yml` (every PR), `emulators.yml` and `worker.yml` (path-filtered), and `benchmarks.yml` (manual only).
- **Branch protection (19 December):** the `main protection` ruleset is active with no bypass. `main` cannot be deleted or force-pushed, and every change needs a pull request (no GitHub approval required) with the five `ci.yml` checks green: `functions`, `web`, `replay-tools`, `social-genuine-sources` and `scripts`. The high-risk review rule is still the reviewer's ACCEPTED comment.
- **Owner vision update (19 December, [00](product/design/00-core-identity.md)):**
  - **Veil:** the veil no longer covers Personality and Reputation. Every authenticated Retainer may see their approved profile summaries before and after the Grand Opening. Relationships and the Chronicle stay veiled.
  - **Player-driven drama:** drama that players create through league features may contribute. It carries more weight in Relationships, the Chronicle and Reputation.
  - **Done:** specs 02–04, and 08–15 with their creative companions, are current editions with both changes. The code no longer conceals Personality and Reputation before the Grand Opening: `getRetainerSummary`, `getMyLivingHistory` and `getMyRetainerStanding` serve them from the start, and the own standing carries Relationships only once the opening is authorized. EU staging shows this since release #411.
  - **Not done:**
    - The extra weight for player-driven drama is approved as a direction in [09 §11.5](product/design/09-reputation.md#115-player-driven-drama), [10 §9.4](product/design/10-relationships.md#94-player-driven-drama) and [11 §7.3](product/design/11-chronicle.md#73-player-driven-drama), but has no values yet. Roles are never declared or tracked: the league recognises them only from deeds in league features (owner, 20 December). The owner decides the revised weights.
- **Processing speed plan (owner-approved 19 December).** Uploads take 15 s (1v1) to 42 s (2v2 Chaos) on CI hardware, mostly decoding (6–16 s) and a full re-read for verification (4–9 s); hosted timing is unmeasured. A comparable public analyser takes about 2 s for a full gzip-uploaded 3.7 MB recording. Profile reads re-derive a player's whole history at about 0.5 s per Game and refuse more than 64 Games ([measurements](product/preparation/history-read-measurements.md)). Four Codex tasks, one PR each, with no change to any value players see:
  - **Build policy (owner, 19 December):** launch supports only the current AoE2 DE build, 188329 (save 68.9). Recordings from any other build are retained and shown as Pending, never rejected and never given wrong statistics. The pinned build-185872 corpus (`2d04ec6a…`) stays only as a byte-identity regression check for code changes. When a new game build ships, supporting it must be a routine step (task 5), and task 5 is done before launch.
  1. **Measure decoding** — done ([#417](https://github.com/Mathias-ao/League-of-Friends/pull/417), [benchmark](../replay-lab/measure_decode.py)). Specialised framing, one shared JSON codec per package and an empty-terrain guard give 21–34% locally with byte-identical events and statistics on all six genuine recordings (a 1v1 from 14 s to about 9 s, 2v2 Chaos from 42 s to 28 s). The decoder itself (`mgz`) takes only 1–3 s; most time is our own event building, validation and JSON, so a larger gain would need a compiled rewrite of those parts (later). The genuine 188329 recording T90Official_CC decodes completely, but `replay-tools/compatibility.json` has no 68.9/188329 entry, so four capabilities stay `unsupported_version` (Pending): queue and research requests, building placements and directed diplomacy.
  2. **Worker release** (high-risk): move the 16 helper modules the worker never imports out of the processor-revision fingerprint, delete the unused `benchmark_direct_events.py`, and add the speed-ups task 1 proved. Make 188329 the build the worker is approved for, with at least one genuine 188329 recording in the equality and regression checks, and keep recordings from other builds retained and Pending. Merged as [#423](https://github.com/Mathias-ao/League-of-Friends/pull/423) (`057926e3`) with processor `322900fd…`; live on EU staging since 20 December.
  2b. **Qualify 188329** (high-risk): qualify the four capabilities for 68.9/188329 with genuine evidence, including at least one team game (one 1v1 cannot prove team support). Report which player-facing statistics they hold back today and exactly which genuine recordings are needed; the owner supplies them. **Owner decision:** task 2 is released without 2b, with the four capabilities still Pending. [#426](https://github.com/Mathias-ao/League-of-Friends/pull/426) is blocked on a genuine recording with directed diplomacy commands.
  3. **gzip upload without base64** (high-risk): the original's SHA-256 is verified and it is stored byte for byte, proven on 188329 recordings and the 185872 corpus. Merged as [#418](https://github.com/Mathias-ao/League-of-Friends/pull/418) (`c558521f`; 81.2% smaller uploads across ten genuine recordings, byte-identical originals). Live on EU staging since 20 December through the public HTTPS Function `uploadReplayGzip` (owner-approved), which still requires a signed-in player.
  3b. **Unsupported recordings Pending, not FAILED** (high-risk, Functions): found in #418. `processReceivedRecording` keeps the original, but after permanent worker errors or exhausted retries it sets FAILED and the player sees "Recording needs attention". Under the build policy, a recording the worker rejects as an unsupported build or save version must end in a distinct Pending state ("this game version isn't supported yet"), processable later with the owner's go-ahead; genuine failures such as a corrupt file stay distinguishable. The worker's error signal is coordinated with task 2. Ships with the task 2 release.
  4. **Finished profiles stored in Firestore** (high-risk): per-Game summaries and a per-player profile document, stamped with the sources and authority they were built from and rebuilt on any mismatch.
  5. **New game builds made routine** (high-risk, after task 2, before launch): each build's entity catalogue and classifications as one generated data file; a one-command "add build" procedure that generates the catalogue, lists changes against the previous build (new units, changed costs, unclassified units), runs the regression corpus (identical output on the previous build, complete output on the new one) and writes a short report for review; a pinned regression corpus of one or two genuine recordings (1v1 and team) for the supported build; and a new-build checklist in `OPERATIONS.md`. A new build always changes the processor revision; recordings held as Pending are processed after release with the owner's go-ahead.
  - **Task 3b recovery** (merged as [#422](https://github.com/Mathias-ao/League-of-Friends/pull/422), `c238f6fb`; live on EU staging since 20 December). Both recording routes use HTTP 422 with `UNSUPPORTED_RECORDING_VERSION` to hold the immutable original as `PENDING_VERSION`. After support ships and only with owner go-ahead, recheck the current Battle pointer, authority and result in a transaction. For a current hold with no accepted result or dispute, keep the same actor and original, reset attempts to 0, clear the message and set the receipt to RECEIVED. The trigger checks bytes and authority again. If a result is already accepted, leave the player receipt held. The Emperor must use the existing open-dispute correction workflow with the retained original, including the reviewed validation and publication route for native evidence. Never requeue the player as a substitute for correction. Late Special review can still use the original without admitting statistics.
  - Any later worker release changes the processor revision, which needs the owner's approval during the release: `AOF_NATIVE_REPLAY_PROCESSOR_REVISION`, the Personality and V1 social runtime records, then the Retainer disclosure and formal Duel records that name their revisions. Uploads fail while the worker and the setting differ. A warm, larger Cloud Run worker is an owner cost decision.
- **Architecture review (owner-requested 20 December), before the first genuine upload:** two linked questions, answered with measurements and a proposal before any rework.
  1. **Compiled processing:** whether compiling the hot paths (event building, validation, JSON; the `mgz` decoder itself takes only 1–3 s) makes processing dramatically faster with byte-identical output on the genuine recordings. A further processor-revision change is cheapest before the first genuine upload, so that upload waits for this decision.
  2. **Derived-data design:** how statistics, the Chronicle, Personality, Reputation, Relationships and achievements derive from the same evidence, without redundant derivation, quickly and reliably. Tuning a requirement (an achievement threshold, a Relationship stage) must be a configuration change with a deterministic rebuild, not rework. Today only the economy balance lives in `functions/config/`; most other thresholds are in code.
- **Consolidation remaining:**
  1. Add an always-reporting gate job that summarises the path-filtered `emulators.yml` and `worker.yml` results, so they can be required too. Branch protection itself is done.
  2. Add the missing requirements: Season transition, backups, data deletion and monitoring. These are owner policy (decision 3). The spec rewrite of 02–04 and 08–15 is done.
  3. Firebase cleanup is done in the repository. Hosted projects keep the old composite indexes until an owner-run index deploy removes them. The `.firebaserc` aliases wait for the owner's decision (see [OPERATIONS](OPERATIONS.md#open-operational-items)).
  4. Old branches and stale issues. The `replay-tools` cleanup is now task 2 of the processing speed plan.

## Owner decisions outstanding

1. Council V2 (spec 15) in V1: its numbers, the one-sided Enmity gate and privacy authorization.
2. #400 in V1 or later.
3. The production project, the launch data reset and how one Season ends and the next begins. Until then a Season runs until the owner ends it, and nothing ends one automatically (owner, 20 December; no scheduled Season closure exists in the code).
4. The fate of the old US staging project and the unused projects named in `.firebaserc`.
5. Repository visibility. It is public and contains genuine recordings.
