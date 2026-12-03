# Source index and decision boundaries

Snapshot: 2026-12-03. Repository `Mathias-ao/League-of-Friends`; inspected main `c153f6bacc52ce24a5698d9a250652b7adb7ec72`; source-accepted, unmerged draft PR #295 head `1eb185add1acd0dc066965b28aa068f0614f78d7`. This index is a routing aid, not new policy. The fourteen files are condensed preservation drafts; explicit owner edits to 00 and 03 are retained. The existing original documents and issue history are not deleted or replaced. Source acceptance details and current integration state are in [CHECKPOINT.md](CHECKPOINT.md).

| ID | Source | Use |
|---|---|---|
| S00 | [Core Identity](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/project/CORE-IDENTITY.md) | Identity; October Event mechanics contain superseded material; original recording retention takes precedence over obsolete deletion text. |
| S01 | [Season scoring V1](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/design/season-leaderboard-points-v1.md) | Exact scoring and correction rules, not current schedule. |
| S02 | [#281](https://github.com/Mathias-ao/League-of-Friends/issues/281) | Owner Event timetable, roster changes, creation UX and civ pool clarifications. |
| S03 | [#282](https://github.com/Mathias-ao/League-of-Friends/issues/282) | Event/Season UX, navigation, admin. |
| S04 | [#294](https://github.com/Mathias-ao/League-of-Friends/pull/294) | Event journey, exclusive ordinary Round Table pairing. |
| S05 | Owner-supplied “AoF V1 — Gold Economy, The Reckoning & The Imperial Verdict”, 400-line pasted work order, 3 Dec 2026 in Design Curator conversation; owner edits and Round Table discussion in project | Proposed development design, explicitly unresolved rules and provisional values. Preserve original attachment with the chat. Not a blanket approval. |
| S06 | [#292](https://github.com/Mathias-ao/League-of-Friends/pull/292), [#293](https://github.com/Mathias-ao/League-of-Friends/pull/293), [#295](https://github.com/Mathias-ao/League-of-Friends/pull/295) | Rating foundations, inert economy contracts, accepted source candidate (see checkpoint), not runtime approval. |
| S07 | [Statistics experience](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/design/statistics-experience.md) | Statistical scopes and vocabulary. Later S08 governs accomplishment counts. |
| S08 | [Integrated semantic decisions](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/project/AOF-V1-INTEGRATED-SEMANTIC-DECISIONS-2026-10-28.md) | Binding 29/31 Oct decisions, trophy transfer, accomplishment and source rules; embedded CI/status historical. |
| S09 | [#218](https://github.com/Mathias-ao/League-of-Friends/issues/218), [award registry](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/design/awards-records-v2-registry.json) | V1 award/acceptance baseline. Registry path verified; detailed individual entitlements not audited in this pass. |
| S10 | [Personality preview](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/implementation/player-personality-v1-worker3.md), [#260](https://github.com/Mathias-ao/League-of-Friends/pull/260) | Older method proposal and later qualification reference; do not adopt old sample gates/weights automatically. |
| S11 | [#291](https://github.com/Mathias-ao/League-of-Friends/pull/291), [shared contract](https://github.com/Mathias-ao/League-of-Friends/tree/c153f6bacc52ce24a5698d9a250652b7adb7ec72/contracts/social-v1) | Private progression scope; source and activation gates. |
| S12 | [Relationship approved baseline](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/architecture/relationship-v1-approved-baseline-2026-10-13.md) | Direction, reciprocity, cooling, exceptional cases. |
| S13 | [Owner clarification #195](https://github.com/Mathias-ao/League-of-Friends/issues/195) | Chronicle experiential interpretation; proposals are not automatic new scoring. |
| S14 | [Player Chronicle Book](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/architecture/player-chronicle-book-v1.md) | Personal book, pair×Battle narrative, privacy. |
| S15 | [#236](https://github.com/Mathias-ao/League-of-Friends/issues/236) | Dispatches and Personal Leaf. |
| S16 | [#220](https://github.com/Mathias-ao/League-of-Friends/issues/220) | Earlier War Room vision; do not restore obsolete points. |
| S17 | [#232](https://github.com/Mathias-ao/League-of-Friends/issues/232) | Later restriction: no new positive legacy points; challenges/stakes and separate honours. |
| S18 | [#252](https://github.com/Mathias-ao/League-of-Friends/issues/252) | Responsiveness reference cited by #282; not separately inspected in this pass. |
| S19 | [Accepted balance guide](../design/economy-balance.md), [proposed balance configuration](../../functions/config/economy-balance.json) | #295 proposed values and runtime authorization boundaries; source acceptance only. |

## Decision watchlist (not an implementation assignment)
- PR #295 source-accepted and unmerged at this checkpoint: FFA elimination payout, survivorship automation, FFA Imperial qualification and paid handicaps require approved policy/evidence; streak and Bye settlement require qualified authoritative inputs. Do not equate implementation with approved policy or activation.
- Reconcile ordinary versus special/semi-open Warmup formats and scoring caps only where needed. Special Warmups may not use Round Table mechanics (owner edit).
- Keep Gold/Power Rating cross-Season persistence, testimony cutoff/dispute procedure, multi-Game elimination settlement and War Room opening/stakes explicitly unresolved unless a later owner decision settles them.
- FFA ceremony and War Room “Reckonings” naming overlap remains a future clarification, not a blocking rename.
- The Core Identity owner edit removed the specific Knight sentence; retain neutral Retainer terminology without reintroducing a new unlock rule.
