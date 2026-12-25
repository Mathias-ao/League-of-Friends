# Source index and decision boundaries

The specifications cite these source IDs in their *Sources* sections. They record where a decision came from; the [specifications](README.md#feature-routing) and companion documents are the current policy. Links pinned to a commit stay readable after the documents were removed from `main`. Live status is in [Status](../STATUS.md).

| ID | Source | Use |
|---|---|---|
| S00 | [Core Identity](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/project/CORE-IDENTITY.md) | Identity; October Event mechanics contain superseded material; original recording retention takes precedence over obsolete deletion text. |
| S01 | [Season scoring V1](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/design/season-leaderboard-points-v1.md) | Exact scoring and correction rules, not current schedule. |
| S02 | [#281](https://github.com/Mathias-ao/League-of-Friends/issues/281) | Owner Event timetable, roster changes, creation UX and civ pool clarifications. |
| S03 | [#282](https://github.com/Mathias-ao/League-of-Friends/issues/282) | Event/Season UX, navigation, admin. |
| S04 | [#294](https://github.com/Mathias-ao/League-of-Friends/pull/294) | Event journey, exclusive ordinary Round Table pairing. |
| S05 | Owner-supplied “AoF V1 — Gold Economy, The Reckoning & The Imperial Verdict”, 400-line pasted work order, 3 Dec 2026 in Design Curator conversation; owner edits and Round Table discussion in project | Proposed development design, explicitly unresolved rules and provisional values. Preserve original attachment with the chat. Not a blanket approval. |
| S06 | [#292](https://github.com/Mathias-ao/League-of-Friends/pull/292), [#293](https://github.com/Mathias-ao/League-of-Friends/pull/293), [#295](https://github.com/Mathias-ao/League-of-Friends/pull/295) | Rating foundations, inert economy contracts, accepted source candidate (see checkpoint), not runtime approval. |
| S07 | [Statistics experience](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/design/statistics-experience.md) | Statistical scopes and vocabulary. Later S08 governs Commendation counts. |
| S08 | [Integrated semantic decisions](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/AOF-V1-INTEGRATED-SEMANTIC-DECISIONS-2026-10-28.md) | Read the 6 December High Distinction amendment with [Recognition Edition 1.4](design/14-achievements-awards-honours.md). October freezes, gate proposals, review tables and CI are historical where superseded. [Opening mastery and Three Schools](design/14a-opening-mastery.md) governs the 9 December approved progression, hidden Schools and revised epithet. |
| S09 | [#218](https://github.com/Mathias-ao/League-of-Friends/issues/218), [recognition numbers and identities](../design/recognition.md) | Release and retained source evidence. The current sixteen-honour and three legendary recognition rules supersede the earlier ten-honour snapshot. Reconcile runtime registry and fixtures during implementation. |
| S10 | [Personality preview](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/implementation/player-personality-v1-worker3.md), [#260](https://github.com/Mathias-ao/League-of-Friends/pull/260) | Older method proposal and later qualification reference; do not adopt old sample gates/weights automatically. |
| S11 | [#291](https://github.com/Mathias-ao/League-of-Friends/pull/291), [shared contract](https://github.com/Mathias-ao/League-of-Friends/tree/c153f6bacc52ce24a5698d9a250652b7adb7ec72/contracts/social-v1) | Private progression scope; source and activation gates. |
| S12 | [Relationship approved baseline](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/architecture/relationship-v1-approved-baseline-2026-10-13.md) | Direction, reciprocity, cooling, exceptional cases. |
| S13 | [Owner clarification #195](https://github.com/Mathias-ao/League-of-Friends/issues/195) | Chronicle experiential interpretation; proposals are not automatic new scoring. |
| S14 | [Player Chronicle Book](https://github.com/Mathias-ao/League-of-Friends/blob/c153f6bacc52ce24a5698d9a250652b7adb7ec72/docs/architecture/player-chronicle-book-v1.md) | Personal book, pair×Battle narrative, privacy. |
| S15 | [#236](https://github.com/Mathias-ao/League-of-Friends/issues/236) | Dispatches and Personal Leaf. |
| S16 | [#220](https://github.com/Mathias-ao/League-of-Friends/issues/220) | Earlier War Room vision; do not restore obsolete points. |
| S17 | [#232](https://github.com/Mathias-ao/League-of-Friends/issues/232) | Later restriction: no new positive legacy points; challenges/stakes and separate honours. |
| S18 | [#252](https://github.com/Mathias-ao/League-of-Friends/issues/252) | Responsiveness reference cited by #282; not separately inspected in this pass. |
| S19 | [Balance guide](../design/economy-balance.md), [balance configuration](../../functions/config/economy-balance.json) | The Final Event Design supersedes the #295 numerical proposal. Runtime authorization is separate. |

## Decision watchlist (not an implementation assignment)
- The final approved Event rules replace earlier Gold and Reckoning proposals in the active Design Library. Paid handicaps still require controlled, genuine recording evidence.
- Reconcile ordinary versus special/semi-open Warmup formats and scoring caps only where needed. Special Warmups may not use Round Table mechanics (owner edit).
- Gold and winning streaks persist across official Seasons. The 24-hour testimony cutoff and single-Game FFA launch scope are approved. Power Rating persists across official Seasons. Apply the approved War Room opening and fee rules in their companion designs.
- FFA ceremony and War Room “Reckonings” naming overlap remains a future clarification, not a blocking rename.
- The Core Identity owner edit removed the specific Knight sentence; retain neutral Retainer terminology without reintroducing a new unlock rule.
