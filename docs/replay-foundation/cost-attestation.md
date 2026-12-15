# Producer cost attestation (Prosperous–Militarist)

Specification 08 §5.4 and the PR #260 boundary require more than zero
unpriced-command counters. The consumer must know which catalogue the producer
actually selected and that every positive request entering either window was
priced from an explicit source cost.

## Producer (`replay-tools/cost_attestation.py`)

Inside the immutable statistics artifact, `livingHistoryEvidence` records:

- `catalogSelection`: `mode` (`BUILD_EXACT` only when the projector selected the
  build's exact catalogue without an explicit override; otherwise
  `HISTORICAL_FALLBACK` or `EXPLICIT_OVERRIDE`), the source game build and the
  selected file's SHA-256.
- Per participant, `costAttestation.early` (0–20:00) and `costAttestation.whole`
  (whole observed interval). Each counts positive Villager/unit queue, research,
  building and wall requests, and returns covered, `unknownCost`, `invalid` and
  `coveredTotal`. It also lists the unknown entities.

A request is covered only when its catalogue entry has an explicit, non-empty,
numeric base cost.

- **Sourced free:** a cost that lists its resources with all amounts zero in the
  pinned primary data (Cartography `{Food: 0, Gold: 0}`; the never-trained
  dismounted Konnik). It is covered, counted in `sourcedFree`, and adds nothing
  to the total.
- **Unknown, never free:** missing entities and missing or empty costs, such as
  Tracking (`{}` in primary data) and the label-only gate foundation variants.

The following count as invalid instead of being skipped silently:

- duplicate or missing event IDs;
- clocks outside the observed interval;
- mismatched signed and requested quantities;
- unrasterisable walls.

Costs are never inferred from names. A window is
`COMPLETE_OBSERVED_POSITIVE_REQUEST_COVERAGE` only with at least one positive
request, every request covered, none unknown or invalid, and a positive total.

## Consumer (`attestedCostCoverage`)

Without a per-source review, the Living History reader offers the attestation
only for current automatic-progression evidence from the exact pinned producer
(`currentProgressionEvidence`, which also binds source and artifact revisions).

The measurement then requires:

- `BUILD_EXACT` selection for the source's build, with the selected SHA equal
  to the Functions build pin and to the layer's `catalogSha256`;
- catalogue version `AOF_ENTITY_CATALOG_V1_2`;
- both windows complete;
- reconciliation with the measured inputs:
  - early `coveredTotal` equals the early commitment total;
  - whole `coveredTotal` equals the whole-Game commitment total;
  - whole covered count equals the priced request count.

The existing §5.4 conditions are unchanged:

- 20 minutes of observation;
- a complete terminal interval;
- the resource and military model versions;
- zero unpriced counters.

Reviewed per-source cost catalogues keep their existing path.

## Local measurement

The input was nine retained third-party 188329 1v1 recordings, 18 participants.
They are compatibility witnesses only, not progression evidence.

- **10 of 18 participants** qualify automatically. For those 10, the measured
  value is identical to the reviewed-catalogue path.
- **The other 8** fail closed only because they placed Gate or Palisade Gate
  foundation variants (`buildings:490`, `796`, `800`, `804`). These stay unknown.

### Gate foundation variants: source investigation

- Pinned primary data (aoe2techtree `e56728e7`, `data.json`) has no entry for
  the variants. Only the base Gate 487 (Stone 30) and Palisade Gate 792 (Wood 30)
  are priced.
- The pinned supplementary source (airef `9d75d03a`) supplies only the object ID,
  name and class (gate-class 939). It gives no cost and no base-gate link.
- The only link is the name, which is not admissible.
- A reliable source-backed price would need a reviewed source that carries the
  variants' own cost or an explicit base-object link. One example is a
  build-exact game-data extraction for 188329. That would be a new source method
  needing separate review.
