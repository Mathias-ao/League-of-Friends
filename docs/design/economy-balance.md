# Editing the Gold balance

Edit [economy-balance.json](../../functions/config/economy-balance.json) to prepare a new Gold balance. A numerical change requires a new `policy.policyId`. Use a short identifier such as `SEASON_1_BALANCE_2`. Gold and rating thresholds use whole numbers.

| Field | What it controls |
| --- | --- |
| `policy.cutoff` | Gap at which an established player punches up or down. A player with an unavailable or provisional rating keeps both sides neutral. |
| `policy.warmupCompletion`, `policy.victory` | Ordinary Warmup completion and additional victory pay by tier. |
| `policy.streak` | Ascending victory thresholds and nondecreasing Gold. The highest qualifying reward applies. |
| `teamStreakPayoutMultiplier` | Each eligible team victor earns 0.5 of the configured bounty for each qualifying defeated opponent. Team-enabled streak tiers must be even whole-Gold amounts. |
| `policy.imperialParticipation` | The existing contract field for the Warmup bounty earned by defeating the Emperor. |
| `policy.mainService`, `mainVictory`, `mainImperialVictory` | Main Event participation once per Event, Battle victory and the additional Main Event Imperial Bounty. |
| `elimination` | Gold by opponent tier for each qualified personal elimination. |
| `policy.bye` | Compensation for an eligible Bye. |
| `handicapPrices` | Proposed future prices for the listed Warmup handicap percentages. |

Run `npm run build --prefix functions`. The build validates the balance and prints its version and SHA-256 fingerprint. The validator checks supported fields and percentages, safe numbers, reward ordering and streak thresholds. Optional explanatory text belongs in `$comment`.

Submit the file change for review with the printed fingerprint. Release approval identifies the Season, policy version and fingerprint. An authorized release selects new Event policy with `AOF_EVENT_GOLD_SEASON` and `AOF_EVENT_GOLD_FINGERPRINT`. Settlement additionally requires `AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS`, a comma-separated list of the policies authorized to write in that Season. Include an older fingerprint only when that policy remains authorized to settle or correct its frozen agreements. An agreed pairing or Event retains its original snapshot for settlement and correction. New values apply only to new applicable agreements. The checked-in balance is a proposal for controlled verification. Enabling an economic policy requires separate authorization. Handicap prices remain placeholders pending recording qualification and purchase policy approval.

Cross-Season streak settlement requires its own authorized inputs. Set `AOF_EVENT_STREAK_PROJECT` to the exact Firebase project, `AOF_EVENT_STREAK_SEASONS` to the complete official Season list starting at the approved genesis, and `AOF_EVENT_STREAK_AUTHORIZED_POLICIES` to a JSON object mapping payable Season IDs to arrays of authorized frozen policy fingerprints. The history list does not authorize payouts. Append later Seasons in order. Retain prior Season and policy authorizations when corrections may affect them. Test projects and official Season lists are distinct.
