# Editing Power Rating

[power-rating.json](../../functions/config/power-rating.json) holds the Power Rating numbers. [06](../product/design/06-power-rating.md) says what the rating is for. The Gold balance owns the 100-point boundary for punching up or down.

| Field | What it controls |
| --- | --- |
| `baseRating` | Starting rating, also assumed for an unrated player when Battles are balanced. |
| `provisionalMatchCount` | Rated Battles before a rating counts as established. |
| `provisionalK`, `establishedK` | How far one Battle can move a provisional or an established rating. |
| `ratingScale` | Rating gap at which the stronger side is expected to win ten times as often as the weaker. |
| `teamSizeBonus` | Strength added to a team's average rating each time its size doubles. It matters only for uneven teams. |
| `minimumRating` | Lowest possible rating. `null` means none. |

Run `npm run build --prefix functions`. It validates the file and prints its version and SHA-256 fingerprint. A missing field, an invalid number, an unapproved version, or changed numbers under the approved version stops the build, and stops the Functions from loading. How a rating is rounded and how an FFA is rated are methods and stay in code. Explanatory text belongs in `$comment`.

**A new version** needs the owner's recorded decision, independent review and its fingerprint in [powerRatingBalance.ts](../../functions/src/engines/powerRatingBalance.ts). Every rebuild recalculates all rated Battles, so new numbers change past ratings too. Rating records store `AOF_POWER_RATING_V1` as profile `BUILTIN_DEFAULT`, version 0, the name it had before this file. A new version needs its own stored name.

**Going live.** This file is the only source of the numbers, for ratings and matchmaking. After a release with a new version, all ratings are rebuilt once within minutes. Final Season standings do not move.
