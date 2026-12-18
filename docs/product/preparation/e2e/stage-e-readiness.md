# Stage E — isolated staging readiness and release checklist

Prepared 12 December 2026 from source main `1509d11c`, by offline reading of the repository and the GitHub record. No cloud project was inspected. It authorizes no deployment, activation, policy, account or test write. Acceptance cases stay in the [programme](README.md) and [catalogue](catalogue.md); this page only says what must be true before they can be run.

## Verdict

**NO-GO for the first owner E2E.** The hosted state is unverified, no current release authority covers it, and main has one release defect: `settleWarRoomDuelOnMatch` and `settleWarRoomDuelOnGame` set no region, so they would deploy to `us-central1` and run on every Match and Game write even with the Duel off. [#372](https://github.com/Mathias-ao/League-of-Friends/pull/372) fixes it; the release commit must include it.

| Fact | Basis |
|---|---|
| Target is `age-of-friends-staging-eu`, `europe-west1`, with `(default)` Firestore | [#264](https://github.com/Mathias-ao/League-of-Friends/issues/264) |
| Old `age-of-friends-staging` and production `league-of-friends-cc274` stay untouched | #264, `.firebaserc` |
| Owner authorized deploying `429932a3` to EU staging on 29 November | [record](https://github.com/Mathias-ao/League-of-Friends/issues/264#issuecomment-7253629895); it says accounts, a Season and Events already existed there |
| No completion, recording acceptance or hosted pass for that release was found on #218 or #264 | search of both |
| Main is 284 commits past `429932a3`: `firestore.rules`, `replay-tools` and Functions changed; `firestore.indexes.json` did not | git diff |
| That authorization names that commit. It does not cover a later one | the record itself |

The 15 October manual test stopped at recording upload ([closeout](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/testing/staging-manual-e2e-closeout-2026-10-15.md)). No successful hosted upload is on record since.

## 1. Owner decisions, in order

| # | Decision | Needed for |
|---|---|---|
| O1 | Report what the 29 November release left in EU staging (or authorize a read-only inventory of it) | Everything below |
| O2 | Authorize one new exact commit for EU staging, with its worker image, Functions, rules and website | First E2E |
| O3 | Choose the features switched on for it (section 3). Proposed minimum: recording upload, private reads, First Inscription | First E2E |
| O4 | Release the Event Gold policy `FINAL_EVENT_1` (still `PROPOSED`) for the test Season, or accept that the programme's Gold oracle does not apply | M01–M03 Gold |
| O5 | Re-approve the runtime policy records at the new processor revision, and decide whether Living History Personality gets its own approval | M03.05 |
| O6 | Accept a fresh test Season in the existing project, including whatever ratings and accounts carry over, or another clean baseline | M00.06–08 |
| O7 | Budget, stop limit and who operates the console | First E2E |

No friends are invited, linked or notified at any step.

## 2. Release artifacts

One source commit for all of them. Record each privately; publish only redacted results.

- [ ] Full 40-character commit, mandatory CI green on it, independent acceptance.
- [ ] Worker image built from `replay-tools/Dockerfile.staging`; image digest and processor fingerprint (64 hex).
- [ ] Functions build (`npm run build` in `functions/`), `AOF_DEPLOY_GIT_SHA` equal to the commit.
- [ ] `firestore.rules`, `firestore.indexes.json`, `storage.rules`.
- [ ] Website built in staging mode, `VITE_AOF_COMMIT_SHA` equal to the commit, checked with `node scripts/verify-staging-web-env.mjs web/.env.staging.local`. The check needs the `AOF_STAGING_APPROVED_WEB_APP_ID` environment pin and an explicit `VITE_AOF_STAGING_E2E`; add `--for-manual-e2e` when that is `true`.
- [ ] Operator manifest from `scripts/manual-e2e-preflight.mjs`. It records attestations only and proves nothing about the cloud.

## 3. Runtime configuration

Everything is off when unset. Set only what O3 names.

### Always required

- Every command passes `--project`: without it the `.firebaserc` default, `league-of-freinds`, is targeted.
- Project variables exactly `age-of-friends-staging-eu`, region `europe-west1`, no emulator variables.
- Functions identity `aof-functions-eu@…`, never the default compute identity.
- Secrets `REPLAY_WORKER_AUTH_TOKEN` and `EMPERORS_FAVOR_HMAC_KEY`.
- `REPLAY_BUCKET`, `REPLAY_WORKER_URL`, `STEAM_AUTH_ALLOWED_ORIGINS`.

### Recording upload (needed for any Battle)

| Setting | Value |
|---|---|
| `AOF_NATIVE_PLAYER_UPLOAD` | `recorded-events-v1` |
| `AOF_NATIVE_REPLAY_PROJECT` | the staging project |
| `AOF_NATIVE_REPLAY_PROCESSOR_REVISION` | the image's fingerprint |
| `AOF_ACTIVE_NATIVE_PLAYER_READS`, `AOF_ACTIVE_NATIVE_SOCIAL_READS` | `1` |
| `AOF_NATIVE_PLAYER_UPLOAD_SCOPE` | `eligible-games-v1`, so each new Game needs no redeploy; the alternative is the exact-Game allowlist |

### Depends on the test Season ID

`adminCreateSeason` generates the ID, so these can only be set **after** the Season exists. Plan a second Functions configuration step.

- Gold (O4): `AOF_EVENT_GOLD_SEASON`, `AOF_EVENT_GOLD_FINGERPRINT`, `AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS`.
- Automatic Event conclusion (M02.08): `AOF_EVENT_AUTOMATIC_VERDICT_SEASON`. Without it use `adminFinaliseEvent` and record M02.08 as not exercised.
- Streak Gold, only if wanted: `AOF_EVENT_STREAK_PROJECT`, `AOF_EVENT_STREAK_SEASONS`, `AOF_EVENT_STREAK_AUTHORIZED_POLICIES`.

### Player features

| Feature | Settings |
|---|---|
| First Inscription (M00.04) | `AOF_FIRST_INSCRIPTION_V1=enabled`, `VITE_AOF_FIRST_INSCRIPTION=enabled` |
| Owner-private history and Personality (M03.05) | `AOF_INT_V1_PRIVATE_READS=source-v1`, `AOF_INT_V1_PRIVATE_HISTORY=battle-v1`, matching `VITE_` settings, `AOF_EU_TEST_PROGRESSION=v1` with its approved records |
| Living History Personality | `AOF_LIVING_HISTORY_PERSONALITY=v1`, `VITE_AOF_LIVING_HISTORY_PERSONALITY=v1`, plus its own approval record, not covered by the 29 November authorization |
| Battle chronology | `AOF_BATTLE_OCCURRENCE_V1=source-v1`, `VITE_AOF_BATTLE_OCCURRENCE_V1=source-v1` |
| Private Chronicle interaction | `AOF_CHRONICLE_PRIVATE_INTERACTIONS=source-v1`, `VITE_AOF_CHRONICLE_PRIVATE_INTERACTIONS=source-v1`, the policy record and `AOF_CHRONICLE_PRIVATE_POLICY_SHA256` |

### Keep off for the first E2E

Statistics gateway (`AOF_STATISTICS_GATEWAY`, `VITE_AOF_STATISTICS_GATEWAY`) unless O3 names it; its paired settings are in the [265 manifest](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/testing/eu-staging-265-unsigned-manifest.md). Grand Opening, Retainer disclosure, War Room Duel, Last Standard, Unbroken, showcased records, social history review, participant index audit, backfill and discovery. The programme expects the War Room to stay concealed (M00.10, M02.12).

## 4. Isolation, access and source integrity

- [ ] Every command names the staging project explicitly. No `default` or `production` alias.
- [ ] Database and bucket location verified as `europe-west1`. Auth and Hosting are not EU-resident (#264).
- [ ] Worker private: no anonymous invoke; workload identity plus application token.
- [ ] No project-wide IAM grant. The 29 November authorization allowed 13 trigger invoker bindings; the built source now exports 26 Firestore triggers (23 written, 2 updated, 1 created), so re-derive the list from the built artifact and authorize the exact set.
- [ ] First administrator: `bootstrapEmulatorAdmin` is emulator-only. State how the hosted Emperor account and `authLinks` record are provisioned. Player B joins with an Emperor's Favor and `adminSetMembershipStatus`.
- [ ] Signed-out, unlinked, inactive, other-owner and wrong-Game requests are refused.
- [ ] Only genuine recordings through the ordinary upload. No operator upload, edited document or relabelled participant.
- [ ] Alignment that is not proven stays pending for review. That is correct behaviour, not a failure.

## 5. Recording, processing and settlement

| Item | Source evidence | Hosted |
|---|---|---|
| Upload, validation, READY, correction | emulator and CI, four retained originals | unverified |
| Result job (rating, Gold, standings, activity) | emulator; duplicate run settles nothing ([#370](https://github.com/Mathias-ao/League-of-Friends/pull/370), accepted, awaiting integration) | trigger delivery delay never measured |
| Warmup pairing schedule (`scheduleEventWarmups`, every 5 minutes) | source | not deployed under the 29 November terms until an upload is accepted |
| Recovery of a stuck result | `adminRetryResultProcessing` | unverified |

Canary before involving the owner: one genuine retained recording through the ordinary page. Record time to READY, time until the result job is claimed, job attempts, and ledger rows. Stop if the job is not claimed, settles twice, or the worker times out.

## 6. Sequence

Each step is a gate. A failure stops the release.

1. O1: inventory. Record served versions, Functions, rules, records, data.
2. Freeze commit; CI; independent acceptance; build artifacts.
3. Back up Firestore and Storage and prove a restore path, before any write.
4. Deploy worker; check private access and fingerprint.
5. Deploy rules and indexes, then Functions with recording flags; verify identities and invoker bindings.
6. Deploy website; verify project, commit and no old or production addresses.
7. Accounts, test Season, Season-dependent settings, policy records.
8. Negative checks (section 4), then the canary (section 5).
9. Owner runs M00–M03.

### Rollback and recovery

- Unset the feature setting first; it is the fastest way to stop a path.
- Redeploy the previous worker, Functions and website artifacts. Keep their identifiers from step 1.
- `adminPublishNativeReady` with operation `ROLLBACK` withdraws a published source. It needs `AOF_NATIVE_READY_ROLLBACK=reviewed-v1` and the Game on `AOF_NATIVE_READY_GAME_ALLOWLIST`.
- Correct results through the supported correction path, never by editing ledgers.
- Keep uploaded originals, logs and records. No cleanup or deletion without its own decision.
- Stop on: cross-project or production reference, privacy failure, duplicate settlement, lost original, cost over limit.

## 7. First owner E2E versus complete V1

| Required for the first E2E | Also required for V1 launch, not for the first E2E |
|---|---|
| Two accounts, three genuine 1v1 Battles, desktop and phone | Multiplayer, FFA and mature-league fixtures on the final candidate |
| Upload, result, Season Points, Gold, rating, factual Chronicle | Grand Opening, Retainer gallery and War Room Duel, with disclosure approval |
| Honest Developing and Pending states | Genuine-source proof for Reputation, Relationships and Duel eligibility from real multi-Event recordings |
| War Room concealed | Recognition routes; independent review authority for held Duels |
| Staging only, verified backup | Production release, recovery, monitoring, clean official state |
| | A decision on history read scale: a complete read is refused above 64 own Games or 256 Battles ([measurements](https://github.com/Mathias-ao/League-of-Friends/pull/368)) |

Not blockers for the first E2E: history scale (three Battles), [#337](https://github.com/Mathias-ao/League-of-Friends/pull/337).

Still open before the first E2E and owned elsewhere: Codex's independent final Stage D rerun on a candidate that includes #370.

## Older release material

[#256](https://github.com/Mathias-ao/League-of-Friends/pull/256) (unsigned policy package) and [#242](https://github.com/Mathias-ao/League-of-Friends/pull/242) (promotion dossier) predate the EU project. Their stop conditions and evidence capture remain useful; their source pins, target project and approvals do not apply. The unsigned EU matrices [265](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/testing/eu-staging-265-unsigned-manifest.md), [267](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/testing/eu-staging-267-unsigned-matrix.md) and [269](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/testing/eu-test-progression-269-unsigned-matrix.md) remain the detail for project guards and EU test policy resources.
