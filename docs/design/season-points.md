# Editing Season Points

[season-points.json](../../functions/config/season-points.json) is the only home of the Season Points amounts. [01](../product/design/01-season-leaderboard.md#competitive-scoring) says what earns them. The website announces the same file.

| Field | What it controls |
| --- | --- |
| `warmup.participation`, `warmup.victory` | The best eligible Warmup per Event. Victory is added to participation. |
| `mainEvent.participation` | The designated Main Battle, win or lose. |
| `mainEvent.victory.duelOrTeam`, `mainEvent.victory.ffa` | Winning a 1v1 or team Main Battle, or an FFA without diplomacy. |
| `mainEvent.victory.diplomaticFfaPool` | Shared equally by the winners of a diplomatic FFA. |
| `mainEvent.againstEmperor` | Added for each Main Battle winner when the Emperor plays and loses. |
| `placement.second`, `placement.third` | Verified places in a nondiplomatic FFA, paid from `minimumStarters` players. Tied players share the places they occupy. |

All values are whole numbers of at least 1, because settlement recognises a participation or a win by its positive points.

Run `npm run build --prefix functions`. It validates the file and prints its version and SHA-256 fingerprint. A missing field, an invalid number, an unapproved version, or changed numbers under an approved version stops the build, and stops the Functions from loading. Explanatory text belongs in `$comment`.

**Approval.** `AOF_SEASON_POINTS_V1` holds the amounts that were already live. Its approved fingerprint is in [seasonPointsBalance.ts](../../functions/src/engines/seasonPointsBalance.ts). This is a check in code, not an approval record.

**A new version.** Every scoring Match stores its version, and settlement and corrections of that Match keep using that version's numbers. The file holds one version today, so a second one must keep the first available, and needs the owner's approval of its numbers and of when it starts.
