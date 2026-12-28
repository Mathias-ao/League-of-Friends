# 07 — Statistics

*Design Library · Edition 1.0 · Current edition, 21 December 2026*

## Purpose
Understand Battles, compare approaches, discover exceptional performances and appreciate how the league plays. Answer meaningful gameplay questions rather than merely present available data.

## Hierarchy
Battle: what happened? Event: who and what shaped the Event? Player: how does this Retainer play and perform? Season: how does the Empire play? Lifetime: how has a player developed across Seasons?

Shared categories: Opening, Economy, Military, Map Presence, Execution. A Battle may contain several Games; a recording represents one Game. Duplicate POVs do not create additional history.

## Experience
Battle views offer detailed statistics with clear Game selection. Preserve later approved Commendations: up to four qualified Game cards, four-to-five Event selections, existing catalogue. Curate meaningful feats, not arbitrary quotas. Event Statistics aggregate Battles rather than repeat tables. Season Statistics offers the league-wide statistical hall and complete approved record book, per-Battle/cumulative views with context. Player Statistics describes the individual and supplies qualified evidence to progression. Lifetime UI becomes distinct once multiple Seasons exist.

## Truth and comparability
Distinguish observed data, deterministic reconstruction, bounded inference and league interpretation. Requested units are not necessarily trained; placement is not completion. Missing evidence is not zero. Respect comparability, sample size and opportunity. Show partial coverage rather than suppressing unrelated valid data.

### Which Games are compared (28 December 2026)
- **By the map played.** A Game counts only under the map its recording proves, whichever maps were announced. A Game without a proven map stands alone.
- **Settled Games by default.** A Game whose result is still under review joins a comparison only when a reader asks for provisional measurements, and the page says how many wait. While it is under review and proven to be on another map than announced, it joins none.
- The Battle itself always shows its own measurements. Rules for records, honours and points are unchanged.

### What counts as requested (owner, 24 December 2026)
Published statistics read a recording as the game does:

- **Units:** raids, skirmishes, Battles, assists, joint attacks, raid responses and scouting use the units that were really ordered, including orders that repeat the previous selection.
- **Ages:** each civilization has its own age times. Where a time is unknown, such as for Portuguese and their allies, the age and whatever is counted up to it stay Pending. The standard time never stands in.
- **Cancelled orders:** units, technologies and age-ups cancelled in the queue do not count in requests, resources or Town Center idle time. An order the game may have refused cannot be told apart and still counts, so the wording stays “requested”.

Recordings read before this change keep their numbers. The affected measures carry their method version, so old and new values never share a total, average, ranking, record or personal best.

### The lists behind the graphs

The worker sends two lists for each player of a Game. Both count what a player ordered, not what came of it, and a Game read before the worker sent them has none.

- **Villagers by minute** (`villagersByMinute`): the starting Villagers plus Villagers queued, minus those cancelled, at the end of each full minute from 0:00. It is the method of the 10:00 and 20:00 estimates, so those two entries are the same numbers. A queued Villager is a request; the list does not prove that it was trained or still lived.
- **Orders on the map** (`mapOrders`): every command with a position inside the map, once. A wall counts by its end nearer to the opponent, and flares do not count. The zones are home (up to 35 % of the way), between, and enemy (from 65 %), against the opponent whose starting Town Center the command came closest to in relation to the player's own. The places lie along the line between the two starting Town Centers and beside it, in tenths of that distance. Whatever lies further out than half the distance behind either Town Center, or one distance to the side, counts on that edge, so the places always add up to the zones. A command shows where a player pointed, not that units arrived. The list is missing where a starting Town Center was not read, as on Nomad.

### Free-for-all Military Statistics
Share FFA elimination testimony's qualified attribution and correction authority with Gold. Show confirmed eliminations, eliminations per sufficiently reviewed Battle, most eliminations in a Battle, times eliminated, survival rate over established survival and head-to-head elimination history. Show availability and denominators in Battle, Event, Player and Season views. Pending or disputed testimony supplies no positive claim or measured zero. Attribute testimony evidence to FFA elimination testimony rather than to recording combat measurements.

## Shared Living History evidence

Extend the existing Statistics producer only where an approved route needs a missing measurement. Reuse attributed pressure, contest/counterplay and directed assistance. Preserve actor, Game/Battle, observation versus inference, coverage, comparability, window and source revision through correction. The Seal of Prosperity and The Gilded Dominion share bounded queue, placement, settlement and commitment evidence as specified in [Recognition §15](14-achievements-awards-honours.md#15-other-high-distinctions). The Gilded Dominion uses determined Statistics, with no actual trade-income reconstruction. Imperial Compass has no obtainable V1 route.

**What the social systems need from Statistics.** Statistics supplies the measurement; the named specification owns its meaning and threshold. A missing measurement leaves that route Pending.

| Measurement | Used for | Home |
|---|---|---|
| Directed raids, pressure and counterplay per pair, with grade evidence | R2, H1, G2, C1–C2; opens Worthy Adversary and grievances | [10 §§6–7, 9.4](10-relationships.md#94-player-driven-drama), [09](09-reputation.md) |
| Share of an opponent's raid episodes aimed at one player when others were available | Q03 | [11 §8](11-chronicle.md) |
| Defensive assist with beneficiary; the four significant-assist tests | B1, CH1, Faithful Companion; Q02 and Bond's recorded route to IV | [11 §8](11-chronicle.md) |
| A lone stand in a team Game: raid share, no help or tribute from teammates, a free teammate, first eliminated on the team | Abandonment grievance | [15 §4.3](15-council-chronicle-living-history-integration.md#43-grievances-as-first-person-hostility-evidence--the-major-revision) |
| King ordered into an ally’s building | Royal Sanctuary, House an Allied King | [14b](14b-attainment-requirements.md) |
| Effective alliance, its rupture, hostile aftermath and king loss | Grievance, betrayal (B4), Q04 and Q07, Turn on Ally | [10 §15](10-relationships.md), [14b](14b-attainment-requirements.md) |
| Game length, Castle Age gap and raids each way (a close Game) | Revenge offer, Rivalry's recorded route to IV | [11 §8](11-chronicle.md) |
| Consecutive 1v1 results per pair | Q01, Worthy Adversary, streak challenges | [11 §8](11-chronicle.md) |
| Applied handicap per participant | Handicap Gallantry, Against the Odds | [09 §11.2](09-reputation.md), [12 §7.3](12-war-room.md) |

## Opening mastery evidence (Edition 1.4)

The [Opening Mastery companion](14a-opening-mastery.md) is the authoritative predicate and initial calibration home. Retain the eight principal labels (Drush, Scout Rush, Archer Rush, Tower Rush, Fast Castle, Boom, Naval Rush, Fish Boom) and one primary opening per participant/Game for the ordinary overview. A versioned improvement may expose compatible source-qualified variations and ordered transitions, e.g. Pre-Mill Drush → Fast Castle → Knights or Fast Castle → Boom. Preserve historical classifier provenance. The existing suppression of Boom by Fast Castle and of Fast Castle by early aggression must not discard qualifying independent continuation evidence. Distinctions independently evaluate their complete same-Game predicates, not the displayed label or execution-score cutoff. No overall mastery score or new rating.

Reuse qualified projected age timings (not research request timestamps), cancellation-aware feasible queue work, distinct placement sites, technology requests and civ applicability, bounded production discipline, map opportunity and directed military evidence. Extend shared producers only for bounded missing windows/links. AOF_BUILD_ORDER_V2, AOF_OPENING_STATISTICS_V6 and the existing shared economic/engagement evidence are starting points, not proof of every new predicate. Deer pushing, naval landing, connected water-body/producer attribution, forward Dock fish targeting and multi-TC workload need genuine source qualification. Unknown or unsupported evidence stays Pending; never infer kills, training, building operation, economic income or transport success from generic commands. No disproportionate replay reconstruction.

Opening and School predicates use the same qualified Statistics facts, but School discovery is secret until earned. Statistics may still show ordinary facts and supported opening variations; no School eligibility, near-miss indicator, hidden progress, counters, names or hints leak via Statistics or its data/cache projection. Existing records, Commendations, source admission, comparability and other Living History policies unchanged.

## Boundaries
Statistics do not independently define Reputation, Relationships, Personality or permanent honours. Avoid arbitrary MVP or overall performance scores without approved methodology.

## Sources
S07, S08, S09 in [source index](../SOURCE-INDEX.md).
