# Agent instructions — Age of Friends (V1 finish)

Read [STATUS](docs/STATUS.md) first, then the [Design Library routing table](docs/product/README.md) and, for code, the [System Map](docs/product/SYSTEM-MAP.md). Open only the specification sections and code your task touches. [DEVELOPMENT-HISTORY](docs/DEVELOPMENT-HISTORY.md) explains why things are as they are; git history holds the detail. No broad audits without a concrete risk.

## Product invariants (never trade these away)

- **Genuine evidence only.** A player-facing claim is never stronger than its authenticated recording, official result or attributed testimony. Unavailable means Pending, never zero or success. No fabricated or relabelled data.
- **Canonical units.** A Battle is not a Game and not an Event. Several Games or duplicate recordings never multiply history.
- **Corrections.** Source revision, withdrawal and correction rebuild all derived state deterministically. Missing input for one measure never erases another valid one.
- **Privacy and revelation.** Owner-private reads stay private. The veil before the Grand Opening, incoming Relationship numerics and Council/Chronicle confidentiality hold until an authorized surface reveals them. Server-only collections stay server-only.
- **Original recordings are retained.** Never reprocess, relabel or replace them without the owner.
- **Approved design.** The Design Library is product authority, and `functions/config/` holds the numbers. Do not change intended gameplay, progression, presentation or atmosphere without the owner. Fix clear discrepancies within approved scope.
- **Responsiveness.** Opening Event, Battle or Player details never waits on all secondary reads. Errors stay local and retryable.

## Roles

- **Owner:** product vision and policy, material experiential trade-offs, production, cloud and IAM beyond the staging runbook, feature activation and approval records, and owner experience acceptance.
- **Organiser:** assigns work and priorities, coordinates overlapping files, merges high-risk PRs after review acceptance and keeps `docs/STATUS.md` current at milestones.
- **Implementer (Codex, interim; owner, 29 December 2026; Claude before that):** each task runs in its own chat, separate from the Organiser's. It owns the whole cycle for code and specifications. Reproduce, implement the smallest correct change, test, open the PR, obtain review when required, fix findings and merge when allowed. While Codex is the interim implementer:
  - one task and one open PR at a time, on a new branch from current `main`. Work another agent has started stays with that agent until it is merged or handed over in writing.
  - high-risk work may be built, but waits for a Claude review before it is merged. Changes under `replay-tools/` start only when the owner or the Organiser assigns them.
  - Codex does not release, and the staging runbook below does not apply to it. Releases stay with local Claude.
  - the chat that built a change does not carry out its staging test.
- **Art and design polish (Codex, for now):** artistic and visual polish within approved design, with the same cycle and rules as the implementer. A material change to the presentation goes to the owner first.
- **Release operator and reviewer (Claude Code, local):** runs EU staging releases under the runbook below, records them on the PR and in `docs/STATUS.md`, and independently reviews high-risk PRs it did not write. Releases run in a local session on the owner's computer, which holds the cloud sign-in and private settings; cloud sessions cannot release. When Claude itself writes a change (a release fix, for example), it is the implementer and someone else reviews it.
- **Independent reviewer:** only for high-risk changes. A reviewer did not author the change and does not share the implementer's session: a fresh Claude session, the local Claude, Codex or Sol for Claude's work, and Claude for Codex's. A subagent is not independent review.
- **Workspaces:** each agent works in its own clone of this repository on current `main`, one branch per PR. Private settings files stay out of git.

## Risk classes

A change is **high-risk** if it touches any of:
1. Firestore or Storage rules, auth, privacy, revelation or private-read boundaries;
2. Season Points, Gold, Power Rating, results or settlement;
3. genuine-source qualification methods or social/Personality evidence admission;
4. correction and withdrawal semantics;
5. anything under `replay-tools/` (it changes the worker's processor revision);
6. deployment configuration, release settings, IAM or the release scripts.

Everything else is **ordinary**: UI and artistic polish within approved design, copy, docs, tests and refactors with no behaviour change.

## Merging

- **Ordinary:** the implementer merges its own PR once all triggered CI is green. No reviewer or Organiser step.
- **High-risk:** the independent reviewer posts **ACCEPTED**, **CHANGES REQUIRED** or **BLOCKED** on the PR for the exact head. The Organiser (or the implementer, if the Organiser delegates) merges on ACCEPTED with green CI. A new head needs re-review of the changed parts only.
- Never self-approve high-risk work, merge on red or missing checks, skip or weaken a test to get green, or rewrite someone else's branch.
- Delete the branch after merging. Release pins are tags, not kept branches.

## Verification

Use proportionate checks: focused tests for the change, plus the full suite of any package whose shared seams you touched. Changes to rules or privacy need the emulator rules suites. Worker changes need the genuine-corpus suites. Reuse green CI for unchanged code. State plainly what was synthetic, emulator or hosted evidence. Only a hosted, owner-run E2E is owner acceptance.

Delivery states: **CODE VERIFIED → INTEGRATED → STAGING VERIFIED → OWNER ACCEPTED**. Technical acceptance, design conformity and owner acceptance are separate. None substitutes for another.

## EU staging runbook (standing owner authorization)

The release operator may, without asking each time, deploy an **already-merged, reviewed** commit of `main` to `age-of-friends-staging-eu`. That covers the worker image, Functions and the website, following [OPERATIONS](docs/OPERATIONS.md#release-to-eu-staging):
- export Firestore first;
- pause uploads during the release, restore both upload Functions together, and run `verify-release-settings.mjs`;
- always pass `--project`;
- read back what you deployed and report it on the PR.

**Not covered:** production; IAM; Firestore or Storage rules not yet released by the owner; creating or changing approval records or `AOF_` activation settings; the Grand Opening; data resets; reprocessing recordings. Those need the owner each time.

## Working efficiently

- Do one coherent change per PR. Its description is the evidence record: scope, risk class, tests run, limitations and the exact head for high-risk work.
- Hand back in three lines: what players can now experience and where; PR and CI/review state; one remaining blocker or owner decision.
- Keep one home per decision. Edit the affected spec or `docs/STATUS.md`. Do not create new status, preparation or report documents.
- Classify review findings as blocking, in-scope or backlog. Fix the first two and record the third. After two failed attempts on the same finding, stop and agree one decisive test with the reviewer.
- Escalate to the owner before implementing a material experiential change or filling a policy gap. Routine technical choices are yours.
- Subagents may investigate and test; they do not replace independent review.
