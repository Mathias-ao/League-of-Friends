# P02 preparation report — OM-S01 Town Centre producer evidence

**Organiser 12 · 10 December 2026 · OM-S01 Pending.** The Organiser accepted the investigation. The evidence supports a bounded source correction and follow-up method work. It establishes no mastery result or source admission.

The investigation used main `3ae6d3a51ff0fe41cdbf74a6abedaabde6c6e23a` and the [P02 source oracles](02-opening-mastery.md#56-additional-source-method-acceptance-oracles-all-not_run) in PR #324. The correction starts at `e5c4147643cbc75a0564cc449a6bcf566fc56c8b`, which integrates #324. Scope and reservations are recorded in [release issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218#issuecomment-7594968263).

## Retained-source evidence

The 15 [registered originals](e2e/README.md) were checked first, followed by eight other retained originals. The 23 different SHA-256 hashes represent 22 recording GUIDs. The two `1v1_1`/`1v1_2` POVs share a GUID and count as one Game. Witness clocks below are recording sync elapsed times. Use the original hash, replay slot and operation ordinal/byte offset to identify a witness. Official Game authority and source-current revision would be separate requirements for later admission.

| Source witness | Original observations | Oracle disposition |
|---|---|---|
| `4v4.aoe2record`, SHA prefix `e415855f5223`, slot 8 | Initial TC `10035`. BUILD at (22,70) at 18:12.149 and (61,80) at 18:26.198. Additional single-selection Villager requests name `37520` at 21:42.822 (`op-000082396`) and `37457` at 21:43.452 (`op-000082428`). Nine single-selection requests per additional ID by 30:00. | OM-S01-P command positive. Requests 630 ms apart support candidate concurrent workloads. The two sites are independently observable. Exact producer-to-site correspondence, operational dates and continued availability require further evidence. |
| Same original, slot 4 | Initial TC `10010` plus `37875` and `37938` with 44/11/11 single-producer requests. The existing scheduler fits 64 of 66 by 30:00 with competing work omitted for a diagnostic. Restoring research yields `COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED`. | Replicates the producer evidence. The second expansion placement at 22:09.089 also misses the proposed 22:00 site gate. |
| `Multiple-team.aoe2record`, `4bc000405e0d`, slot 7 | Initial TC and two placements, `op-000115245` and `op-000133088`. Single-selection requests through 30:00 identify only `38768` and `65226`. | OM-S01-N. No third producer can be credited from placement count. |
| `aof-test-game-2.aoe2record`, `f7eee7367005`, slot 2 | Two additional single-use witnesses on build 185872. Fifteen other Villager commands select several TCs. `op-000251680` requests five with `11302`, `2164` and `11066` selected. | OM-S01-N. Five is one signed command amount. The source supplies no amount split. |
| `4v4`, slots 8 and 3 | Slot 8 requests Town Watch on `37457` inside the nominal 25-second window preceding its first Villager request. Slot 3 requests two Villagers from `39779` at 29:13.552 (`op-000108382`). | Research can compete on one exact TC. Its actual interval remains unverified. At nominal 25-second unit duration, the second earliest modeled finish in slot 3 is 30:03.552. |
| `water.aoe2record`, `d24efba7fe50`, slot 7 | 107 requested units become 99 in the scheduler's time-only control by 30:00 before charging Imperial research. The partial header recovers one typed starting Villager. | OM-A08 supports rejecting gross queue demand. OM-A13 has no whole-predicate Plough or Elite Boom positive. The control cannot supply a standard starting roster. |

The P02 synthetic OM-C02 discipline calculation gives 84.95575%, below Strong. OM-C06 gives 120 versus 112 at the two illustrative availability times, before extra research. Those inputs are illustrations, while the actual recordings leave the needed availability windows unresolved. Across the retained originals I found no signed negative Villager queue witness. Regression fixtures exercise negative and zero quantities separately.

## Corrected DE_QUEUE frame layout

On the five observed builds (158041, 180059, 180419, 185872 and 188329), all 26,861 recognized `DE_QUEUE` frames in the full-length shape survey had the same layout. In the modern action payload, the first 12 bytes hold the existing count, building type, unit type and signed amount fields. One four-byte word follows, then exactly the declared number of little-endian 32-bit selected-instance IDs. The intermediate word varies across originals, including zero and values above one. The correction assigns it no producer meaning. The count and total payload length must agree before reading the IDs. The survey count covers recognized queue frames and makes no completeness claim about other actions.

| Source position | Prior producer observation | Correct source observation |
|---|---|---|
| `4v4`, slot 4, `op-000086647`, byte 2,969,546 | `[1]` | `[37875]`, Villager `83`, amount 1. Wheelbarrow `op-000108100` at byte 3,281,981 independently identifies primary `37875`. |
| `aof-test-game-2`, slot 2, `op-000251680`, byte 3,921,472 | `[1, 11302, 2164]` | `[11302, 2164, 11066]`, Villager `83`, one amount of 5. |
| `1v1.aoe2record`, `ffcef31b311b`, slot 2, `op-000097139`, byte 1,732,245 | `[2]` | `[4652]`, unit `93`, amount 1. Serves as a non-Villager control and proves the intermediate word is variable. |

An unsupported DE_QUEUE envelope or selection shape retains the decoded signed amount and other decoded fields, supplies no selected IDs and carries `DE_QUEUE_PRODUCER_LAYOUT_UNVERIFIED`. Both canonical and native Recorded Events use [the same action normalization](../../../replay-tools/parse_replay.py). Regression coverage includes single and multi-selection, the unsupported-size negative, signed quantities, native parity, and a research command whose primary building differs from its wider selection.

Genuine end-to-end extraction of the 4v4, AoF test Game 2 and 1v1 originals produced equal canonical/native compact action and statistical inputs. Compared with prior extraction of those same hashes, only selected producer IDs changed on 1,961, 400 and 328 production rows respectively. Signed amounts, building types, units, clock/order and research primary IDs were preserved.

## Evidence revision and later use

New extractions identify `AOF_CANONICAL_NORMALIZER_V1_3`. Native extraction also records its extractor code hash and derives a new source revision from the changed code. The native processor fingerprint includes this normalizer's executable bytes and changes with the correction. The structural schema and pinned dependency are the same. Previous artifacts remain immutable historical data. Corrected producer evidence requires re-extraction from the retained original under the corrected normalizer and rebuilding the affected derivations against that new source revision. Reprojection from old native Recorded Events alone cannot repair IDs because those events omit raw operation bytes. Older IDs should not be used as evidence for OM-S01. The bounded correction performs no bulk reprocessing.

The recordings support decoded commands and a bounded inference candidate. Reliable idle/opportunity estimates still require producer lifecycle evidence and qualified competing research intervals. Producer identity and a feasible request workload alone cannot confirm command acceptance, construction completion, trained or surviving Villagers, affordability, or an exact idle interval. Keep the existing scheduler for that later method work, with first qualified use as the earliest modeled start for an additional TC, independent sites, per-producer cancellation and research, and explicit coverage through each cutoff.

Boom and The Plough may share that later workload estimate while retaining their separate time, site, farm and technology gates. Economy Personality and the Seal of Prosperity can share qualified 30-minute request and opportunity evidence under their own rules. The Gilded Dominion would require separate Market and Trade Cart qualification in its 45-minute window. Any later private SRC-G01 should target the evidence missing from the originals with independent clocked observations of first use, interruption, cancellation and unavailable producers. No additional Game is requested in this report.
