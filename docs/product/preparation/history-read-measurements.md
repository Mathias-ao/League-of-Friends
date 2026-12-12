# Complete private-history read: measurements and recommended direction

Engineering input, not product authority and not an accepted architecture. No limit, flag or runtime changes.

## Method
`functions/tests/support/history-read-measure-full.mjs`, Firestore and Storage emulators, one machine, one run per cell. One
Game per Battle; every source is a clone of the synthetic publication fixture. A throwaway copy of `lib/` has the
limits raised; the product keeps them. **Not represented:** hosted latency, genuine artifact sizes, series Battles,
memory limits of the deployed function. Treat times as relative.

## Current limits (unchanged)
64 own Games and 256 Battles per read, 512 KB response, 100 s read budget, 120 s callable timeout. The league-wide scan
also stops at 256 Matches by default (1,000 under `complete-scan`). Every size above 64 Games is refused by the product
today; the rows below come from the raised-limit copy.

## Current code, limits raised (full `readMyPersonalityHistory`)
| Own Games | Full read | of which one set-wide revalidation | Docs read | Downloads | Response |
|---|---|---|---|---|---|
| 64 | 34 s | 6.7 s | 4,618 | 64 | 293 KB |
| 65 | 35 s | 6.7 s | 4,690 | 65 | 297 KB |
| 128 | 67 s | 13 s | 9,226 | 128 | 581 KB |
| 256 | 133 s | 26 s | 18,442 | 256 | 1,157 KB |
| 512 | 265 s | 51 s | 36,874 | 512 | 2,308 KB |

- Linear: about 0.52 s, 72 document reads, 1 download and 4.5 KB of response per Game.
- Limits that would bind: the 512 KB response budget at about 112 Games; the 100 s read budget and 120 s callable timeout before 256.
- Owner-scoped `complete-scan` discovery (no unrelated Battles) returned an identical response in the same time.
- 64 Games with 512 KB of incompressible padding per artifact (assumed size): same time, 24 MB downloaded per read, peak RSS 179 MB (first read).

## Principal costs
1. **Sequential per-Game work.** Each Game's source is loaded and fenced one after another, about 25 round trips each.
2. **Set-wide revalidation, run twice** (end of collection, then again before the response): about 40% of the time.
3. **No redundant download within one read** (downloads = Games). **Across reads everything repeats:** every read, and each
   of the collector's other callers, downloads, verifies and decodes every artifact again.
4. Evidence projection is not a principal cost (about 43 ms at 64 Games in the earlier collector-only measurement).
5. All decoded statistics are held in memory together, so memory grows with Games times genuine artifact size.

## Prototypes (throwaway copy only; timing only)
These variants were measured for time, reads and memory. They check that every source is returned, **not** response
parity or that fencing still aborts on a concurrent change. They are not evidence of correctness.
| Variant | 64 | 256 |
|---|---|---|
| Current | 34 s | 133 s |
| Source loads 8 at a time, final source fences 16 at a time | 20 s | 65 s |
| Same, without the per-source intermediate fences | 16 s | 66 s |

Concurrency roughly halves the time. Removing intermediate fences saves reads (28%) but showed no reliable time gain, so
it does not justify changing the fencing semantics.

## Recommended direction (needs Organiser approval before building)
1. **Bounded concurrency** in the collector (source loads and per-source revalidation). Small, fencing unchanged.
   Raises no limit by itself.
2. **Per-Game evidence summaries, content-keyed**: derived only, keyed by source hash, artifact generation, statistics
   revision and extraction/processor revision. Each read still checks the current authority and uses a summary only if
   its key matches; a correction yields a new key, a withdrawal matches nothing, and a missing summary is recomputed or
   Pending. Removes downloads, decoding and held artifacts. It does **not** remove the per-Game authority reads.
3. **A bounded response** (summary plus paged detail), required beyond about 110 Games whatever else is done. This is a
   wire-contract change.
4. **Not recommended yet:** a per-player incrementally maintained ledger trusted by its own revision. It would make reads
   flat, but it needs every authority writer to update it synchronously, and writes made outside the application would be
   missed silently: the same gap that ruled out the indexed reader.

With 1 to 3 the cost stays linear in own Games; lifetime histories of several hundred Games are **not** solved until the
authority reads are bounded too. Before approving 2, measure genuine artifact sizes and hosted round-trip latency.
