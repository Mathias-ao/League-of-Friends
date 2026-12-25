# Editing the Gold balance

Edit [economy-balance.json](../../functions/config/economy-balance.json) to prepare a new Gold balance. A numerical change requires a new `policy.policyId`. Use a short identifier such as `SEASON_1_BALANCE_2`. Gold and rating thresholds use whole numbers.

| Field | What it controls |
| --- | --- |
| `policy.cutoff` | Gap at which an established player punches up or down. A player with an unavailable or provisional rating keeps both sides neutral. |
| `policy.warmupCompletion`, `policy.warmupVictoryCompletion`, `policy.victory` | Ordinary Warmup participation after defeat and victory, and the 1v1 victory bounty by tier. |
| `policy.streak` | Ascending victory thresholds and nondecreasing Gold. The highest qualifying reward applies. |
| `teamStreakPayoutMultiplier` | Each eligible team victor earns 0.5 of the configured bounty for each qualifying defeated opponent. Team-enabled streak tiers must be even whole-Gold amounts. |
| `policy.imperialParticipation` | The existing contract field for the Warmup bounty earned by defeating the Emperor. |
| `policy.mainService`, `mainVictory`, `mainImperialVictory` | Main Event participation once per Event, Battle victory and the additional Main Event Imperial Bounty. |
| `elimination`, `finalEventRewards.ffaImperial` | Gold by opponent tier for each qualified personal elimination and the additional bounty for the Emperor's qualified personal eliminator. |
| `finalEventRewards.multiplayerWarmupVictory`, `finalEventRewards.mercenaryService` | Fixed ordinary multiplayer Warmup victory bounty, paid to every winner of a team Warmup or a shared FFA, and authorized Mercenary service payment. |
| `finalEventRewards.soleFfaVictory` | Optional. The victory amounts for exactly one official winner of an FFA, with or without diplomacy: `warmup` replaces the multiplayer bounty and `mainEvent` replaces `mainVictory`. They need `minimumStarters` official starters, so a duel played as an FFA earns the ordinary victory. Neither can be lower than the amount it replaces. A policy without it pays every FFA winner the ordinary amount. |
| `ffaPlacement.warmup`, `ffaPlacement.mainEvent` | Optional. Gold for `second` and `third` place in an FFA without diplomacy, from `minimumStarters` official starters. A policy without it pays no places. |
| `policy.bye` | Compensation for an eligible Bye. |
| `handicapPrices` | Approved prices for the listed Warmup handicap percentages (owner, 22 December 2026); purchases stay inactive. |

| Policy | Difference | For |
| --- | --- | --- |
| `FINAL_EVENT_1` | No sole FFA victory and no places | Events that already froze it |
| `FINAL_EVENT_2` | Adds `soleFfaVictory` and `ffaPlacement` (owner, 24 December 2026) | Events created after it is released |

The file holds only the policy for new Events. Each Event stores its complete policy, and settlement reads that copy. On every read the stored fields are validated and fingerprinted again, so a new field must be optional and must stay absent from older policies. Adding, removing or changing any stored field is refused.

**FFA places.** Settlement pays each place on its own, only when it is verified for the current result from the evidence Season Points use, and never from elimination testimony. A place that is not verified stays Pending and every other reward still settles. Later, changed or withdrawn evidence and corrected results settle by signed difference. Tied players share the Gold of the places they occupy, each rounded down to whole Gold. Warmup places follow the elimination order whenever conquest is on, including the Standard victory with Wonder and relics. A Game proven to be won by Wonder, relics or King of the Hill has no places: nothing is paid, owed or shown as pending, and all other rewards stay. While the recording does not rule such a win out, the places stay Pending. Special Warmups and custom victory rules pay no places. Season Points have no places in Warmups. No recording method is qualified yet, so all places are Pending today.

A Warmup without agreed Gold terms pays only the Event's own completion and win amounts, which are 0 unless the Event sets them. This covers a Special Warmup, an Event without a Gold policy and an Event without exclusive ordinary pairing. The former challenge bonus for facing a stronger opponent ended on 24 December 2026 for new Warmups. A Warmup agreed before the release keeps the bonus it stored, also through corrections and withdrawals.

Run `npm run build --prefix functions`. The build validates the balance and prints its version and SHA-256 fingerprint. The validator checks supported fields and percentages, safe numbers, reward ordering and streak thresholds. Optional explanatory text belongs in `$comment`.

Submit the file change for review with the printed fingerprint. Release approval identifies the Season, policy version and fingerprint. An authorized release names the current policy with `AOF_EVENT_GOLD_FINGERPRINT`. A Season uses it if the Emperor approved it when opening the Season, or if `AOF_EVENT_GOLD_SEASON` names the Season. If a release changes the policy during a Season, name that Season there, or new Events are refused. Settlement additionally requires `AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS`, a comma-separated list of the policies authorized to write in that Season. Include an older fingerprint only when that policy remains authorized to settle or correct its frozen agreements. An agreed pairing or Event retains its original snapshot for settlement and correction. New values apply only to new Events, and agreements in an Event always use that Event's policy. The checked-in final Event balance has owner-approved gameplay values. Enabling a policy requires separate release authorization. Handicap purchases stay inactive pending recording qualification and release authorization.

Cross-Season streak settlement requires its own authorized inputs. Set `AOF_EVENT_STREAK_PROJECT` to the exact Firebase project, `AOF_EVENT_STREAK_SEASONS` to the complete official Season list starting at the approved genesis, and `AOF_EVENT_STREAK_AUTHORIZED_POLICIES` to a JSON object mapping payable Season IDs to arrays of authorized frozen policy fingerprints. The history list does not authorize payouts. Append later Seasons in order. Retain prior Season and policy authorizations when corrections may affect them. Test projects and official Season lists are distinct.

**Releasing a new policy in a running Season.** Release all Functions first, then change the settings together:

| Setting | Change | If it is not changed |
| --- | --- | --- |
| `AOF_EVENT_GOLD_FINGERPRINT` | Replace with the new fingerprint | Creating an Event in that Season fails, because the setting and the file differ. Existing Events are unaffected. |
| `AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS` | Add the new fingerprint and keep the older ones | Events with the missing policy pay and correct nothing. Once it is added, each settles at its next change. |
| `AOF_EVENT_STREAK_AUTHORIZED_POLICIES` | Add the new fingerprint to the Season and keep the older ones | Streaks broken in Events with the missing policy pay nothing. Removing a policy that has already paid stops all streak settlement. |

Write the settlement list without a trailing comma or an empty entry: one invalid entry stops all Gold settlement, for every policy.

If Event Gold is not enabled for the Season, nothing needs to change and new Events freeze no policy. Once an Event stores the new policy, never return to a build that does not know its fields: that build refuses the Event's Gold.
