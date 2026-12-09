# Cruelty C1 calibration study (pilot evidence, not policy)

**Status.** **Owner decision:** the owner approved **four qualifying strong commands spanning at least 45 in-game seconds** (at least one a strong economic command) as the initial ordinary C1 threshold, replacing the integrated 2 strong commands / 5 s ([#317](https://github.com/Mathias-ao/League-of-Friends/pull/317)); the method version is bumped to `AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2`. The owner assessed the supplied calibration figures and gameplay logic below, not the underlying recordings or detector implementation, and the limited genuine corpus does not establish final balance. Command volume alone never determines significance; Cruelty stays accessible across civilizations, army compositions and skill levels and distinct from ordinary aggression and military superiority; unsuccessful but substantive economic harassment may qualify; future independently qualified shorter materiality routes are not excluded. The 4 / 60 s row below was the earlier favoured candidate; the approved 4 / 45 s row gives 1v1 2, 2v2 4, 4v4 5, FFA 0 admitted deeds.

**Corpus and limits.** The four retained hash-pinned genuine recordings (1v1, 2v2, 4v4, FFA), one game each. They are case studies, not population statistics. No civilization data is present in the statistics, so cavalry bias could not be tested. Counts below are **actually admitted** C1 deeds through the full source method (fixed opposition, linked Raid V3 episode naming the victim, one per Game and directed pair), obtained by running the authentic admission with each threshold; they are lower than raw qualifying-episode counts (for example 4/60 s: 4v4 4 admitted against 6 candidate pairs).

| Threshold (strong commands / span) | 1v1 (2 players) | 2v2 (4) | 4v4 (8) | FFA (8) |
|---|---|---|---|---|
| Current 2 / 5 s | 2 deeds, 2 attackers | 5, 3 | 11, 7 | 0 |
| 4 / 15 s | 2, 2 | 4, 3 | 8, 6 | 0 |
| 4 / 45 s | 2, 2 | 4, 3 | 5, 4 | 0 |
| **4 / 60 s (favoured candidate)** | **1, 1** | **3, 3** | **4, 3** | 0 |
| 8 / 60 s | 1, 1 | 1, 1 | 3, 3 | 0 |

FFA admits nothing at any threshold because dynamic diplomacy does not prove fixed opposition.

**Findings.**
- The current threshold credits almost every player (1v1 2 of 2, 2v2 3 of 4, 4v4 7 of 8), so it does not separate ruthless economic warfare from ordinary competent raiding.
- Stage 1 needs 4 units and a Battle caps at 3. At the current threshold two ordinary 4v4 games are enough; 1v1 players earn at most one deed per game.
- At 4 / 60 s only sustained campaigns remain (for example 1v1 one player's 467 s raids of 11 and 31 strong commands; 4v4 three of eight attackers). A 54 s, 16-command 1v1 raid falls just below 60 s while 4 / 45 s retains it: the span edge is sensitive on this small corpus.
- Command counts reach 40 to 55 in some episodes, so count-led thresholds favour fast clickers; the span-led gate does not penalise lower-APM players who raid for as long.
- Dedupe keeps the earliest qualifying episode per pair, not the strongest. At ordinary grade this is harmless; under a span-led gate it can credit a weaker episode while a stronger one is deduped.
- Team size raises available pairs: about 1.0, 1.25 and 1.4 deeds per player in 1v1, 2v2 and 4v4 at the current threshold.

**Recommendation.** Adopt 4 / 60 s as the conservative pilot (implementation is a two-constant change plus authentic-count updates), keep it labelled candidate calibration, and revisit with more recordings. Do not apply it until the Organiser approves.
