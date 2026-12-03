# Repository efficiency — adoption and remaining CI assignment

## Entry gate
The accepted source checkpoint is recorded in [CHECKPOINT.md](CHECKPOINT.md). PR #295 has been integrated with its exact accepted tree preserved; #296 adopts the documentation workflow separately. The owner directed practical adoption and evaluation during ordinary work, rather than a separate efficiency-validation exercise. Required technical review, checks and release gates still apply. No deployment, IAM, hosted data writes, destructive cleanup, history rewrite, or gameplay changes.

## 1. Make context smaller (documentation adoption)
- Import the Design Library, source index and System Map at one stable path (suggest `docs/product/`). Keep the original sources and links. Review actual owner edits and label draft/proposal/unresolved content; do not promote the package to policy by merging it.
- Use the compact CHECKPOINT.md as the sole current-status entry point; retain historical content and anchor links in CURRENT-STATE.md and PROJECT-CONTINUITY.md. Record accepted source SHA, deployed state (verified separately), active work order and genuine blockers. Preserve old versions and inbound links. No broad file relocation until dependency/link checks.
- Amend AGENTS.md as described below, in place; preserve authorization, canonical source truth, correction/privacy, and exact-head release obligations. Confirm current release issue rather than assuming #218 is permanently current.
- Organiser uses one issue with design deltas, linked relevant documents and acceptance. Codex reads AGENTS + task + 1–3 relevant design references + affected System Map row; additional historical documents only when required. Sol reviews changed risks; no duplicate project-wide onboarding.

### Agent instructions (effective on integration of #296)
Add a lightweight lane for presentation/copy-only changes that do not change authority, rules, privacy or shared contracts. One implementer, focused verification, mandatory CI and any required reviewer remain. Lane A standard functional correction: focused tests, independent review proportional to risk and repository requirements. Lane B systemic/critical: maintain independent review and exact-head required integration. Mixed changes assess by subsystem. Treat accepted implementations as a baseline; inspect affected dependencies, do not repeat broad historical audits without concrete evidence. Use verified direct review signaling or honest GitHub handoff; do not claim independent acceptance without it. Retain two-failed-corrections escalation and existing concise handback. Update milestone pointer only with verified owner/Organiser authority. Remove connectivity pilot only when its completion is evidenced.

## 2. CI deduplication (separate bounded PR)
Evidence from 3 Dec: backend-ci.yml, player-website.yml and sol1b-v1-acceptance.yml all run backend builds/tests. Player website and Sol acceptance both run web build/tests. Sol acceptance overlaps dedicated INT-C2B and Chronicle emulator scenarios; their environments/coverage may differ. Recent PR head `1eb185ad`: ten successful workflows, ~54 combined workflow-duration minutes, longest ~17 minutes. Prior head six minutes earlier ~58 combined minutes. These are rounded workflow elapsed durations, not billed runner minutes or Codex credits.

- Inspect required checks/rulesets and exact workflow/test inputs. Produce compact coverage matrix: test identity, conditions, required check, unique assertions. Identify genuinely equivalent jobs before removing executions.
- Give backend and frontend unit/build suites one execution per relevant exact head where practical. Reuse shared CI setup or artifacts only when safe, with pinned head and lockfiles. Do not substitute stale results or bypass required check names; keep compatible gates or explicitly approve a ruleset transition.
- Keep unique emulator/auth/recording/source/withdrawal/privacy tests. Scope expensive jobs to relevant changes while treating unknown cross-system impact as requiring broader checks. Preserve full exact-head integrated release testing. Validate doc-only, UI-only, backend-only and cross-system change routing; avoid skipped required checks deadlocking PRs.
- Assess cache keys and dependency install (`npm ci` using existing committed lockfiles where supported), workflow cancellation for superseded PR heads only, obsolete push branch triggers. Preserve active release/required checks and deployment workflow behavior.
- Compare before/after workflow count, duplicate commands and elapsed duration on equivalent representative changes. Report no speculative savings as measured. Separate GitHub runner usage from agent Work/Codex usage.

### Narrow CI evidence for the next implementation PR

Inspected candidate workflow definitions on 1eb185ad; existing commands and unique obligations:

| Workflow / job | Overlapping commands | Unique coverage or important differences |
|---|---|---|
| Backend CI / build | Functions build and full npm test | Type-check/lint; npm install; default PR checkout |
| Player website / validate | Functions build/test; web build/test; callable-boundary script | Web dist and lockfile artifact; npm install web, npm ci Functions; default PR checkout; broader content/branding triggers |
| Sol 1B / four-system-private-emulator | Functions/web build/test; callable-boundary script | Explicit PR-head checkout; different CI/emulator environment and Steam origin for units; pinned corpus and honours sandbox; exact-head manifest; native package parity; private progression, Chronicle combined read and original-Battle Personality tests |
| INT-B / authentic-history | Both dependency installs, Functions build | Distinct authenticated two-Battle history/correction/private-UI/seen migration scenario |
| CHRON-V1E / chronicle-auth | Both installs, Functions build; Chronicle script also in Sol 1B | Standalone authenticated Chronicle context vs combined-private-read mode; verify assertion equivalence before deduplication |

Important: a run indexed by PR head is not necessarily a job that checked out that exact source; several workflows use default PR merge checkout, while Sol explicitly pins head. Do not equate their results without accounting for base integration, environment, locks and assertions. Branch-rule endpoint was not available via the connected repository reader; mandatory check configuration must be verified before editing workflows. No YAML or ruleset changed in the docs candidate.

First narrow candidate: prove deterministic lockfile install and consolidate genuinely equivalent ordinary build/unit steps, retaining the dedicated combined release run and unique emulator tests. Consider superseded-head cancellation only after confirming required-check and release semantics. Avoid broad path-filter rewrites until representative docs/UI/backend/cross-system PR routing is tested. For the two accepted #295 Gold/Reckoning real-Firestore scripts, preserve their focused acceptance evidence and explicitly check their invocation coverage in the next CI assignment; do not infer coverage from green workflow totals.

## 3. Hygiene (recommendation only)
Inventory merged branches and obsolete open PRs, historical workflows, duplicate docs, fixtures, unused assets. Keep genuine recordings, immutable source/qualification evidence, contracts and historical acceptance. No deletions/closures without owner approval; do not make a repo-wide refactor or introduce new infrastructure. Modularize large files only as needed by future scoped changes.

## Acceptance and handback
- One small documentation PR and one scoped CI PR if needed; no extra worker fleet or exhaustive design investigation.
- No gameplay policy changes; original documents recoverable and links verified. Design map checked against actual source paths.
- Use the new routing in ordinary UI and economic assignments; observe actual resource consumption and quality without commissioning separate demonstration tasks. Report remaining unique CI coverage in the CI assignment.
- Retain mandatory checks and independent acceptance of critical changes. Report precise PR heads, scope, focused/full relevant CI, blockers and next action. No claim of hosted acceptance.
