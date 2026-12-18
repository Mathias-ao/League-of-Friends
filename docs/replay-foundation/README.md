# Replay foundation index

This directory makes the replay-analysis research available inside the repository so future work does not depend on old chats or external attachments.

## Authority and purpose

| Source | Role |
|---|---|
| [`Age-of-Friends-Replay-Analysis-Foundation.md`](Age-of-Friends-Replay-Analysis-Foundation.md) | Authoritative research, paired-fixture findings, evidence boundaries, architecture and qualification backlog. |
| [`../../replay-tools/canonical-replay-v1.schema.json`](../../replay-tools/canonical-replay-v1.schema.json) | Current machine contract for CanonicalReplay v1, schema 1.1.0. The exact original 1.0.0 schema is archived under `replay-tools/schemas/`. |
| [`townbell-capability-matrix.csv`](townbell-capability-matrix.csv) | 320-row capability-to-primitive traceability catalogue. It is not the permanent data contract. |
| [`../architecture/replay-extraction-contract-v1.md`](../architecture/replay-extraction-contract-v1.md) | Settled AoF extraction-tool requirements derived from the research and current implementation. This controls later extraction implementation. |
| [`../../replay-tools/README.md`](../../replay-tools/README.md) | Current extractor, replay-free projection and golden conformance instructions. |
| [`../architecture/canonical-v1-conformance-milestone.md`](../architecture/canonical-v1-conformance-milestone.md) | 13 September implementation audit, verified scope and unresolved semantics. |
| [`entity-catalog-185872.md`](entity-catalog-185872.md) | Entity catalogue for DE build 185872. The worker also carries a build-exact 188329 catalogue in `replay-tools/entity-catalog/`. |
| [`military-taxonomy-v2.md`](military-taxonomy-v2.md), [`military-opportunity.md`](military-opportunity.md) | Living military classifications and opportunity sets for Traditionalist–Innovator. |
| [`cost-attestation.md`](cost-attestation.md), [`gate-foundation-costs.md`](gate-foundation-costs.md) | Producer cost attestation for Prosperous–Militarist. |
| [`villager-request-bounds.md`](villager-request-bounds.md) | Bounded Villager request evidence for Economy identity. |
| [`save-68_9-compatibility.md`](save-68_9-compatibility.md), [`diplomacy-qualification-protocol-v1.md`](diplomacy-qualification-protocol-v1.md), [`military-metric-review-2026-10-06.md`](military-metric-review-2026-10-06.md) | Header compatibility, diplomacy qualification and the October military metric review. |

When these sources differ, the [Design Library](../product/README.md) governs product meaning and the contracts govern extraction mechanics; raise any conflict rather than harmonizing it silently.

## Integrity

| File | SHA-256 |
|---|---|
| `Age-of-Friends-Replay-Analysis-Foundation.md` | `a878ad5c6323914b34ba7a28dd6391f47bfe79e00a9110306a9335691e935c65` |
| `../../replay-tools/canonical-replay-v1.schema.json` | `ce77a16a94bf1f44f56aa11c0445b29d9d0372777f126ca3e676b747822d0c97` |
| `townbell-capability-matrix.csv` | `2506011e77cf17a5f4c6bd2d36aae6bcf1b6f85fde62462c44fe5982e4d1d4ce` |
| `../architecture/replay-extraction-contract-v1.md` | `c602f17899aaddd1e20c975d67ec0f2415d9e19b5f5283e3b729fca5d13d7009` |

These hashes cover the repository bytes after this foundation was synchronized. Change an authoritative source by creating a deliberately versioned successor and updating this index, continuity and dependent contracts.

## Core evidence rule

Preserve direct parser facts, deterministic reconstructions, inferred analysis and league scoring as separate versioned layers. Queue/order/placement/click/command terminology stays precise unless stronger evidence exists. Source identity and raw unknown evidence remain recoverable from canonical artifacts. Uploaded recordings are temporary and can be deleted only after verified canonical extraction and durable persistence; players retain their originals. New metrics should consume retained canonical evidence; only a missing or incorrectly decoded source primitive justifies binary replay reprocessing.
