# Event roundoff accomplishments V1

> **Current terminology (9 December 2026):** The owner-approved [Recognition Edition 1.4 (Edition 1.3 terminology retained)](../product/design/14-achievements-awards-honours.md#21-binding-recognition-vocabulary--9-december-2026) calls these Battle/Event performances **Commendations**. Existing accomplishment keys, code paths, rank/tier labels, 64 definitions, selection and evidence requirements are unchanged. Former achievement families are four-ranked Distinctions; no Commendation grants a Distinction merely by being selected. The legacy title and technical names below are retained for continuity.

Approved product direction: 8 October 2026. Policy thresholds are deliberate V1 estimates; calibrate from the real league corpus later without rewriting measurement semantics. The source of truth is `functions/src/engines/eventRoundoffCatalogue.ts`.

The roundoff targets **4–5 eligible accomplishments**, in ascending rank order. Higher-ranked eligible accomplishments take precedence over player/category diversity. Only the strongest qualifying tier in each family appears. Related alternatives share a family: Castle/Imperial ages, workforce totals/checkpoints, military queues/checkpoint investment, and Castle/forward placements. One historical accomplishment of each kind can appear; a historical record and its underlying metric cannot double-count the same family. Numerical ties share one card and credit every holder. Sparse evidence yields fewer cards; never fabricate filler.

## Ranked catalogue

All count thresholds are per-player Event totals unless marked best-performance, median or weighted. Ranks are unique and continuous, 1–64.

| Rank | Accomplishment | Tier | Qualification | Emblem |
| ---: | --- | --- | --- | --- |
| 1 | The Emperor defeated | Special | Sole confirmed winner against the pinned Emperor in a designated 1v1 warm-up; no team/FFA recognition | `crown` |
| 2 | A league record broken | Extraordinary | Strict improvement over an existing compatible, published all-time Game record | `laurel` |
| 3 | In the great engagements | Extraordinary | Event total ≥2 detected Great Battle participations | `swords` |
| 4 | Gold dominion | Extraordinary | Duration-weighted gold index ≥1.6; at least one Game influence ≥40% | `pickaxe` |
| 5 | Raiding campaign | Extraordinary | Event total ≥35 detected raids | `axes` |
| 6 | Battle-hardened | Extraordinary | Event total ≥50 detected Battles | `helmet` |
| 7 | At the defence of allies | Extraordinary | Event total ≥10 defensive assists | `shield` |
| 8 | A united offensive | Extraordinary | Event total ≥10 cooperative attacks | `swords` |
| 9 | The alliance supplied | Extraordinary | Event total ≥6,000 resources sent | `coins` |
| 10 | Castle ascent | Extraordinary | Best standard-start inferred completion ≤13:00 | `castle` |
| 11 | Imperial ascent | Extraordinary | Best standard-start inferred completion ≤24:00 | `tower` |
| 12 | An army taking shape | Extraordinary | Best eligible Game ≥8,000 resources at 20:00 | `banner` |
| 13 | An early workforce | Extraordinary | Best eligible Game ≥65 queue estimate at 20:00 | `villager` |
| 14 | The granaries | Extraordinary | Event total ≥200 farm placements | `wheat` |
| 15 | Villager muster | Extraordinary | Event total ≥320 villagers queued | `villager` |
| 16 | Expanding realm | Extraordinary | Event total ≥12 starting / placed TCs | `settlement` |
| 17 | The military muster | Extraordinary | Event total ≥700 military units queued | `helmet` |
| 18 | Castle foundations | Extraordinary | Event total ≥10 Castle placements | `castle` |
| 19 | Beyond the frontier | Extraordinary | Event total ≥16 forward placements | `banner` |
| 20 | A widening domain | Extraordinary | Event total ≥12 expansion zones | `compass` |
| 21 | Under pressure | Extraordinary | Pooled median inferred response ≤4s; ≥3 measured responses | `hourglass` |
| 22 | Relentless command | Extraordinary | Duration-weighted Event raw APM ≥120; ≥20 observed Event minutes | `hand` |
| 23 | A Season record broken | Exceptional | Strict improvement over an existing compatible, published Season Game record | `laurel` |
| 24 | In the great engagement | Exceptional | Event total ≥1 detected Great Battle participations | `swords` |
| 25 | An unbeaten campaign | Exceptional | Confirmed winner of both designated warm-up and main Match | `laurel` |
| 26 | Gold dominion | Exceptional | Duration-weighted gold index ≥1.4; at least one Game influence ≥30% | `pickaxe` |
| 27 | Raiding campaign | Exceptional | Event total ≥20 detected raids | `axes` |
| 28 | Battle-hardened | Exceptional | Event total ≥30 detected Battles | `helmet` |
| 29 | At the defence of allies | Exceptional | Event total ≥6 defensive assists | `shield` |
| 30 | A united offensive | Exceptional | Event total ≥6 cooperative attacks | `swords` |
| 31 | The alliance supplied | Exceptional | Event total ≥3,000 resources sent | `coins` |
| 32 | Castle ascent | Exceptional | Best standard-start inferred completion ≤15:00 | `castle` |
| 33 | Imperial ascent | Exceptional | Best standard-start inferred completion ≤28:00 | `tower` |
| 34 | An army taking shape | Exceptional | Best eligible Game ≥5,000 resources at 20:00 | `banner` |
| 35 | An early workforce | Exceptional | Best eligible Game ≥55 queue estimate at 20:00 | `villager` |
| 36 | The granaries | Exceptional | Event total ≥140 farm placements | `wheat` |
| 37 | Villager muster | Exceptional | Event total ≥240 villagers queued | `villager` |
| 38 | Expanding realm | Exceptional | Event total ≥9 starting / placed TCs | `settlement` |
| 39 | The military muster | Exceptional | Event total ≥400 military units queued | `helmet` |
| 40 | Castle foundations | Exceptional | Event total ≥6 Castle placements | `castle` |
| 41 | Beyond the frontier | Exceptional | Event total ≥10 forward placements | `banner` |
| 42 | A widening domain | Exceptional | Event total ≥8 expansion zones | `compass` |
| 43 | Under pressure | Exceptional | Pooled median inferred response ≤8s; ≥3 measured responses | `hourglass` |
| 44 | Relentless command | Exceptional | Duration-weighted Event raw APM ≥90; ≥20 observed Event minutes | `hand` |
| 45 | A personal breakthrough | Notable | ≥10% improvement over a compatible personal best, with ≥3 prior published comparable Games | `laurel` |
| 46 | Gold dominion | Notable | Duration-weighted gold index ≥1.2; at least one Game influence ≥20% | `pickaxe` |
| 47 | Raiding campaign | Notable | Event total ≥10 detected raids | `axes` |
| 48 | Battle-hardened | Notable | Event total ≥16 detected Battles | `helmet` |
| 49 | At the defence of allies | Notable | Event total ≥3 defensive assists | `shield` |
| 50 | A united offensive | Notable | Event total ≥3 cooperative attacks | `swords` |
| 51 | The alliance supplied | Notable | Event total ≥1,000 resources sent | `coins` |
| 52 | Castle ascent | Notable | Best standard-start inferred completion ≤17:00 | `castle` |
| 53 | Imperial ascent | Notable | Best standard-start inferred completion ≤32:00 | `tower` |
| 54 | An army taking shape | Notable | Best eligible Game ≥3,000 resources at 20:00 | `banner` |
| 55 | An early workforce | Notable | Best eligible Game ≥45 queue estimate at 20:00 | `villager` |
| 56 | The granaries | Notable | Event total ≥80 farm placements | `wheat` |
| 57 | Villager muster | Notable | Event total ≥160 villagers queued | `villager` |
| 58 | Expanding realm | Notable | Event total ≥6 starting / placed TCs | `settlement` |
| 59 | The military muster | Notable | Event total ≥200 military units queued | `helmet` |
| 60 | Castle foundations | Notable | Event total ≥3 Castle placements | `castle` |
| 61 | Beyond the frontier | Notable | Event total ≥5 forward placements | `banner` |
| 62 | A widening domain | Notable | Event total ≥5 expansion zones | `compass` |
| 63 | Under pressure | Notable | Pooled median inferred response ≤12s; ≥3 measured responses | `hourglass` |
| 64 | Relentless command | Notable | Duration-weighted Event raw APM ≥60; ≥20 observed Event minutes | `hand` |

## All Event Games contribute

The producer supplies every approved Event Match and its `acceptedGameIds` manifest, including series Games. It resolves one current accepted statistics binding per Game. Count every accepted Game once, regardless of recording POV uploads; replace corrected revisions, never add old revisions. Other approved Event Matches contribute even without a scoring act. Cancelled Matches do not contribute. Disputed, ambiguous or missing accepted evidence cannot form a complete Event total.

- Sum raids, Battle/Great Battle participation, applicable team support/tribute, farms, villager/military queues, starting-plus-placed TCs, Castle/forward placements and expansion zones across all Event Games.
- APM is the observed-duration-weighted average across Games, with at least twenty observed minutes in total. Never sum APM or average Game averages without weights.
- For each Game, normalize gold influence by equal share (`100 / starting players`), then duration-weight those ratios. The chosen tier also requires the specified absolute influence in at least one Game. Show the peak percentage in the compact strip and both the index and per-Game percentages in evidence; it does not mean gold mined or verified ownership.
- Pool qualified individual response delays and take the median; at least three responses are required. Never average per-Game medians.
- Age and checkpoint cards inspect every Game, including warm-ups, and keep the best eligible performance. Static age thresholds require a known standard start. Checkpoints require coverage through 20:00.
- Historical records compare individual Game values with already published earlier Games of the exact compatible context and measurement model. Records need an existing baseline, current Season/lifetime inclusion flags, strict improvement and source references. Personal bests require three prior Games and at least ten percent improvement. No historical input means no historical record claim.

Complete accepted Game manifests are mandatory for totals and weighted Event metrics. Missing/incompatible values suppress the affected player's metric, not substitute zero. Team-only metrics exclude inapplicable 1v1s without inventing allied support. Distinct measurement models cannot establish a shared Event leader. Best-performance cards can use available individually qualified performance evidence; those cards can appear as their evidence becomes validated without waiting for Event finalisation.

## Emperor and result distinctions

Only a designated `WARMUP`, `ONE_V_ONE`, two-player Match against `emperorPlayerIdAtApproval` can qualify. The identity must be pinned before play. Require one sole confirmed winner who is not the Emperor, a positive result revision, and one unambiguous designated warm-up for that Emperor. No current-live Emperor lookup, team-game attribution, FFA defeat or tied victory qualifies. This is roundoff recognition; existing leaderboard bounty rules are unchanged. The producer's warm-up approval snapshot still needs integration.

The unbeaten campaign uses confirmed designated Match outcomes (one warm-up, one main). Winning a series Match does not claim every individual Game was won.

## Display and emblems

The attached design reference is a compact horizontal dark strip with small gold silhouettes, muted serif labels, prominent values and thin vertical separators. The implementation uses four or five equal columns on desktop, two below 850px and one below 540px. Each accomplishment includes a player line, restrained tier label and native expandable evidence section with source Battle links. Evidence remains available to keyboard users and no claim depends on hover.

`web/src/ui/AccomplishmentEmblem.tsx` contains seventeen original SVG silhouettes with a shared aged-gold gradient. Icons cover crowns, laurels, axes, shields, swords, coins, Castles, towers, helmets, wheat, villagers, settlements, banners, compasses, hourglasses, hands and pickaxes. They have no external asset dependency and are decorative (`aria-hidden`); the adjacent text carries meaning. Emblem shapes were rendered and visually inspected separately from the page.

Keep values precise: queues are not completed/surviving units, placements are not completed/surviving buildings, inferred episodes are not kills or confirmed rescues, and infrastructure gold influence is not mining or current territorial ownership. Wonders completed, king kills, actual relic holdings, conversions, destruction and comebacks remain ineligible until independently qualified outcome telemetry exists.

## Integration and validation

`selectEventShowcase` is a pure shared engine for the future Event roundoff producer. It does not fetch or publish cumulative data, qualify raw recordings, grant achievements, change points or write social progression. The labelled preview invokes it with explicit illustrative opt-in; source Battle statistics use identical snapshots. Production rejects illustrative models/preview hashes by default.

The live backend does not yet emit the roundoff contract. It must gather manifests, current bindings, pinned warm-up Emperor/start settings and validated historical evidence, then emit a positive roundoff revision. Available qualified cards appear during play without a RELEASED state or Event-finalisation requirement. If optional legacy publication metadata supplies a revision, stale mismatches remain excluded. Incomplete coverage must be disclosed by the producer; complete manifests are still required for Event-total claims. The [Season event contract](../project/CORE-IDENTITY.md#season-event-contract) governs availability.

Tests cover all 64 ranks, every inclusive numerical tier boundary, strict ranking, all-Game totals, multiple series Games, duplicate POVs/reused bindings, source qualification, missing values/models, Emperor restrictions, canonical wins, ties, weighted APM/gold, pooled response medians, best warm-up performance, historical comparisons, family collapse and honest sparse evidence. Desktop/mobile browser inspection remains a separate review task; the environment's preview browser was unavailable.
