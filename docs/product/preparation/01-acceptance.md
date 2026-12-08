# P01 — Normalized acceptance catalogue

Derived from completed 7 December preparation; see [calculation package](01-reputation-relationships.md) and [baseline index](README.md). These are synthetic acceptance oracles at qualified evidence boundary, not source-admission proof. Use existing #308 tests first; only add missing regressions. #309 pending tests cannot be counted as accepted. For privacy/authority scenarios use emulator and separately authorized genuine hosted flows, not a pure score fixture. All contributions assume independent qualified source, reliable order and remaining cap unless stated. State notation stage/upBank/downBank. Counts are historical independently qualified Event anchors, not points. No application changes authorized.

## Reputation

| ID | Input | Required output |
|---|---|---|
| REP-01 | Career 3 receives +1 | 4, stage I |
| REP-02 | Career 9/21/41/69 receives +1 (separate fixtures) | II/III/IV/V |
| REP-03 | Career 70 receives +3 | 73, stage V |
| REP-04 | Distinct deeds +2,+2 in one Battle | Credits 2,1 |
| REP-05 | Three separate Battles same Event request 3,3,3 | Credits 3,2,0 |
| REP-06 | G/C/CH each independently request 3 same Battle | Each credits 3 |
| REP-07 | G1 challenge +1 and same contest victory +2 | One credit 2 |
| REP-08 | Two qualifying voluntary superior-opponent contests vs same opponent same Event, both lost | One G1 unit |
| REP-09 | Ordinary assigned victory vs inferior opponent | No automatic Gallantry |
| REP-10 | Losing underdog voluntarily completes qualified challenge | Gallantry +1 |
| REP-11 | Qualifying protection unsuccessful | CH1 remains eligible |
| REP-12 | Authorized completed Mercenary service, paid | Helper CH2 +1; recipient 0 |
| REP-13 | Elimination testimony without independent underlying deed | No Reputation |
| REP-14 | Ordinary deed established, higher context missing | Ordinary grade retained |
| REP-15 | Three years inactivity and new Seasons | Career unchanged |
| REP-16 | Earlier credited deed withdrawn, cap-displaced valid deeds remain | Replay and restore displaced allocations |
| REP-17 | Duplicate POV or retry | No extra deed or units |
| REP-18 | Missing necessary evidence | Pending/unavailable, not verified zero |

## Relationship progression

| ID | Input | Required output |
|---|---|---|
| REL-01 | Rivalry 0/0/0 +0.5 | 0/0.5/0 |
| REL-02 | REL-01 then +0.5 within allowance | I/0/0 |
| REL-03 | Bond 0/0/0 +3 | II/0/0 |
| REL-04 | Rivalry II/3/0 +2, credits 3:2 | II/5/0 |
| REL-05 | REL-04 reverse anchor, credits 3:3 | III/1/0 at new anchor |
| REL-06 | Hostility II/4/0 +1, credits 2:2 | III/0/0 |
| REL-07 | Rivalry III/9/0 +3, credits 6:6 | IV/2/0 |
| REL-08 | REL-07 later Event +3 | IV/2/0 |
| REL-09 | Hostility III/1/0 weaken 2 | III/0/1 |
| REL-10 | REL-09 weaken 1 | II/0/0 |
| REL-11 | Rivalry III/0/3 weaken 1, no acknowledgment | III/0/4 |
| REL-12 | REL-11 qualified acknowledgment | II/0/0, peak III |
| REL-13 | Bond stage zero weakens 3 | No debt |
| REL-14 | Bond IV/0/0 +3 | IV/0/0, no ordinary V |
| REL-15 | Four Event choice deeds +1 across four Events, no independent actor evidence | II/1/0, credits 0 |

## Directionality and allocation

| ID | Input | Required output |
|---|---|---|
| DIR-01 | A voluntarily challenges B, both complete | Independent initiative and acceptance effects |
| DIR-02 | A substantively protects B | A→B Bond only absent independent reverse deed |
| DIR-03 | A and B assigned teammates only | No Bond |
| DIR-04 | Several qualifying A→B competitive deeds in Event | One A→B Rivalry reciprocity credit max |
| DIR-05 | Independent actor deed qualifies after movement cap exhausted | Reciprocity credit still established |
| DIR-06 | Qualified H2 victim testimony | Author→counterpart +0.5, no actor credit |
| DIR-07 | Four distinct A→B Rivalry deeds +1 in Event | Credits 1,1,1,0 |
| DIR-08 | A→B and B→A Bond +3 each same Event | Both credit 3 |
| DIR-09 | A→B Hostility strengthen 3 and weaken 3 same Event (distinct eligible deeds) | Separate budgets; replay order |
| DIR-10 | Routine raids vs B over 20 Events, no distinguishing context | Hostility may stay unestablished |
| DIR-11 | A helps B despite existing Rivalry | Bond may advance; no automatic Rivalry weakening |
| DIR-12 | A receives help from B | No automatic A→B Bond/cooling |

## Exceptional history

| ID | Input | Required output |
|---|---|---|
| EX-01 | Strict proof exists, victim has not responded | No exceptional transition or consumption |
| EX-02 | Victim judges fair game | No EX1 transition |
| EX-03 | Strict EX1, victim direction at 0 | III |
| EX-04 | Distinct strict EX1 at III | IV |
| EX-05 | Distinct strict EX1 at IV | V unilaterally |
| EX-06 | Three distinct strict incidents same Event starting 0 | III→IV→V; total consumption 3 |
| EX-07 | Same incident EX1 and High Treason | One transition |
| EX-08 | Ordinary H +2, strict incident reserves 2 same Event | Ordinary credit 1 |
| EX-09 | Strict incident withdrawn | Rebuild capacity, ordinary movements and exceptional standing |
| EX-10 | Hostility V, no banks, later eligible weakening totals 4 | IV, peak V |

## Dormancy

| ID | Input | Required output |
|---|---|---|
| DOR-01 | Two qualified opposed non-contact Events | Dormant; stage retained |
| DOR-02 | Two Events with missing coverage | No invented dormancy |
| DOR-03 | Dormant Rivalry, qualified renewed competition | Reactivated |
| DOR-04 | Dormant Hostility, ordinary competition only | Remains dormant |
| DOR-05 | Bond participants no cooperation several Seasons | No ordinary dormancy or regression |

## Correction, chronology and privacy

| ID | Input | Required output |
|---|---|---|
| SAFE-01 | Repeated same authoritative inputs | Identical effective history and allocations |
| SAFE-02 | Different input/upload order, historical order known | Identical result |
| SAFE-03 | Consequential historical order unresolved | Dependent transitions Pending |
| SAFE-04 | Unrelated source unresolved | Independent verified history survives |
| SAFE-05 | Original reciprocal Event invalidated | Recompute gates, stages and peaks |
| SAFE-06 | Stage III attained then ordinary regression | Peak retained, current eligibility uses current standing |
| SAFE-07 | Current eligibility becomes Pending | No new dependent activation |
| SAFE-08 | Correction disproves original challenge eligibility | Existing dependent settlement correction contract |
| SAFE-09 | Before authorized revelation | No hidden stages, progress, credits or eligibility leak |
| SAFE-10 | After revelation unrelated Retainer requests full pair history | Denied |
| SAFE-11 | Retainer requests permitted revealed Reputation summary | Authorized summary only |
| SAFE-12 | Secret Internecine Strife/raw testimony via ordinary profile API | Restricted under exceptional privacy contract |

## Reuse and scope

72 named scenarios (original chat summary said 65; counted catalogue is 72). Machine-readable numeric examples in [fixtures](01-fixtures.json) supplement these cases and are not tied to repository test-runner API. #308 reports cap/reallocation, delayed reciprocity, terminal reserve, same-episode overlap and Event authority tests; map by scenario before adding tests. #309 adds nine recording competition cases, including no reverse, shared caps, overlap, duplicate perspectives, correction and unknown order. No claim that every catalogue item has executed. Source methods, strict EX1, dormancy, qualified judgments, legendary challenge authority, War Room/Chronicle and actual revelation remain source/integration gated.
