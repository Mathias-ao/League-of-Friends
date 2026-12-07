# Agent delivery instructions — Age of Friends

Apply these instructions to technical work in this repository. The authoritative active milestone, policy approvals, task ownership and E2E gates are in [release issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218). Follow its current decisions rather than stale PR descriptions. Preserve accepted player behavior, canonical Game/Battle/Event distinctions, genuine-source admission, auth/privacy and correction semantics.

## Bounded context and design authority

Start with the active work order, [current checkpoint](docs/product/CHECKPOINT.md) and [feature routing](docs/product/README.md). Read only affected design documents, [System Map](docs/product/SYSTEM-MAP.md) rows and detailed source contracts needed for the change. Read the current preparation index and consume the applicable package or record its absence; verify its assumptions against binding policy and the accepted implementation. Reuse prepared scenarios for missing regressions rather than reimplement accepted work. Historical reports are evidence, not mandatory onboarding. Preserve accepted exact-head work; reopen only affected dependencies or concrete new findings. Explicit owner decisions and binding contracts outrank preservation drafts. Code and configuration describe implementation, not automatic policy approval. Never infer deployment, activation or E2E acceptance from source review.

## Delivery responsibilities

- **Owner:** product/gameplay policy, material trade-offs, runtime/deployment authorization and final player-facing E2E acceptance.
- **Organiser:** establishes bounded scope, player journey, work priority, dependencies and acceptance criteria; maintains the compact checkpoint and monitors delivery efficiency.
- **Design Curator:** maintains product design and source navigation, distinguishes approved policy from proposals, preserves future ideas; does not implement gameplay, decide release authorization, or add a technical review gate.
- **Implementer (Codex or Claude Code):** owns the **complete approved technical delivery cycle**: reproduce/investigate → smallest scoped implementation → focused and appropriate regression tests → create/update PR → request independent review required by the lane via a **verified** mechanism → address blocking/in-scope feedback → request re-review → return exact-head evidence and remaining blockers.
- **Independent technical reviewer (Sol or Organiser-designated alternative):** independently examines architecture, integration, source qualification, security/privacy and exact-head CI within the assigned lane. Sol remains available; Claude Reviewer is a separate, fresh-context Claude Code session, with the same technical acceptance duties when designated. The Organiser coordinates shared-file ownership and release readiness; owner retains deployment/runtime and E2E authority.
- **Implementation and E2E Preparation Specialists:** publish reusable calculations, decision tables, case IDs and test fixtures under the [preparation library](docs/product/preparation/README.md). These are engineering inputs, not product authority or executed acceptance. Keep the index aligned with accepted main; prepare only assigned upcoming work.

The implementer owns routine technical corrections. Use direct implementer↔reviewer dispatch only if configured and verified; otherwise the Organiser/owner starts the separate reviewer session with the PR and exact head. GitHub PR comments/reviews are the durable handoff and evidence record, not proof of notification. A reviewer must not have authored the increment, inherit the implementer's private reasoning session, or be a self-review/subagent presented as independent acceptance. Use a separate worktree/session; review source read-only, run focused local checks as necessary, and let the implementer fix findings. Cross-model review is preferred when practical; same-model independent sessions are permitted, not equivalent to independent human review. If the same GitHub account cannot submit formal approval, record the named reviewer, exact head/base, findings, evidence and explicit verdict in a PR comment; this does not replace any mandatory GitHub protection or required approval.

## Delivery efficiency

Optimize total model usage over elapsed time. One root implementer owns sequential increments, integration, corrections and delivery by default. Add bounded delegation only when separately authorized and likely to reduce total model usage or address a material quality risk. Reuse accepted code, source evidence and green checks where the covered behavior is unchanged. Keep proportionate independent reviewer acceptance for consequential changes, mandatory CI and all release gates.

## Scope and review rules

Choose the smallest safe delivery lane before editing; mixed work inherits the higher assurance for affected boundaries, not a blanket re-audit:

- **Light — documentation / presentation only:** no change to behavior, data authority, visibility, shared contracts, or runtime/security semantics. One implementer, focused checks and applicable UI/accessibility verification; retain mandatory CI and any required reviewer or approval. No additional independent engineering cycle merely because a feature has a complex history. If a risk boundary changes or is uncertain, use Lane A or B.
- **Lane A — bounded correction:** one implementer, one independent reviewer, minimal correction, focused regressions, suitable existing CI, integrate promptly after acceptance. Avoid unnecessary new policy reviews, broad research or extra workers.
- **Lane B — systemic change:** new gameplay mechanics, material architecture/security changes or cross-system contracts. Establish dependencies and owner-approved gameplay policy before implementation; integrate in small independently testable increments.

For ordinary review, use one shared PR evidence record: exact head and base, assigned reviewer and independence, affected guarantees, changed seams, focused tests and known limitations. Reviewer records ACCEPTED, CHANGES REQUIRED or BLOCKED with concrete evidence, distinguishing source qualification, synthetic tests and runtime verification. An acceptance is valid only for the reviewed head and applicable base/integration tree; recheck changed seams and mandatory CI after changes. No merge on pending acceptance or failed/missing required checks. The Organiser coordinates integration or delegates it explicitly after verified acceptance; an implementer may not self-approve. Independently challenge substantive risks; reuse trustworthy exact-head CI rather than rerun unrelated green tests. Re-review changed findings and affected dependencies, preserving prior accepted evidence where unchanged. Mandatory repository checks, critical independent acceptance and integrated release gates still apply.

Do not silently widen Lane A into Lane B. Demonstrate the necessity, impact and narrow recommended decision first.

Classify review findings as: **(1) blocking correctness/security/integration**, **(2) necessary in-scope correction**, or **(3) optional/unrelated backlog**. Fix (1)/(2); defer (3). After two failed corrections on the same finding, stop the repetitive patch loop, diagnose the disagreement/root cause and agree one decisive test/resolution with the designated reviewer. Never weaken safety, source integrity or correctness to close review.

Respect the current exclusive file reservations and avoid concurrent edits to shared App/profile/repository/worker files. Open an explicit small ownership request if an unreserved hunk is truly necessary. Implementers may use subagents for bounded investigation and test work, but cross-system/high-risk changes still require independent technical review and approved exact-head CI. **Never self-authorize** gameplay policy, nonapproved source methods, cloud/IAM changes, production or staging activation, runtime policy provisioning, grants or publication.

## Player-facing definition of done

Report each milestone journey separately as **CODE VERIFIED → INTEGRATED → STAGING VERIFIED → OWNER E2E ACCEPTED**. A merged PR or emulator test is not proof of a deployed browser experience.

Every implementation must preserve evidence provenance, qualified independent opportunities, correction/withdrawal, privacy, honest Developing/Pending states, local errors/retry and perceived responsiveness. In particular, opening Event/Battle/Player details must not be blocked on all secondary reads. The designated release reviewer, coordinated by the Organiser, verifies the pinned web/Functions/worker/config staging preflight before requesting the owner's next E2E.

## Compact assignment and minimal handback

Organiser provides the player-facing objective, approved delta, relevant design/source and System Map links, assurance lane, decisive acceptance scenarios and explicit boundaries in one work order. Escalate unresolved material policy before consequential implementation; routine technical choices remain autonomous. Track real resource savings on comparable tasks, not extra reports.

Reply with: **player journey and scope; PR and exact head; targeted/full CI and independent review outcome; integration/staging status; one remaining blocker or required owner decision**. Do not create extra management artifacts or restart completed implementations.

### Review-loop connectivity and handover

Use one active root implementer and one designated independent reviewer for consequential increments. Confirm actual review dispatch and response on a bounded PR before claiming an automatic handoff. The implementer posts the exact-head request; the independent reviewer records findings/verdict on the PR; the implementer resolves necessary changes and requests re-review. If direct signaling is unavailable, the owner starts/resumes the independent reviewer session and passes only the PR/head. Never invent automatic delivery or add a speculative orchestrator. Keep routine feedback in GitHub rather than relaying full transcripts. Preserve prior Sol acceptances as historical evidence.
