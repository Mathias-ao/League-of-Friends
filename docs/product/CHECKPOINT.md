# Current development checkpoint — Organiser-owned

**Snapshot: 2026-12-03.** Verify current main, task and exact accepted head before new edits. Maintain this short record at each real checkpoint; use the [release issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218) and active approved work order for decisions. Do not duplicate status in the feature drafts.

| State | Verified snapshot |
|---|---|
| Integrated gameplay baseline | `d9aa24ff821f69d4a71c5408347d59e124f984c3` (merge of #295; tree exactly matches accepted candidate). Verify latest main before work; subsequent documentation commits do not change this gameplay tree. |
| Accepted source candidate | [PR #295](https://github.com/Mathias-ao/League-of-Friends/pull/295), head `1eb185add1acd0dc066965b28aa068f0614f78d7`, tree `5789b3fd7f4464e2f06b1e80457d86de7d1e7263`, merged into main; exact accepted tree preserved |
| Independent acceptance | Sol's final exact-head review: source PASS, exact-head CI PASS; no outstanding source review blocker |
| CI | 10 distinct exact-head runs successful at the accepted candidate |
| Hosted state | Not reverified for this checkpoint; source acceptance does not establish deployment, activation, real Eventarc delivery or owner E2E. EU staging and production remain distinct. |
| Next scope | Adopt the documentation workflow in #296; CI consolidation is a separate bounded follow-up. Measure savings during ordinary development, not a separate pilot. The Organiser retains gameplay and release coordination. No runtime or deployment authorization inferred. |

## Accepted scope, not launch readiness
Validated proposed Gold configuration, prospective ordinary 1v1/Main terms, rating binding, signed ledger reconciliation, private FFA testimony and reveal, and Imperial Verdict/Treasury. Sol's last focused real Firestore emulator reproduced both settlement orders, signed withdrawal/restoration, duplicate deliveries and unaffected awards. Prior roster and runtime authorization findings were accepted. Preserve this exact source and its independent evidence.

## Unfinished requirements — Organiser
- Streak and Bye settlement require authoritative qualified inputs.
- FFA elimination payout, survivor automation, FFA Imperial qualification, and paid handicaps require approved policy/evidence. Proposed balance activation is separate.
- Private progression hosted acceptance, recording/source qualification, runtime and deployment decisions and owner E2E remain separate.
- Other design questions remain in relevant feature documents and the Source Index. No new gameplay is assigned by this checkpoint.

## Routing
[Design Library and feature routing](README.md) · [System Map](SYSTEM-MAP.md) · [Source Index](SOURCE-INDEX.md) · [Efficiency work order](EFFICIENCY-WORK-ORDER.md).

Historical October status remains preserved in [Current State](../project/CURRENT-STATE.md) and [Project Continuity](../project/PROJECT-CONTINUITY.md). Those pages are no longer the current-status entry point. Do not reconstruct a new assignment from their outdated next steps.
