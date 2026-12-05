# Current development checkpoint — Organiser-owned

**Snapshot: 2026-12-05.** Verify current main, task and exact accepted head before new edits. Maintain this short record at each real checkpoint; use the [release issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218) and active approved work order for decisions. Do not duplicate status in the feature drafts.

| State | Verified snapshot |
|---|---|
| Integrated release source | [#301](https://github.com/Mathias-ao/League-of-Friends/pull/301) merged at `c0e786c94f11bde5218517126c6a17209d3770d9`, tree `bc7c1afb3a796ed8f26838b58bfd4d26a0c2b95e`. This remains the deployment pin after any documentation-only commit. |
| Accepted foundations | [#295](https://github.com/Mathias-ao/League-of-Friends/pull/295), [#297](https://github.com/Mathias-ao/League-of-Friends/pull/297), [#298](https://github.com/Mathias-ao/League-of-Friends/pull/298), [#299](https://github.com/Mathias-ao/League-of-Friends/pull/299) and [#300](https://github.com/Mathias-ao/League-of-Friends/pull/300). |
| Player journey | Mutual Round Table consent establishes an eligible Mercenary Battle immediately. The assisted Retainer can confirm a legacy request still awaiting Council approval under its original terms. |
| Source acceptance | Sol recorded SOURCE PASS on #301 at `b1ecd303b64f0903b78c67e35ba28b033eed443e`. The integrated tree is identical. [All nine exact-head CI workflows passed](https://github.com/Mathias-ao/League-of-Friends/commit/b1ecd303b64f0903b78c67e35ba28b033eed443e/checks). |
| Artifact acceptance | Website and Functions packages were built and locally verified. Sol independently confirmed the merge tree, CI, Firestore rules hash and balance fingerprint. Byte-level review of the two ZIPs and adjacent rollout and rollback evidence awaits file access in the Sol integration coordinator chat (`6b070d37-3768-83eb-9f2b-e037a8a58a69`). |
| Hosted status | Read-only preflight completed for `age-of-friends-staging-eu` in `europe-west1`. The candidate is undeployed. Hosted technical verification and owner E2E are pending. |

## Pinned staging artifacts

In the local ChatGPT project workspace, open `aof-v1-eu-prepared/final-event-candidate/`. Read `release-manifest.json` for hashes and endpoint selection, `EU-staging-handoff.md` for rollout and rollback, and `eu-rollback-pins.json` for live pins.

| File or policy | SHA-256 or fingerprint |
|---|---|
| `website-c0e786c94f11.zip` | `d200656a1977c981a3fb682b116e579ed88b3d631394c54d70c07ed54baeb90d` |
| `functions-c0e786c94f11.zip` | `47adbbdb789b37f74f653842e9427490436588007224dbde91720dfb3d521806` |
| `firestore.rules` | `ddbf68c12d88dfbce824e348d3d1a4cba18dfaeac31103b37c5b5086d8bdd617` |
| `FINAL_EVENT_1` | `2fe94e792ee822c28406f2fa43e08ec9752f345e675db1aa5b1de35f0c060afc` |
| `sol-review-c0e786c94f11.zip` | `c11fbb775e1fc68e695bd0368bc8a79a2e1b371b5e2a31cb750fde014ba4881a` |

## Next assignment — staging and Event acceptance

1. Obtain authorization to share the bundle in the private Sol review chat and finish the artifact review. Reuse accepted source and CI evidence.
2. Obtain explicit EU staging authorization for the pinned website, selected Functions, exact Firestore rules and required destination-scoped invoker bindings for eight new callables and nine Eventarc destinations. Publish the privacy rules before exposing private correspondence and sealed Reckoning testimony. Reuse the live receipt trigger, CloudEvent transport and qualified worker `aof-replay-worker-eu-00007-5bz`. Hosting rollback version `7c12361e2735643f` and all 99 live Functions source generations were verified retrievable.
3. Obtain explicit authorization for isolated staging fixtures and scope, including the exact native upload canary Game, the `FINAL_EVENT_1` policy and settlement fingerprint, the explicit streak Season cohort, Reckoning and automatic Imperial Verdict. Broaden intake to server-eligible Games and add the existing scheduler only after an authorized canary passes and runtime readiness is confirmed. The scheduler is currently absent. Follow the [Final Hosted Event acceptance plan](../design/event-journey-stage-one.md#final-hosted-event-acceptance).

Deployment, IAM changes, hosted writes and activation require explicit authorization. This checkpoint grants no production authorization.

## Unfinished requirements — Organiser
- Official streaks require genuine, current occurrence coverage for the admitted official Seasons. Staging and development Battles stay out of that history.
- Fixed-team FFA requires a canonical format and genuine survival qualification. Handicap purchases are deferred pending default and swapped-slot known-handicap controls.
- Private progression hosted acceptance, recording/source qualification, runtime and deployment decisions and owner E2E remain separate.
- Other design questions remain in relevant feature documents and the Source Index. No new gameplay is assigned by this checkpoint.

## Living History candidate

The approved Event evidence rules are recorded in [Relationships](design/10-relationships.md) and [Chronicle](design/11-chronicle.md). The [owner E2E plan](../design/living-history-e2e.md) covers accepted source methods, the private reflection gates and the War Room veil. Track exact-head CI and Sol 6 acceptance on the Living History pull request. Hosted verification and owner gameplay acceptance require separate authorization. The Event rollout continues under its existing deployment pin.

## Routing
[Design Library and feature routing](README.md) · [System Map](SYSTEM-MAP.md) · [Source Index](SOURCE-INDEX.md) · [Efficiency work order](EFFICIENCY-WORK-ORDER.md).

Historical October status remains preserved in [Current State](../project/CURRENT-STATE.md) and [Project Continuity](../project/PROJECT-CONTINUITY.md). Those pages are no longer the current-status entry point. Do not reconstruct a new assignment from their outdated next steps.
