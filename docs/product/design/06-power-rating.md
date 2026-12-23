# 06 — Power Rating

*Design Library · Edition 0.1 · Working draft*

## Purpose
Competitive strength, distinct from seasonal glory, Gold and earned identity. Supports fair matchmaking and relative competitive incentives.

## Rating philosophy
Official competitive life begins with a blank slate. Strength develops organically through eligible official Battles. Development and staging results must not confer competitive advantage at official launch; launch data preparation is a separate operation.

## Existing methodology as stated in work order
LEAGUE_POWER_ELO: every player starts from the same rating, which is provisional for the first rated Battles and moves faster while it is. A rating scale turns a rating gap into an expected result, and a team value adds strength each time a team's size doubles, so it matters only for uneven teams. The scale and the team value already existed in the code and were not stated here before. The numbers are in [power-rating.json](../../../functions/config/power-rating.json) ([guide](../../design/power-rating.md)). Reuse accepted rating calculations and canonical result authority.

## Relative skill proposal
Initial configurable boundary 100 points: punching up at least +100; equal difference below 100; punching down at least −100; neutral when either rating is unavailable or provisional. These are relative opponent classifications, not permanent ranks or Personality titles.

Freeze applicable bounty terms through authoritative agreed pairing or roster snapshots. Later rating changes must not silently alter agreed terms. Gold Economy owns reward amounts.

## Boundaries
Do not replace Season standings or use unqualified results as established strength. Do not silently replace an explicitly approved Season-rank-based mechanic with rating-based matchmaking.

## Official career and War Room eligibility

Power Rating persists across official Seasons. Development and staging history are excluded from official career progression. Qualified War Room warfare uses the existing rating and canonical Battle outcome. Trophy Races are excluded from rating, streaks and The Unbroken. Uneven teams and applied handicaps require a validated applicable rating method and participant-bound native evidence before affected competitive effects can qualify. Keep ordinary Event and War Room scoring eligibility mutually exclusive.

## Sources
S04, S05, S06 in [source index](../SOURCE-INDEX.md). Technical eligibility and implementation remain in existing contracts.
