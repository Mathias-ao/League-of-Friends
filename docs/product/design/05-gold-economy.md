# 05 — Gold Economy

*Design Library · Edition 0.1 · Working draft; proposed values are not operational authority*

## Purpose
Gold represents payment for service to the Empire, rewards for competitive achievement and purchasing power for future opportunities. It is secondary recreational currency, not Season Points or Power Rating.

## Earning Gold
Warmup participation/victory, relative-skill bounties, streak-breaking, Imperial Bounties, Main Event Imperial Service and victory, FFA elimination and eligible Bye compensation.

## Core rules
Main Event should stand out economically. Imperial Bounties are strictly victory-only; merely fighting or eliminating the Emperor does not qualify. Imperial Service rewards genuine participation, not registration alone. FFA credit is personal; a Retainer may receive several independently attributed eliminations, with at most one entitlement per fallen Retainer in the proposed initial model. Competitive, streak and Imperial Bounties can stack if independently eligible. Streaks follow canonical Battle chronology, not upload order.

## Winning-streak eligibility

Ordinary 1v1 and team Battles in Warmup and the Main Event count. Paid handicap and Mercenary Battles can establish, extend and break a streak. FFA and FFA Diplomacy leave existing streaks unchanged.

Track each Retainer separately using current canonical Battle outcomes and source-verified chronology. Each Battle contributes one result per Retainer, including a multi-Game Battle. An unresolved result or order cannot prove a consecutive run. Use the configured thresholds once an independently eligible bounty breaks a verified winning streak.

Winning streaks persist across official Seasons. Eligible breaking victories in Warmup and the Main Event pay the full configured bounty in ordinary 1v1. In team Battles, each eligible victorious teammate earns half the configured bounty for each defeated opponent whose qualifying streak ends. The multiplier is explicitly configured at 0.5. Existing agreed terms govern settlement and corrections. Development and staging results stay outside official chronology.

## Treasury
Show earned, settled and unresolved rewards, with an Event-specific breakdown in The Imperial Verdict.

## Balancing proposal (historical snapshot for preservation)
One easily editable validated repository configuration governs numerical values. Preserve agreed terms and historical settlement when values change. Use the actual accepted configuration for implementation; these numbers are the supplied starting proposal, not a second configuration authority.

| Reward | Gold |
|---|---:|
| Warmup completion | 10 |
| Warmup victory punching up / equal or neutral / down | +30 / +20 / +10 |
| Warmup Imperial Bounty | +5 |
| Bye | 10 |
| Break streak of 3–4 / 5–6 / 7+ wins | 10 / 20 / 30 (highest only) |
| Main Imperial Service | 20 once per Event (proposed) |
| Main victory | 40 |
| Main Imperial Bounty | +10 |
| FFA elimination stronger / equal or neutral / weaker | 20 / 15 / 10 |

Work order identifies Main victory and Imperial reward values as owner-specified, other values as proposals. Verify exact approval before activation. At the #295 checkpoint, see the [balance guide](../../design/economy-balance.md) and [proposed configuration](../../../functions/config/economy-balance.json); neither source acceptance nor these links authorize activation.

## Future spending
Expensive native Warmup handicaps, wagers, War Room challenges, opportunities for accolades and trophies. Placeholder handicap prices: 110% = 150; 120% = 300. Neither approved active option. No Main Event paid handicaps; require genuine evidence of correct player and applied handicap.

## Integrity
No duplicate rewards, farming or conflicting entitlements. Preserve historical accounting; signed reconciliation, withdrawal, restoration and deterministic recalculation. Unverified rewards remain Pending.

## Unresolved
Cross-Season Gold persistence; Special/Mercenary Warmup treatment; exact Main Event settlement unit; FFA Imperial Bounty qualification; disputed attribution; handicap evidence. PR #295 explicitly gates FFA elimination payout, survivorship automation, FFA Imperial qualification and paid handicaps; streak and Bye settlement require qualified authoritative inputs.

## Sources
S04, S05, S06 in [source index](../SOURCE-INDEX.md).
