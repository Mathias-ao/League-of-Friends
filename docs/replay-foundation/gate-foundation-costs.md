# Gate foundation costs (build 188329)

The pinned primary tech tree prices one placement orientation of each gate: 487 Gate (Stone 30) and 792 Palisade Gate (Wood 30). Recordings place the other orientations under their own object IDs, which no pinned public source prices. Until now those requests were counted as unknown cost, which made Prosperous–Militarist Pending.

## Source

`scripts/extract-gate-foundation-costs.py` reads the game's own data file (`resources/_common/dat/empires2_x2_p1.dat`) with `genieutils-py==0.1.2`. The data file itself is not committed. The extract `replay-tools/entity-catalog/game-data-188329-gate-foundations.json` records:

- the data file's SHA-256 and the parser version;
- the result of a cross-check of every explicit cost in the pinned 188329 catalogue against the data file: units, buildings and technologies, 603 entries, 0 mismatches.
  - The check compares listed amounts. Town Center stone is stored with deduction flag 0, and the pinned source counts it.
- for each gate-class object a Villager can place:
  - its cost and deduction flags;
  - whether the cost is the same in every civilization table;
  - whether it disappears when built;
  - the gate part it becomes.

**Build identity.** The extract agrees with the pinned 188329 catalogue and comes from the 188329 install:

- The same install's game executable embeds its build string, `101.103.57257.0 188329 Retail Steam release_13_1_0 - 20261014.01 ADO`. The extractor reads it, records the executable's SHA-256, and refuses to run unless the build equals the catalogue's `referenceGameBuild`. The builder repeats that check.
- The 603-entry agreement alone could not distinguish 188329 from a neighbouring build where only gate costs differ. The embedded build string can.
- The cross-check was run against the base catalogue before gate pricing was applied.

## Construction semantics

- Every placeable gate object is a foundation. It disappears when built and becomes a gate part that a Villager cannot place. Those parts (for example 63, 64, 88, 659) carry no independent placement and stay unpriced.
- In the nine retained compatibility recordings, only foundation IDs occur, one row per command. No part ID occurs. So one placement is charged once.

## Catalogue application

`scripts/build-aoe2-entity-catalog-v2.mjs` applies the extract for build 188329 only. It applies it only to gate-class rows that the pinned sources list without a cost, so 487 and 792 keep their primary cost. The builder fails if any of the following does not hold:

- the extract matches the catalogue's source version and build;
- the cross-check is non-empty with no mismatches;
- the cost is the same in every civilization;
- every deduction flag is 1;
- the foundation disappears when built;
- the part it becomes is not placeable.

Priced IDs: 488, 490, 491, 665, 666, 673 and 674 at Stone 30; 796, 800 and 804 at Wood 30. Each carries `fieldProvenance.cost: "game_data"`. The catalogue records `gameDataSource`. The 185872 catalogue is unchanged, and its gates stay unknown.

## Residual, not verifiable from game data

Placing a gate over existing wall replaces those wall segments. Whether the game refunds any of their cost is runtime behaviour that the data file does not describe. The commitment measure counts requests, so both the wall request and the gate request remain counted, exactly as before this change.

## Redistribution scope

- **Committed:**
  - the extractor script;
  - a derived factual extract: object IDs, internal names, base resource amounts, deduction flags, construction links, the cross-check result, and SHA-256 hashes of the data file and executable;
  - the embedded build string.
- **Not committed, and must never be:** the game data file, the executable or any other game file or asset. No game bytes, graphics, sounds or text strings beyond the internal object names.
- **Admission:** approved on release issue #218 as a bounded technical source, restricted to build 188329.
- **Before release:** an independent reproduction of the extraction, or equivalent provenance verification, is required. The confirmation of permissible redistribution scope is recorded there.

## Reproduce

1. Install `genieutils-py==0.1.2` in an isolated environment.
2. From an AoE II DE build-188329 install, run the following, where the catalogue is the base 188329 catalogue (`gameDataSource` and the `game_data` costs removed, SHA-256 `7a3b8958…`):

   ```
   python -I scripts/extract-gate-foundation-costs.py <install>/resources/_common/dat/empires2_x2_p1.dat <base catalogue> <out.json> <install>/AoE2DE_s.exe
   ```

3. The output must equal the committed extract byte for byte.
