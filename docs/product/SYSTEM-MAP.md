# Technical system map

Where each feature lives in the code and tests on `main`. Product authority is the [Design Library](README.md); live state is in [Status](../STATUS.md). A listed path shows where the code is, not that a mechanic is approved or switched on.

## Target architecture (owner-approved 20 December 2026)

New work moves the code towards four layers. Information flows one way, and each layer has one writer and one rebuild rule.

| Layer | Holds | Written by | Rebuilt when |
|---|---|---|---|
| 1. Originals | Each uploaded recording, compressed losslessly so the exact upload can be restored, with the SHA-256 of the original bytes; official results entered by the organiser | Upload Functions, organiser commands | Never changed; only the owner withdraws one |
| 2. Evidence | Replay facts, one fingerprinted record per Game with the processor revision. Testimony and declarations in separate, labelled records: Warmup Round Table actions, FFA Reckoning testimony, Council testimony, Chronicle answers, challenges and acceptances | Worker (replay facts), league commands (testimony) | A recording is read, a new approved processor revision, testimony given, revised or withdrawn |
| 3. League meaning | Season Points, Gold, Power Rating, Statistics, Personality, Reputation, Relationships, recognition, Chronicle, War Room eligibility; each result records its evidence fingerprints, processor revision and configuration version | One server-side calculator per system | Its evidence or configuration version changes, for the affected players and Events only |
| 4. Read models | One stored document per Player profile, Event page, Battle page, Leaderboard and War Room, split into public, owner-private and veiled parts | Server-only read-model builder | A layer-3 result it shows changes |

Rules:

- **One source per fact.** No system re-reads a recording or keeps its own copy of evidence. Duplicate uploads share a fingerprint and count once. Testimony is never presented as a replay fact.
- **Parameters, not algorithms.** Thresholds, weights, caps, windows and amounts live in versioned files in `functions/config/`, one per system. What counts as a deed, evidence admission, settlement, correction, privacy, revelation and auth stay in code. A configuration version is stored inactive until the owner approves it through the approval record.
- **Selective, atomic, deterministic rebuilds.** A change rebuilds only what depends on it, prepared beside the live result and switched in one step; a failed rebuild leaves the old result showing and is retryable. Missing input for one measure leaves it Pending without touching others. A Season the owner has closed stays frozen under later rebuilds unless the owner reopens it.
- **The website reads layer 4** plus the player's own private documents, and never computes league meaning. A page shows its main content from one document; secondary panels load independently with local, retryable errors.
- **Privacy and the veil are enforced by storage**: private and veiled parts are separate documents closed by the rules until revealed.
- **Compilation is optional and last**: only if the worker is still well over target after redundant work is removed, and only with byte-identical evidence.

Order of work, one or a few PRs each, every step keeping today's results identical unless the owner approves a change: (1) release #418, #422 and #423 to EU staging (done 20 December), with 188329 qualification merged in #437, release separate; (2) a 188329 test set and moving the genuine recordings to the private `aof-recordings` repository fetched by CI at a fixed commit, without rewriting history (done, #431 and #435); (3) the evidence layer; (4) configuration extraction, one system per PR; (5) stored league meaning with provenance and a rebuild queue; (6) read models for every page, building on the stored profile (#425); (7) page-speed measurement and fixes on EU staging; (8) the compilation decision; (9) the new-build routine. Steps 6 to 9 may run alongside the feature work below; steps 3 to 5 come first.

### Step 3 — evidence inventory on `e4c8d305`

Names below are storage keys and module stems under `functions/src`. A Game lives under `matches/{matchId}/games/{gameId}`. Layer numbers describe responsibility, including where one document mixes layers today.

| Current store | Writer | Readers today | Layer |
|---|---|---|---|
| Original bytes, Game `recordingIngress`, Match `recordingUpload/current` | `recordingIngress`, `uploadReplay` | upload trigger, receipt/status and retry, native validation | 1 + delivery state |
| `resultSubmissions`, `resultDisputes`, Game/Match canonical result, `resultHistory` | submit/respond, admin resolution, `recordingResult`, series finalisation and correction | Match detail, Season Points, Gold, Power Rating, Statistics, winners and finalisation | 2 declarations, 1 official decision, 3 computed outcome |
| Native Recorded Events and direct statistics blobs, legacy canonical/statistics blobs | worker via `nativeRecordingValidation` or `uploadReplay` | native review/publication, `activeNativeEvidenceRead`, `socialHistoryRead`, Statistics, enrichment | 2 observations, 3 computed measures |
| Game `nativeReplayValidationJobs`, `nativeReplayValidations` | `nativeRecordingValidation`, publication state updates | validation retry, admin review/preview, player and reviewed publication, enrichment | 2 staging only |
| Game `nativeReplayPublications`, `recordingGameClaims` by GUID | `nativePlayerRecording`, `nativeReadyPublication`, result and correction services | publish/rollback journal, duplicate checks, history and Chronicle claim checks | 2 provenance |
| Game `replaySources/{sha256}` and `activeReplayStatisticsId` + revision | `uploadReplay`, native publication, rollback/correction | Battle detail/record, replay statistics, result/occurrence, rewards, Warmups, Reckoning, Event close, Personality, social history, recognition, Chronicle | 2 selected facts and mappings, 4 embedded experience cache |
| Game `evidenceEnrichments`, `evidenceEnrichmentControl`, `evidenceEnrichmentAudit` | `legacyProgressionEnrichment` | same service resolves selection for Personality and social history, audit for traceability | 2 supplemental evidence |
| Game `rawStats` → `derivedStats` → `analysisStats` | `ingestReplayStats` → `processReplayDerivedStats` → `processReplayAnalysis` | next stage, then `rebuildReplayPlayerStatistics` | 2 imported facts → 3 calculations |
| Player `statistics/lifetime`, Season `statistics`, opponent/teammate stats | `processStatistics` | profile, directory, achievements | 3 result aggregates |
| Player `statistics/replayLifetime`, Season `replayStatistics` → `replayRecords` and lifetime `leagueRecords` | `rebuildReplayPlayerStatistics` → `replayRecordsProjection` | record rebuild, profile, directory, achievements, showcased records | 3 aggregates and records |
| Player `statistics/experienceLifetime`, Season `statisticsExperience` | `statisticsExperienceProjection` | projection refresh only. `getStatisticsExperience` collects active sources directly | 4 caches |
| Match `occurrenceAttestations`, `occurrenceRevisions`, `occurrence/current` | `commands/results/battleOccurrence` | adjudication, Event evidence, Personality and Chronicle ordering | 2 witnesses and chronology, 3 ordering |
| Event `warmupChallenges`, `warmupGuests`, `warmupByes`, `warmupSelections` | `playerWarmupChallenges`, `warmupChallenges`, `mercenaryWarmups`, `reviewWarmupBye`, `bestWarmup` | Round Table, scheduling, Event evidence, Gold, finalisation | 2 actions, 3 selection |
| `battleReckonings` | `battleReckoning` via `reckoningAuthority` | reveal scheduler, disputes, settlement, military Statistics, qualified history | 2 sealed testimony, 3 attribution |
| `privateCouncil` speech/replies and owner seals | `councilSpeech`, `myCouncil` | proceedings and owner view under audience/disclosure checks | 2 private testimony |
| Match `socialV1InvitationSlots`, audit, judgments, `chronicleRareControls`, `chronicleInscriptions` | `chronicleInteractionService`, `firstInscriptionService` | invitation validation, private Chronicle and inscription reads | 2 answers and private judgments, 3 offer limits |
| Match `chronicleRareReviewedMoments` | external review input, no production writer found in Functions | `chronicleInteractionService` checks proposed and bound incidents | 2 reviewed context |
| `challenges` and history, `warRoomContracts` and entries | create/respond War Room commands, `formalDuel` | War Room, Duel lifecycle, rewards, occurrence and history | 2 offers/responses, 3 settlement |

### Layer 2 contract

The established Game source and declaration paths hold the only current payloads. Revision records bind those documents by digest and bind replay identity by fingerprint. A missing required revision or a mismatched fingerprint makes the evidence Pending. Reconcile pre-3a documents at read time under their existing authority checks. Never use a retained shadow copy as a fallback.

For a future authorised reset, include the entire gameEvidence and declarationEvidence trees, including subcollections. Reusing an identifier with a retained R1 blocks publication. This cutover performs no reset or hosted deletion. A declaration's actor is the writer of that event. Attribute individual contributions to their authors and order repeated revisions by document creation time.


| Boundary | Rule |
|---|---|
| Replay | Worker supplies one immutable fact set. Publication binds `{schemaVersion, matchId, gameId, gameGuid, fingerprint, originalSha256, processorRevision, gameBuild, saveVersion, factsRef, coverage, slotMapping, revision}`. Reference one digest- and generation-checked artifact. Bind slot mapping to the Game separately from shared bytes. Keep one active revision per Game. |
| Identity | `fingerprint = originalSha256 + ":" + processorRevision` using lowercase hex over original bytes and the approved processor revision. Reuse identical inputs. Keep separate viewpoints as sources, resolve GUID claims and count the Game once. |
| Build policy | One versioned `supportedBuilds` list in `replay-tools/supported-builds.json`, initially only DE 188329 / 68.9. Worker and server consume the same data. Dispatch decoder and command semantics by tuple. Fixture evidence, per-measure qualification and runtime approval remain separate gates. |
| Pending | Retain original reference, known version and reason. Unsupported or unapproved input stays Pending. Once qualified and approved, the normal authorised rebuild can use the retained original without re-upload. No automatic reprocessing here. |
| Declarations | League commands write separate `{kind, subject, actor, revision, supersedes, state, visibility, sourceBinding, payload}` records. Kinds cover result claims/disputes, occurrence attestations, Round Table actions, Reckoning testimony/disputes, Council speech/replies, Chronicle answers/inscriptions, challenges and acceptances/declines. Preserve attribution and withdrawal history. |
| Reader | Extend the existing `activeNativeEvidenceRead` path into one server-only `readEvidence(scope, authority, transaction)` that resolves current bindings, verifies provenance and returns replay observations and labelled declarations separately. Adapt existing stores first, compare parallel writes before switching. Consumers keep fingerprints, never copies. Preserve private and veiled storage boundaries. |
| Rebuild | Revalidate source and declaration revisions at publication. Switch atomically, retain the last good result on failure, invalidate withdrawn inputs and mark only missing measures Pending. Compare genuine before/after results for every system before retiring old reads. |

### Build references before migration

`git grep -IlE '188329|185872' e4c8d305` finds 79 files. Names are relative to the directory in each row. Only `recording_version.py` sets upload eligibility. Team outcome admission remains narrower. Future genuine suites select `current-<build>/` and expected results by manifest. Keep one 185872 byte comparison only.

| Directory | 188329 | 185872 | Both |
|---|---|---|---|
| `.github/workflows` | — | `benchmarks.yml`, `emulators.yml` | `worker.yml` |
| `.` | `README.md` | — | — |
| `docs` | — | — | `DEVELOPMENT-HISTORY.md`, `STATUS.md` |
| `docs/architecture` | `canonical-v1-conformance-milestone.md` | — | — |
| `docs/product` | `SYSTEM-MAP.md` | — | — |
| `docs/product/preparation` | — | `02b-om-s02-water-geometry.md` | `02a-om-s01-town-centre-producer-evidence.md` |
| `docs/replay-foundation` | `cost-attestation.md`, `military-opportunity.md`, `military-taxonomy-v2.md`, `villager-request-bounds.md` | — | `README.md`, `entity-catalog-185872.md`, `gate-foundation-costs.md`, `save-68_9-compatibility.md` |
| `functions/src/engines/personalityV1` | `buildQualification.ts`, `militaryOpportunity.ts`, `militaryOpportunity188329.ts` | `privateE2EPolicy.ts` | `livingMilitaryTaxonomy.ts` |
| `functions/src/engines` | — | — | `recordingOutcome.ts` |
| `functions/tests` | `gzip-upload-emulator.mjs`, `replay-driven-flow.test.mjs`, `shared-economic-evidence.test.mjs` | `coordinated-native-journey-emulator.mjs`, `int-b-history-emulator.mjs`, `int-c2b-progression-emulator.mjs`, `native-player-upload-emulator.mjs`, `native-ready-authentic-emulator.mjs`, `native-ready-trigger-emulator.mjs`, `native-recording-emulator.mjs`, `nov9-original-fixtures.test.mjs`, `personality-auth-history.test.mjs`, `personality-context-admission.test.mjs`, `personality-original-battles-emulator.mjs`, `personality-private-e2e.test.mjs`, `personalityV1.test.mjs`, `t90-original-cohort.test.mjs` | `eu-test-authority.test.mjs`, `living-cost-attestation.test.mjs`, `living-history-v1.test.mjs`, `living-military-opportunity.test.mjs`, `personality-practical-policy.test.mjs` |
| `functions/tests/fixtures` | `recording-outcomes-188329.json` | `personality-recording-metadata.json`, `recording-outcomes.json` | — |
| `functions/tests/support` | — | `practical-personality-fixture.mjs`, `recordings.mjs` | — |
| `replay-lab` | `verify_188329.py` | `pinned_regression.py` | `compare_native.py`, `measure_decode.py` |
| `replay-lab/test` | — | `replay-lab.test.mjs` | — |
| `replay-tools` | `README.md`, `canonical_run.py`, `compatibility.json`, `cost_attestation.py`, `recording_version.py` | — | `statistics_projector.py` |
| `replay-tools/entity-catalog` | `aoe2de-188329-v2.json`, `game-data-188329-gate-foundations.json` | `aoe2de-185872-v2.json` | `README.md` |
| `replay-tools/helpers` | — | `t90_original_cohort.py`, `water_geometry.py` | — |
| `replay-tools/tests/goldens` | `ffa-188329-4.json`, `ffa-188329-5.json` | — | — |
| `replay-tools/tests` | `test_cost_attestation.py`, `test_real_replays.py`, `verify_current_recordings.py` | `test_header_compat.py`, `test_military_metric_repairs.py` | `test_entity_catalog.py` |
| `scripts` | `build-military-opportunity-table.mjs` | — | `build-aoe2-entity-catalog-v2.mjs`, `test-entity-catalog-v2.mjs` |

Documentation, the cost attestation comment and fixture data describe evidence. Runtime decisions are in the worker version gate, compatibility registry, queue scope, catalogue selection, recording outcome and Personality engines. The workflow paths include benchmarks, native packages, social canonical preparation and multiformat emulators.

### Feature work after step 5 (20 December 2026)

The features the [conformance check](../STATUS.md) found missing are new layer-3 calculators. Owner decisions: Recognition is complete at launch, with the approved requirements in [14a](design/14a-opening-mastery.md) and [14b](design/14b-attainment-requirements.md); the Grand Opening waits for the full War Room catalogue; the three-source rule in [15](design/15-council-chronicle-living-history-integration.md). Each task is one or a few PRs, finished and merged before the next starts. **Evidence** tasks change the worker, so each needs a processor revision and owner approval at release. They are built from theory with synthetic positive and nearest-miss tests ([14b §1](design/14b-attainment-requirements.md)); each new method stays Pending until a genuine current-build recording, public or from league play, confirms it. Batch evidence tasks into as few worker releases as practical. Independently qualified routes still ship.

| Task | What | Depends on | Owner input |
|---|---|---|---|
| E1 | Directed diplomacy on 188329 (#426), and the effective alliance (mutual Ally kept 10 minutes) | Step 2 | None: the two Nomad recordings qualify it |
| E2 | Recognition evidence for 14b: proof by later use of a building, projected research completion, own-TC deletion, trade-route orders, King garrison orders, Ground Covered, map-size classes, tribute after the fee; and the Seal of Prosperity and Gilded Dominion composites | Step 3 | Genuine confirmation later |
| E2b | Warfare medal evidence: defensive response and attacker attribution, contested building campaign, severe need and intervention, king-kill attribution, trade-targeted raids, sustained participation, Wonder and monument state, relic custody | Step 3 | Genuine confirmation later |
| E3 | Opening Mastery evidence: deer pushing, amphibious landing, connected water and multi-pond, forward Dock fishing, multi-TC workload, Pre-Mill continuation | Step 3 | Genuine confirmation later |
| E4 | Trophy Race evidence: comparable Fast Castle timing, Wonder completion | Step 3; shares Wonder evidence with E2b | Genuine confirmation later |
| E5 | Deed evidence: R4 de-escalation, H2 experienced antagonism, B2 material assistance (tribute after the fee), EX1 Strict Treachery (recorded betrayal, settled by the Chronicle), C2 exploiting vulnerability | Step 3; EX1 needs E1 | Genuine confirmation later |
| F1 | Recognition configuration version 1: move the 14a and 14b numbers into `functions/config/`, reconcile the registry (add Boom, keep stable IDs) | Steps 4 and 5 | Approve the config version |
| F2 | The 21 missing competitive records | F1 | None |
| F3 | Distinctions and ranks, Opening Mastery rank tables and the hidden Three Schools | F1; higher ranks need E3 | None |
| F4 | The 14b Commendation bars: rates per 30 minutes, best-Game building measures, at most 2 cards per category, the record entries fed with published history | F1 | None |
| F5 | The Seal of Prosperity and The Gilded Dominion (The Last Standard and The Unbroken exist) | F1, E2 | None |
| F13 | Council under the three-source rule: grievances open only from recorded data; Council statements public to the whole league from the start | Step 6 read models | None (rules change: high-risk review) |
| F14 | Significant-event announcement framework ([13](design/13-ui-ux.md)): floating window met first on entering a surface; the epic sound added near launch | Step 6 | The sound |
| F6 | The eight warfare medals and Holy Cross, with the Chronicle merit assessment, invitations and endorsements ([14 §§10–14](design/14-achievements-awards-honours.md#10-warfare-high-distinctions--common-qualification-contract)). Shown locked until the Chronicle opens | F1, E2b | None |
| F7 | Fast Castle and Wonder Trophies changing hands within a Season; Master of the Three Schools | F3, E4; trophy holding needs F12 | None |
| F8 | Missing deeds, dormancy and stage V transitions, with the player-driven drama weights | Step 5, E5 | **Decision:** drama weights; Council V2 numbers |
| F9 | War Room: The Upset, Grudge Match (formerly Grievance), Feud, Trial of Supremacy, Brothers in Arms, Against the Odds (Gold handicaps for either side, Power Rating gap blocker with Emperor override, announcement and sign-up through F14; its rating effect waits for a validated method in [06](design/06-power-rating.md)), both Trophy Races, The Last Contest, Battle to the Death, legendary recognition and the Slayer persona | F8, E4, F7, F14 | **Decision:** handicap prices and the rating gap |
| F10 | Chronicle narration of challenges, Mercenary service and eliminations; confirm Record of Deeds | F9 for challenge narration | **Decision:** #400 in V1 |
| F11 | Final portrait, medal and ceremonial artwork | F1 identities | Artwork |
| F12 | Season end and transition | Step 5 | **Decision:** Season transition policy |

**Order of work (one task at a time):**

1. Finish what is in flight: E1 (done, #437, live on EU staging 21 December), the stored profile (#425), and **large recordings**: a genuine current-build recording whose direct statistics expand to 151 MB fails the 64 MiB detail limit (found in #443, existing before it). Fix how large statistics are stored or split, without raising limits blindly and without changing results.
2. Architecture steps 3, 4 and 5.
3. **Launch path:** F1, F4, F2, then E3 with F3, E2 with F5, E4 with F7, then F13, F14, F12 if a Season must end before launch, F11, and the announcement sound last.
4. **Grand Opening path:** E5, F8, E2b with F6, F9, then F10 if kept.

Steps 6 to 9 run alongside where a task needs them (F13 and F14 need step 6).

Proposed speed targets (the acceptance bar for steps 6 and 7, to be measured on EU staging): a recording upload confirmed within a few seconds; a typical Game read into evidence in under 10 s, with "Recorded, processing" shown at once; league meaning updated within seconds of the evidence; a Player, Event or Battle page's first content well under 1 s regardless of history length.

| Feature | Backend starting points | Frontend starting points | Focused existing tests |
|---|---|---|---|
| Season / leaderboard | `functions/src/commands/seasons/{createSeason,activateSeason,enterSeason}.ts`; `functions/src/engines/seasonPoints.ts`; `functions/src/triggers/seasonPoints.ts`; `functions/src/queries/seasonCompetitionRecord.ts` | `web/src/ui/Views.tsx`; `web/src/ui/SeasonAdministration.tsx`; `web/src/domain/seasonPoints.ts`; `web/src/ui/seasonStandingsRefresh.ts` | `functions/tests/season-points{,-integration}.test.mjs`; `season-standings-bootstrap.test.mjs`; `web/tests/season-points.test.ts` |
| Event setup / timing / main plan | `functions/src/commands/events/{createEvent,manageEvent,manageEventRoster,generateMatchPlan,approveMatchPlan,adjustMainEventBattle,checkIn,confirmMatchStarters}.ts`; `functions/src/services/{eventTiming,eventManagementState}.ts`; `functions/src/engines/{eventTimetable,eventGameSettings}.ts` | `web/src/ui/{EventEditor,EventAdministration,EventLifecycle,EventDetails,WarmupSettingsEditor}.tsx`; `web/src/domain/eventAdministration.ts` | `functions/tests/event-management.test.mjs`, `event-timetable-v2.test.mjs`, `event-timing.test.mjs`, `recording-ingress-event-races.test.mjs`; `web/tests/event-administration-interactions.test.ts` |
| Warmup / Round Table | `functions/src/commands/events/{playerWarmupChallenges,warmupChallenges,adjustWarmupPairings,createEventWarmups}.ts`; `functions/src/services/{ordinaryWarmupReservations,warmupLifecycle,bestWarmup}.ts`; `functions/src/engines/{eventWarmupChallenge,warmupAdjustment}.ts` | `web/src/ui/{EventWarmupChallenges,RoundTableSeats,EventWarmupNote}.tsx`; `web/src/ui/RoundTable.css` | `functions/tests/player-warmup-challenges.test.mjs`, `player-warmup-rules-emulator.mjs`, `recording-ingress-event-races.test.mjs`; `web/tests/event-experience.test.ts` |
| Main conclusion | `functions/src/commands/events/finaliseEvent.ts`; `functions/src/{engines,services}/eventFinalisation.ts`; `functions/src/services/eventRoundoff.ts`; `functions/src/queries/getEventDetail.ts` | `web/src/ui/{EventDetails,EventLifecycle,EventRoundoffShowcase,EventTreasury}.tsx` | `functions/tests/event-lifecycle.test.mjs`, `event-roundoff-showcase.test.mjs`, `event-detail-sections.test.mjs`; `web/tests/event-details.test.ts` |
| Gold | `functions/src/engines/{eventEconomy,eventGoldReconciliation,eventTreasury,rewardEngine}.ts`; `functions/src/commands/processing/processMatchRewards.ts` | `web/src/ui/EventTreasury.tsx` | `functions/tests/event-economy.test.mjs`, `event-treasury.test.mjs`, `season-points-integration.test.mjs` |
| Power Rating | `functions/src/engines/powerRatingEngine.ts`; `functions/src/commands/processing/processPowerRatings.ts`; `functions/src/commands/admin/setPowerRatingConfig.ts` | `web/src/data/FirebaseLeagueRepository.ts` (shared read/callable seam) | `functions/tests/power-rating-foundations.test.mjs` |
| Recording / statistics | `functions/src/commands/statistics/{uploadReplay,publishNativeReady,processReplayDerivedStats}.ts`; `functions/src/services/{recordingReceiptEvent,statisticsGateway,statisticsExperienceProjection}.ts`; `functions/src/engines/{activeNativeStatisticsSource,statisticsExperience,statisticsQualification}.ts`; `replay-tools/statistics_projector.py`, `replay-tools/statistics_direct_shared.py` | `web/src/ui/{BattleStatistics,SeasonStatisticsHallV2}.tsx`; `web/src/domain/{battleStatistics,seasonStatistics}.ts` | `functions/tests/native-player-upload-emulator.mjs`, `statistics-qualification.test.mjs`, `statistics-pending-source.test.mjs`, `statistics-experience.test.mjs`; `web/tests/season-statistics-semantics.test.ts`, `statistics-interactions.test.ts` |
| Personality | `functions/src/engines/personalityV1/`; `functions/src/integration/personalityHistory.ts`; `functions/src/queries/getMyPersonalityHistory.ts` | `web/src/ui/PrivatePersonalityHistory.tsx` | `functions/tests/personality-auth-history.test.mjs`, `personality-live-evidence.test.mjs`, `personality-practical-policy.test.mjs`, `personality-original-battles-emulator.mjs`; `web/tests/private-personality-history.test.ts` |
| Reputation | `functions/src/integration/reputationEvidenceV1.ts`; shared `functions/src/engines/socialV1History/history.js` | shared authenticated player detail/read seams | `functions/tests/reputation-evidence-246.test.mjs` |
| Relationships | `functions/src/engines/{relationshipEngine,relationshipAtomicPlan}.ts`; `functions/src/integration/relationshipsEvidenceV1.ts`; shared `functions/src/engines/socialV1History/history.js` | `web/src/ui/RelationshipQualificationReview.tsx`; `web/src/domain/relationshipQualificationReview.ts` | `functions/tests/relationship-engine-v2.test.mjs`, `relationship-atomic-rebuild-247.test.mjs`, `relationships-evidence-247.test.mjs`; `web/tests/relationship-chronicle.test.ts` |
| Chronicle | `functions/src/engines/playerChronicle{Core,Narrative,Storylets}.js`; `functions/src/queries/{getPlayerChronicle,getMyPrivateChronicle,chronicleInteractionService}.ts`; `functions/src/engines/{chronicleRareSelector,chronicleHostedSkill}.ts` | `web/src/ui/{PlayerChronicleBook,PrivateChronicleInteractions}.tsx`; `web/src/domain/{chronicleReadHistory,privateChronicleInteractions}.ts` | `functions/tests/player-chronicle-core.test.mjs`, `player-chronicle-ledger-e1.test.mjs`, `chronicle-v1e-auth-emulator.mjs`, `chronicle-v1e-interaction-policy.test.mjs`; `web/tests/private-chronicle-interactions.test.ts` |
| War Room | `functions/src/queries/getWarRoom.ts`; `functions/src/commands/challenges/{createWarRoomChallenge,respondToWarRoomChallenge,warRoomMutationGate}.ts`; `functions/src/commands/processing/processMatchRewards.ts` | `web/src/ui/WarRoom.tsx`; `web/src/domain/warRoom.ts` | `functions/tests/war-room-safe-access.test.mjs`, `war-room-legacy-reward-fence.test.mjs`; `web/tests/war-room.test.ts` |
| Navigation / notices | `functions/src/queries/getEventDetail.ts` and relevant authorized query | `web/src/ui/{App,Views}.tsx`; `web/src/ui/detailNavigation.ts`; `web/src/domain/{frontPageNotices,frontPageNoticeExtras}.ts`; shared `web/src/data/FirebaseLeagueRepository.ts` | `web/tests/detail-navigation.test.ts`, `event-plaque.test.ts`, `event-details.test.ts` |
| Gold policy and settlement | `functions/config/economy-balance.json`, `functions/src/engines/{eventEconomyBalance,operationalEventGold,powerRatingBinding}.ts`, `functions/src/services/{operationalEventGold,operationalStreakGold,refreshMainBattleGoldTerms}.ts`, `functions/src/triggers/seasonPoints.ts`, `functions/src/integration/competitiveStreakHistory.ts`, `functions/src/commands/events/{approveMatchPlan,adjustMainEventBattle,confirmMatchStarters,playerWarmupChallenges}.ts` | `web/src/ui/EventTreasury.tsx` | `functions/tests/{event-economy-balance,operational-event-gold,event-economy,event-treasury,power-rating-foundations}.test.mjs`, `functions/tests/operational-event-gold-emulator.mjs` |
| FFA Reckoning, Gold and Military Statistics | `functions/src/commands/events/battleReckoning.ts`, `functions/src/services/reckoningAuthority.ts`, `functions/src/engines/{battleReckoning,reckoningStatistics}.ts`, `functions/src/triggers/{seasonPoints,warmupSchedule}.ts`, `firestore.rules` | `web/src/ui/{BattleReckoning,ReckoningStatistics}.tsx` | `functions/tests/battle-reckoning.test.mjs`, `functions/tests/{battle-reckoning,final-event-reckoning}-emulator.mjs` |
| Warmup Bye | `functions/src/commands/events/reviewWarmupBye.ts`, `functions/src/services/{warmupBye,operationalEventGold}.ts` | — | `functions/tests/final-event-reckoning-emulator.mjs` |
| Mercenary Matches and retained Event evidence | `functions/src/commands/events/mercenaryWarmups.ts`, existing `warmupChallenges` correspondence, `functions/src/services/{warmupLifecycle,bestWarmup,operationalEventGold,reckoningAuthority}.ts` | `web/src/ui/{EventWarmupChallenges,EventLifecycle,EventTreasury}.tsx` | `functions/tests/mercenary-warmup-emulator.mjs`, `functions/tests/final-event-reckoning-emulator.mjs`, `web/tests/RoundTable.test.ts` |
| Imperial Verdict | `functions/src/services/{eventRoundoff,eventFinalisation}.ts` | `web/src/ui/{EventDetails,EventRoundoffShowcase,EventTreasury}.tsx` | Existing Event detail/roundoff and Treasury regressions, plus affected Reckoning tests. |
| First Inscription | `functions/src/engines/{firstInscription,firstInscriptionCatalogue}.ts`; `functions/src/queries/{firstInscriptionService,firstInscriptionCallables}.ts` | `web/src/ui/FirstInscription.tsx`; `web/src/domain/firstInscription.ts` | `functions/tests/first-inscription.test.mjs`, `first-inscription-emulator.mjs` |
| Council and Command Post | `functions/src/queries/{councilSpeech,myCouncil}.ts`; `functions/src/engines/socialV1History/councilTrial.js` | `web/src/ui/{CommandCouncil,CouncilField,CouncilRecord}.tsx`; `web/src/domain/council.ts` | `functions/tests/council.test.mjs`, `council-v2.test.mjs`, `council-emulator.mjs`, `council-rules-emulator.cjs` |
| Living History (Personality evidence) | `functions/src/engines/personalityV1/{livingHistoryConfig,livingHistoryMeasures}.ts`; `functions/src/integration/{livingHistoryEvidence,livingHistoryProjection,livingHistoryView,sharedEconomicEvidence}.ts`; `functions/src/queries/getMyLivingHistory.ts` | `web/src/domain/livingHistory.ts` | `functions/tests/living-history-v1.test.mjs`, `living-history-event-evidence.test.mjs`, `living-cost-attestation.test.mjs`, `living-military-opportunity.test.mjs`, `living-history-emulator.mjs` |
| Retainer identity and Grand Opening | `functions/src/domain/{retainerStanding,grandOpening}.ts`; `functions/src/queries/{getMyRetainerStanding,getRetainerSummary}.ts`; `functions/src/services/grandOpeningReadiness.ts`; `functions/src/commands/admin/openWarRoom.ts` | `web/src/ui/{RetainerGallery,RetainerPortrait,GrandOpening,GrandOpeningAdmin}.tsx`; `web/src/domain/{retainerStanding,retainerSummary,grandOpeningAdmin}.ts` | `functions/tests/retainer-standing.test.mjs`, `retainer-summary.test.mjs`, `grand-opening.test.mjs`, `grand-opening-command.test.mjs` |
| Living War Room and Formal Duel | `functions/src/{commands/challenges,domain,services}/formalDuel.ts` | `web/src/ui/{LivingWarRoom,ImperialWarRoom,WarRoomIconostasis,WarRoomDuels,WarRoomRelationships}.tsx`; `web/src/domain/{warRoomDuel,warRoomPresentation}.ts` | `functions/tests/formal-duel.test.mjs`, `formal-duel-lifecycle.test.mjs`, `formal-duel-emulator.mjs` |
| Recognition (Last Standard, Unbroken, honours) | `functions/src/queries/{getMyUnbroken,getMyHonoursPreview}.ts`; `functions/src/integration/privateHonoursPreview.ts` | `web/src/ui/{RecognitionShelf,PrivateHonoursPreview}.tsx`; `web/src/domain/recognition.ts` | `functions/tests/last-standard.test.mjs`, `unbroken.test.mjs`, `unbroken-emulator.mjs` |
| Battle Ledger | shared Battle detail reads (`getActiveNativeBattleDetail`, `getActiveNativeBattleRecord`) | `web/src/ui/{BattleLedgerCourse,BattleLedgerMuster,BattleLedgerArt,LedgerDiplomacy}.tsx`; `web/src/domain/{battleLedger,ledgerDiplomacy}.ts`; `web/battle-ledger.tsx` | `web/tests/battleLedger.test.ts` |

**Recognition:** start from the [award and record registry](../design/awards-records-v2-registry.json) (design-era; reconcile against spec 14 when used), current Statistics reads and the Chronicle judgment seam above. Keep qualification and entitlement independent. Pair shared producer changes with the source and correction tests of the affected measurement.

**Chronology and balance:** reuse `functions/src/integration/battleOccurrence.ts`, `socialScheduleOrder.ts` and current canonical result readers. Extend `functions/config/economy-balance.json` and its validator patterns for a common versioned owner surface. The shared reader must preserve Pending and private evidence boundaries.

For balance editing see [the existing guide](../design/economy-balance.md). Do not use the proposed configuration as activation authority. Sol's targeted review covers automatic legacy invalidation across Match, source and ledger handler delivery, not hosted Eventarc delivery. Reuse that acceptance for unchanged code, and test affected risks when changing it.

## Test entry points
- Functions: Node 22; `npm ci --prefix functions`; `npm run build --prefix functions`; `npm test --prefix functions`. For selected compiled backend test: `node --test functions/tests/<file>.test.mjs` from root after build, subject to fixture working-directory requirements. Prefer the package working directory for focused tests.
- Web: `npm ci --prefix web`; `npm run build --prefix web`; `npm test --prefix web`. Focused test from web directory: `node --import ./tests/register-assets.mjs --import tsx --test tests/<file>.test.ts`.
- Emulator scripts are not normal unit tests. Follow their existing workflow setup, pinned genuine recordings and source requirements; do not substitute synthetic fixtures for genuine qualification.
- Shared contracts in `contracts/social-v1/`; recording and social authority and corrections require targeted independent review. This map never authorizes weakening privacy or source qualification.
