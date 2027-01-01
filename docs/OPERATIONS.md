# Operations — environments, setup and releases

Current live state is in [STATUS](STATUS.md). [AGENTS](../AGENTS.md#eu-staging-runbook-standing-owner-authorization) defines who may run each procedure. Production, IAM, rules releases, approval records and `AOF_` activation settings stay with the owner.

## Safety rules

- **Always pass `--project`** to `firebase` and `gcloud`. The `.firebaserc` default alias is **not** the EU project.
- **Deploy only what you name** (`--only functions:<name>`, `--only hosting`, `--only firestore:rules`). Never run a bare `firebase deploy`.
- **Build from an exact merged commit** of `main`, and record its SHA and tree with what you deployed. On Windows, extract it with `git -c core.autocrlf=false archive <sha>`: converted line endings change the processor revision and break the Functions at load.
- **Read back after every change** and report it on the PR or release issue.

## Environments

| Environment | Project | Notes |
|---|---|---|
| EU staging | `age-of-friends-staging-eu` | Firestore `(default)` in `europe-west1`. All Functions are pinned to `europe-west1`. The recording worker runs on private Cloud Run. A separate evidence database is deny-all. |
| Old US staging | `age-of-friends-staging` | Archived with its original recordings. Do not deploy to it, delete it or migrate from it without the owner. |
| Production | not yet created | Owner decision. Set it up with the steps below. |
| Local | `demo-*` IDs | Emulator Suite only. |

## Release to EU staging

The scripts in `functions/scripts` that read or write staging use the ordinary `gcloud` sign-in of the release computer (`gcloud auth login`). They need no key file and no application-default credentials, only an account that may already use the project.

1. **Export Firestore** before any change that can write data.
2. **Pause uploads.** `uploadReplay`, `uploadReplayGzip` and `processRecordingUpload` read `AOF_NATIVE_PLAYER_UPLOAD`, so deploy all three together with the paused settings file, and only these three. Then [confirm the pause on them directly](release/eu-functions-release-check.md#pausing-recording-uploads).
3. **Worker:** build the image from `replay-tools/Dockerfile.staging` and confirm that the image reports the expected processor revision before it takes traffic. Any change under `replay-tools/` changes that revision.
4. **Functions:** build from the release commit and deploy all other Functions **once, with the normal settings file**. Deploying them twice in a short time runs old and new containers side by side and can exceed the CPU limit of the region ("Quota exceeded for total allowable CPU"). If that happens, the Functions keep serving their previous version: wait until the old containers have stopped, then deploy only the failed Functions again, in groups of about 25. If the deployment stops with "User code failed to load … Timeout after 10000", the Firebase CLI gave up after its 10 seconds for loading the Functions. Set `FUNCTIONS_DISCOVERY_TIMEOUT=60` (in seconds) for that command and deploy again; it changes nothing in the project. Website: build with the staging environment, check it with `scripts/verify-staging-web-env.mjs` (it needs `AOF_STAGING_APPROVED_WEB_APP_ID`, the approved web app ID, kept in the release computer's private settings; report a failure, never skip it), then deploy Hosting.
5. **Let triggers start new event Functions.** A new Function started by an event or a schedule needs `roles/run.invoker` for `aof-functions-eu` on its Cloud Run service. Firebase does not add it, and without it every call is refused. Granting it is an IAM change that needs the owner's approval each time. If the release adds such a Function, run the release check with the normal settings file now: it names every Function without the permission. While uploads are paused it also reports `AOF_NATIVE_PLAYER_UPLOAD differs` for the three upload Functions, and that is expected. See [how to grant it](release/eu-functions-release-check.md#a-trigger-may-not-start-its-function).
6. **Approve the new processor** when the worker changed, before uploads are restored. With the owner's decision as a comment on #269, run `node functions/scripts/approve-processor.mjs <processor revision> <link to that comment>`. It adds one entry to `privatePilotApprovals/AOF_APPROVED_PROCESSORS_V1`.
   - **Never remove an entry.** Games read by that processor would stop counting and hide their players' standing.
   - The Personality, V1 social runtime, Retainer disclosure and formal Duel records stay valid. Renew them only when the progression value or an approved configuration changes.
   - If this step is late, earlier standing still shows. A new Game stays Pending and hides the standing of its players until the entry exists.
7. **Restore uploads** by deploying all three upload Functions together with the normal settings file.
8. **Verify:** after uploads are restored, run `functions/scripts/verify-release-settings.mjs` with the normal settings file. It must say `VERIFIED`. It also checks the approved list and prints it: read that nothing unexpected is on it; see the [release check](release/eu-functions-release-check.md) for what it covers. Then read back worker identity, Functions source and hosted files.

Firestore rules are released by the owner, or under the owner's explicit authorization, following the [rules release note](release/eu-firestore-rules-correction.md). The only rollback target is [`firestore-rollback-deny-all.rules`](release/firestore-rollback-deny-all.rules). Never restore an earlier ruleset.

## Fresh start of EU staging

`functions/scripts/fresh-start-staging.mjs` empties the league for the next E2E test (owner, 25 December 2026). Events, results, points, Gold, ratings, honours, Council and Chronicle go, with any opened War Room and data the code no longer reads. Accounts with their sign-in, roles, approval records, the approved processors, invitations, the administration log and every file in Storage stay. Players without a sign-in link are deleted. It works on EU staging only and is not a production tool.

1. Nobody uses the site from now on. Pause uploads, and pause the Cloud Scheduler job of `scheduleEventWarmups`.
2. **Read only:** from `functions`, after a build, run `node scripts/fresh-start-staging.mjs --project age-of-friends-staging-eu --list <new file>`. It prints counts by collection and a fingerprint, without names or addresses. Keep the file private. `UNKNOWN` or `PROBLEM` means the real run would refuse; report it.
3. The owner approves the printed table and its fingerprint.
4. Export all of Firestore, after the list was made.
5. **Real run:** the same command with `--approved <fingerprint> --export <gs://… address of the export>`. It stops without a change if any listed data changed since the list. If it is interrupted, run it again. If it says so, make a new list; that one needs a new approval and a new export. Keep the first export: the second one lacks what is already deleted.
6. Follow the steps it prints: the new Season, the settings that change, and the check that the first upload counts.

A new collection in the code must be added to the lists in the script; a test fails until it is.

## Secrets and settings

- Secret Manager: `REPLAY_WORKER_AUTH_TOKEN` (Functions to worker) and `EMPERORS_FAVOR_HMAC_KEY`.
- Functions environment: `STEAM_AUTH_ALLOWED_ORIGINS` for any custom website origin; the default Hosting origins are allowed automatically. The `AOF_*` feature settings are off unless set; the release check compares every Function against the prepared settings file.
- The website's Firebase web configuration lives in `web/.env.*`, which is not committed. The template is `web/.env.staging.example`.

## Setting up a new project (production)

1. **Billing:** use the Blaze plan with a budget and alerts.
2. **Firestore:** create the `(default)` Standard database in `europe-west1` in production mode. Its location cannot be changed later. Enable point-in-time recovery or scheduled backups; see the backup open item below.
3. **Storage and recordings:** create Storage in the EU. Client access stays denied by `storage.rules`. Original recordings are kept permanently.
   - **Storage form:** a new original is one plain gzip file, `source.aoe2record.gz`, without a Content-Encoding, so Storage never unpacks it by itself. Its identity is the SHA-256 and size of the unpacked recording; the SHA-256 is also in the object's metadata. `gunzip` restores the exact upload. Originals stored before 25 December 2026 stay uncompressed, and both forms are read (`functions/src/services/originalRecording.ts`).
   - **Rollback:** Functions from before that change do not recognise a compressed original. Its Game would show no recording evidence until the newer Functions are back; nothing is lost.
4. **Sign-in:** players use Steam OpenID, which the `beginSteamSignIn` and `steamAuthCallback` Functions exchange for a Firebase custom token. No Google or email provider is needed in production. The email emulator bootstrap is local only.
5. **Deploy:**
   1. rules and indexes;
   2. the worker on private Cloud Run, with its own service account;
   3. Functions with dedicated runtime identities and secrets;
   4. Hosting.

   Run the release check and add the project to `.firebaserc` under an explicit alias.
6. **First administrator:** the membership flow cannot create an administrator, and `bootstrapEmulatorAdmin` works only in the emulator. A reviewed production bootstrap step is still needed (open item).
7. **Launch data:** official history starts blank. Development and staging results never carry into official progression (Design 06 and 01).

## Open operational items

- No documented backup or point-in-time recovery policy yet for staging or production.
- No production first-administrator bootstrap yet.
- `.firebaserc` names two pre-EU projects. Both aliases are kept until the owner decides:
  - `default` → `league-of-freinds`: `scripts/start-emulators.ps1` runs without `--project`, so it uses this alias, and local emulator data is stored under that project ID.
  - `production` → `league-of-friends-cc274`: no repository workflow uses it, but it may be used by hand.
  - Every CI and release command passes `--project`, and `manual-e2e-preflight` refuses both IDs.
- Reduce the legacy Editor IAM roles (#262).
