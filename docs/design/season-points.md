# Editing Season Points

[season-points.json](../../functions/config/season-points.json) is the only home of the Season Points amounts. [01](../product/design/01-season-leaderboard.md#competitive-scoring) says what earns them. The website announces the same file.

`versions` lists every version that a stored Match may name. `current` is the version that a new Event stores. Settlement never reads `current`.

| Version | Main Event victory in 1v1 or teams | FFA victory | Diplomatic FFA pool | For |
| --- | --- | --- | --- | --- |
| `AOF_SEASON_POINTS_V1` | 6 | 6 | 6 | Events created before version 2 is released |
| `AOF_SEASON_POINTS_V2` | 6 | 9 | 9 | Events created after it (owner, 23 December 2026) |

Every other amount is the same in both.

| Field | What it controls |
| --- | --- |
| `warmup.participation`, `warmup.victory` | The best eligible Warmup per Event. Victory is added to participation. |
| `mainEvent.participation` | The designated Main Battle, win or lose. |
| `mainEvent.victory.duelOrTeam`, `mainEvent.victory.ffa` | Winning a 1v1 or team Main Battle, or an FFA without diplomacy. |
| `mainEvent.victory.diplomaticFfaPool` | Shared equally by the winners of a diplomatic FFA. |
| `mainEvent.againstEmperor` | Added for each Main Battle winner when the Emperor plays and loses. |
| `placement.second`, `placement.third` | Verified places in a nondiplomatic FFA, paid from `minimumStarters` players. Tied players share the places they occupy. |

All values are whole numbers of at least 1, because settlement recognises a participation or a win by its positive points.

**Which version applies.** An Event's scoring is fixed when the Event is created, drafts included. Its Main Battles, Warmups and later added Battles all store the Event's version, whenever its plan is approved. Settlement, corrections, withdrawals and the website use the version stored in the Match. Scoring stored before versions existed keeps its own stored amounts. An unknown version is refused.

Run `npm run build --prefix functions`. It validates the file and prints each version with its SHA-256 fingerprint, and the version for new Events. A missing field, an invalid number, an unapproved or missing version, or changed numbers under an approved version stops the build, and stops the Functions from loading. Explanatory text belongs in `$comment`.

**Approval.** The approved fingerprints are in one list in [seasonPointsBalance.ts](../../functions/src/engines/seasonPointsBalance.ts), with the owner's decision for each. The recorded decision plus the independent review is enough approval, without a separate approval record, and new numbers go live only with a release the owner approves (owner, 23 December 2026; [System Map](../product/SYSTEM-MAP.md)).

**Releasing a new version.** Release all Functions and the website together, and create no Event until both are live: older Functions refuse the new version, and an older website shows no points text for it. The build must print the new version for new Events. Once an Event stores the new version, never return to a build without it, because that Event's Battles could not settle or be corrected.

**A new version.** Add it to `versions` and its fingerprint to the approved list, and set `current`. Never change or remove an earlier version. It needs the owner's approval of its numbers and of when it starts.
