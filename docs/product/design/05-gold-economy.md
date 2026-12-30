# 05 — Gold Economy

*Design Library · Final Event gameplay policy*

## Purpose
Gold represents payment for service to the Empire, rewards for competitive achievement and purchasing power for future opportunities. It is secondary recreational currency, not Season Points or Power Rating.

## Earning Gold
Warmup participation/victory, relative-skill bounties, streak-breaking, Imperial Bounties, Main Event Imperial Service and victory, FFA elimination and eligible Bye compensation.

An authorized Mercenary earns the configured service payment for a genuine completed Battle. The assisted Retainer receives applicable ordinary Warmup Gold. The Mercenary’s ordinary rewards remain attached to their formal Warmup. Any eligible streak bounty remains independent.

## Core rules
Gold persists across official Seasons. Main Event Service pays once per Event for genuine participation. Main Event victory pays each eligible winner per canonical Battle. A player who wins a Main Event FFA alone, with or without diplomacy, earns a larger victory reward when enough Retainers start; several winners each earn the ordinary one (owner, 24 December 2026). In ordinary Battles, the Imperial Bounty is for defeating the Emperor or their opposing team. In FFA, the separate Imperial Bounty belongs exclusively to the Emperor's qualified personal eliminator and can stack with the ordinary elimination bounty, regardless of the eliminator's official result. One fallen Retainer supports at most one qualified elimination. Second and third place in an FFA without diplomacy earn Gold in Warmups and the Main Event when enough Retainers start, on top of the other rewards. Tied Retainers share the Gold of their places in whole Gold. Each place must be verified for the current result and stays Pending until then. An FFA won by Wonder, relics or King of the Hill has no second or third place, neither Gold nor points; the winner is paid as usual, and everyone keeps participation, service, elimination and streak rewards (owner, 24 December 2026). Competitive, streak and Imperial Bounties can stack when independently eligible.

## Shared special victories

**Owner decision, 24 December 2026; not built yet.** When allies share an FFA won by a Wonder, relics or King of the Hill, the player who achieved it earns the full reward and each ally less:

| | Achieved it | Each ally | Ordinary shared win |
|---|---|---|---|
| Main Event victory | 70 | 35 | 50 |
| Warmup victory bounty | 40 | 10 | 20 |

Season Points do not change: the winners share them equally. The confirmed result names who achieved it ([04](04-main-event-reckoning.md#special-victories-how-the-field-was-won)); when allies held it together, the ordinary shared win applies. The amounts need a new Gold policy version, which the owner approves at its release.

## Living War Room Treasury

Use the existing Treasury and versioned fees from [12 — War Room](12-war-room.md). Reserve the issuer's fee when issuing and other payable fees on explicit consent. Spend once on authoritative genuine commencement. Release applicable reservations on verified refusal, expiry or cancellation before genuine play. Protect late, offline, in-flight, partial-series and disputed cases. Reconcile invalid settlement idempotently with an audit trail and neutral review, without automatic debt, punitive forfeiture or added penalties.

Eligible War Room warfare can change winning streaks. War Room warfare and Trophy Races pay no ordinary Event Gold, Imperial Bounties, streak-breaking Gold or Season Points. Neither Race changes streaks. Retain the existing Event awards and permitted stacking for qualifying Event Battles. No War Room wagers or participant-to-participant purse.

## Winning-streak eligibility

Ordinary 1v1 and team Battles in Warmup and the Main Event count. Paid handicap and Mercenary Battles can establish, extend and break a streak. FFA and FFA Diplomacy leave existing streaks unchanged.

Track each Retainer separately using current canonical Battle outcomes and source-verified chronology. Each Battle contributes one result per Retainer, including a multi-Game Battle. An unresolved result or order cannot prove a consecutive run. Use the configured thresholds once an independently eligible bounty breaks a verified winning streak.

Winning streaks persist across official Seasons. Eligible breaking victories in Warmup and the Main Event pay the full configured bounty in ordinary 1v1. In team Battles, each eligible victorious teammate earns half the configured bounty for each defeated opponent whose qualifying streak ends. The multiplier is explicitly configured at 0.5. Existing agreed terms govern settlement and corrections. Development and staging results stay outside official chronology.

## Treasury
Show earned, settled and unresolved rewards according to their respective authorities. In the Imperial Verdict, show authorized Event Gold once in Your Campaign, smaller and right-aligned beside earned points. Hover or focus reveals the itemised payment and total. Click or tap pins it and Escape dismisses it. Keep Council and Scouts in Command Post. Show only applicable reconciled components, including Warmup and Main Event rewards, streak breaking, punching up and Emperor bonuses. Distinguish facing the Emperor from defeating the Emperor. Never reconstruct rewards from wins, player ratings or current balances. No separate Treasury section in the Verdict.

## Balancing
The [editable balance](../../../functions/config/economy-balance.json) governs approved amounts. The [balance guide](../../design/economy-balance.md) explains versioning and validation. Ordinary Warmup participation pays by outcome. Ordinary 1v1 adds a relative victory bounty. Team Warmups add a fixed victory bounty. An FFA Warmup, with or without diplomacy, adds a larger fixed bounty for a player who wins alone, meaning exactly one official winner, when enough Retainers start; several winners each earn the same bounty as in a team Warmup (owner, 24 December 2026). A duel played as an FFA earns the ordinary victory amounts. A corrected result settles to the amounts for its current winners. There is no separate bonus for challenging a stronger opponent; Warmups agreed while it existed keep it. FFA elimination uses frozen individual skill tiers. Changes apply prospectively. Previously agreed terms govern historical settlement and corrections.

## Future spending
Native Warmup handicap purchases remain deferred. Approved handicap prices (owner, 22 December 2026): 110% = 150 Gold; 120% = 300 Gold, reviewed after two Main Events. The prices are approved; activation is not. No Main Event paid handicaps; require genuine evidence of correct player and applied handicap.

## Integrity
No duplicate rewards, farming or conflicting entitlements. Preserve historical accounting; signed reconciliation, withdrawal, restoration and deterministic recalculation. Unverified rewards remain Pending.

## Release prerequisites
Economic activation requires separate authorization for the exact policy and Season. **Opening a Season is that authorization (owner, 24 December 2026):** the Emperor's confirmation names the policy that the release has already approved, with its amounts, and is stored on the Season. It can approve no other policy and switches nothing else on. A reopened Season settles under its own approval, and nothing is paid twice. Official streaks require reviewed canonical occurrence coverage. Paid handicaps require recording evidence binding the applied handicap to the correct participant.

## Sources
S04, S05, S06 in [source index](../SOURCE-INDEX.md).
