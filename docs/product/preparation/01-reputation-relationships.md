# P01 — Reputation and Relationships: implementation inputs

Prepared 7 December 2026; reconciled against #308 accepted main and #309 pending. This is a derived engineering aid, not new product policy. Authority: [09](../design/09-reputation.md), [10](../design/10-relationships.md), [12](../design/12-war-room.md) for exceptional challenges, [SHARED_1](../../../contracts/social-v1/README.md), preserved SOC rules. See [index](README.md) for exact heads and current status. Approved values below are regression oracles for the accepted [calibration](../../../functions/src/integration/socialEventCalibration.ts), not an alternative runtime configuration. Candidate methods require genuine source admission. No code, publication, deployment or runtime approval.

## 1. Numerical inputs and exact calculations

### Reputation (09 §§6–13)

Each track (Gallantry, Cruelty, Chivalry) independently accumulates permanent nonnegative career units; no natural regression, Season reset, combined score or automatic reward. Grades 1/2/3 are total significance, not additive. Stage V does not stop accumulation.

| Stage | Name | Cumulative threshold | Increment |
|---|---|---:|---:|
| 0 | Unestablished | 0 | — |
| I | Emerging | 4 | 4 |
| II | Recognised | 10 | 6 |
| III | Distinguished | 22 | 12 |
| IV | Renowned | 42 | 20 |
| V | Legendary | 70 | 28 |

Per deed max 3, per canonical Battle/player/track max 3, per Event/player/track max 5, one qualifying voluntary G1 contest per opponent/Event. Standalone War Room challenge counts as equivalent Event occasion; series does not create multiple allowance occasions. No carry of capped units. In reliable historical order, after overlap and repeated-contest deduplication:

- credited = min(grade, max(0, 3 - Battle spent), max(0, 5 - Event spent)).
- P = sum(credited career units). stage = count of thresholds [4,10,22,42,70] <= P.
- Correct by replaying allocation, not subtracting from current totals; restore displaced deeds where valid.

Worked case: B1 voluntary superior-opponent challenge lost (+1), independent significant counterplay (+2), B2 qualified underdog victory (+2), B3 exceptional resistance (+3), same Event. Requested 8, credited [1,2,2,0], total 5. Prior career 8 becomes 13, II. Withdraw B1 counterplay: credits [1,0,2,2], total still 5; milestone chronology and credited history can change. If a valid deed crosses a threshold in a separate later Event, preserve the actual historical crossing.

### Relationships (10 §§9–15)

| Stage | Rivalry | Hostility | Bond |
|---|---|---|---|
| 0 | Unestablished | Unestablished | Unestablished |
| I | Friction | Grudge | Goodwill |
| II | Competing | Bad Blood | Fellowship |
| III | Rivalry | Enmity | Fealty |
| IV | Nemesis | Blood Feud | Shield Brother |
| V | Archrival | Internecine Strife (secret) | Blood Sworn |

| Parameter | Rivalry | Hostility | Bond |
|---|---|---|---|
| Incremental up 0→I→II→III→IV | 1,2,4,10 | 1,2,5,12 | 1,2,4,10 |
| Total to III / IV (no weakening) | 7 / 17 | 8 / 20 | 7 / 17 |
| Incremental down I→0, II→I, III→II, IV→III, V→IV | 2,3,4*,5,— | 1,2,2,3,4 | 2,3,4,5,— |
| Historical Event credits in EACH direction at III / IV | 3 / 6 | 2 / 5 | 3 / 6 |
| Event strengthen / weaken cap | 3 / 1 | 3 / 3 | 3 / 3 |

* Rivalry III→II protected by qualified explicit pair skill-hierarchy acknowledgment. Stage V exclusively exceptional; no fabricated ordinary IV→V threshold or ordinary Rivalry/Bond V→IV route. Grades 0.5/1/2/3 family-specific. At most one Event-derived strengthening contribution per Battle/pair/track/direction. One independent reciprocity credit per Event/pair/track/direction. Renewal anchor one prior completed deliberate challenge in earlier Event; streak anchor three consecutive eligible wins (reuse authority); dormancy anchor two qualified opposed non-contact Events. No daily caps or calendar decay.

State per direction/track: stage, peak, upBank U, downBank D, independent historical Event anchors, transitions, dormancy, verification. For credited strengthening c, offset x=min(c,D); D'=D-x, U'=U+c-x, subject to terminal rule. For weakening c, x=min(c,U); U'=U-x, D'=D+c-x. Cross each reachable boundary in order, subtracting its incremental requirement; preserve surplus and peaks, allow multiple crossings. Upward III/IV gate = both directional Event counts >= corresponding threshold. Downward III→II Rivalry requires acknowledgment. Stage 0 cannot accumulate weakening debt. At IV (and Hostility V) new strengthening offsets unfinished weakening but cannot create new reserve; legitimate prior/crossing surplus is retained. E.g. Rivalry III U9 +3 with IV gate met → IV U2; another +3 → IV U2; two later Events each weakening 1 → IV U0. IV D1 +3 → IV D0, unused 2 produces no reserve.

Example: Hostility III U1 D0, weaken 2 → III U0 D1; weaken 1 → II U0 D0, peak III. Rivalry III D3 + weakening 1 without acknowledgment → III D4; acknowledgment alone opens gate → II D0, peak III. Acknowledgment not itself movement.

## 2. Qualification decision tables

Read full predicates in 09/10; these are implementation decision shortcuts, not substitute evidence contracts. Base qualification first; highest eligible grade only; higher context unknown may preserve independently qualified lower grade. Pending is not verified zero. No universal raw command counts, unit counts, APM, wins or rating multipliers.

| Family | Ordinary | Significant | Exceptional |
|---|---|---|---|
| G1 | 1: genuine completed voluntary superior-opponent challenge or verified voluntary material handicap disadvantage | 2: qualified victory in challenging encounter or independently qualified underdog victory (including assigned) | not allowed |
| G2 | 1: substantive directed competition vs established superior opposition or active resistance to prior threat | 2: multiple threats, active resistance vs superior opposition, or sustained/renewed counterplay | 3: strongly corroborated substantive counterplay with multiple distinct demanding circumstances |
| C1 | 1: substantive economic-directed pressure | 2: sustained/renewed pressure or material invasive commitment linked to substantive pressure | evaluate under C2 |
| C2 | — | 2: qualifying punishing pressure against independently established prior vulnerability | 3: unusual pre-existing vulnerability plus strongly corroborated punishing pressure |
| CH1 | 1: substantive beneficiary-specific protection during prior need | 2: sustained pressure, multiple threats or substantial protective commitment in continuing need | 3: strong substantial assistance plus multiple independent demanding circumstances |
| CH2 | 1: authorized completed voluntary Mercenary service, formal Warmup prerequisite and mutual consent | unavailable | unavailable |

G2 example: substantive conduct, superior opposition and active resistance true, multiple threats/sustained counterplay/strong corroboration false → 2 not 3, assuming admitted source. Source-grade selection is independent of family labels. Reckoning alone awards no Reputation; linked accepted attribution can raise qualifying G/C deed at most one grade, only with meaningful additional corroboration and all higher-grade prerequisites; G1 ceiling 2, C1 ceiling 2 absent C2 exceptional qualification, CH1 unchanged. Missing/disputed/unlinked attribution adds nothing.

| Family | Direction / units | Qualification |
|---|---|---|
| R1 | initiator or acceptor → counterpart, +0.5; context-qualified initiative +1 | completed deliberate challenge/acceptance; stronger opponent, earlier Event renewal, or streak elevates initiative only; nonstacking |
| R2 | actor → opponent +0.5/1/2/3 | substantive individually attributable competition or resistance; ordinary 1; limited 0.5; particularly substantial 2; rare strongly corroborated 3 |
| R3 | eliminator → victim +0.5 | published accepted FFA attribution |
| R4 | actor → counterpart weaken 0.5/1 | independent competitive de-escalation, not mere cooperation or acknowledgment |
| H1 | actor → target +1/2/3 | substantive antagonism AND strongly supported distinguishing circumstance; never ordinary warfare or prior Hostility alone |
| H2 | author → counterpart +0.5 | rare qualified source-linked experienced antagonism; no inferred actor conduct |
| H3 | helper → beneficiary weaken 0.5/1/2 | qualified reconciliation, meaningful assistance, established own directed Hostility |
| B1 | helper → beneficiary +0.5/1/2/3 | recipient-specific assistance during prior threat/need; substantive actor conduct; success not required |
| B2 | helper → beneficiary +0.5/1/2/3 | reviewed material assistance, unavailable if delivery/benefit unsupported |
| B3 | Mercenary → beneficiary +1 | completed authorized mutual service after formal Warmup; payment/outcome no multiplier |
| B4 | actor → counterpart weaken 1/2/3 | independently serious antagonism against established own directed Bond |
| EX1 | victim → responsible former ally | guaranteed exceptional stage; strict proof and actual victim's binding betrayed judgment |

### Event decisions (all genuine eligible completed unless specified)

| Situation | Gallantry | Initiator Rivalry | Acceptor Rivalry |
|---|---|---:|---:|
| Equal voluntary contest | 0 | 0.5 | 0.5 |
| Weaker A challenges stronger B, loses | A +1 | 1 | 0.5 |
| Weaker A challenges stronger B, wins | A +2 | 1 | 0.5 |
| Stronger A challenges weaker B, B loses | B +1 | 0.5 | 0.5 |
| Earlier Event completed challenge renewed | none automatically | 1 | 0.5 |
| Qualified three-win streak counterpart | none automatically | 1 | 0.5 |
| Superior and renewal both apply | independently qualify G1 | 1 total | 0.5 |
| Rigid assigned match | no voluntary credit; underdog victory may qualify separately | 0 | 0 |
| Refused/cancelled/unplayed | 0 | 0 | 0 |

R1 and CH2/B3 are separate from Gold; source-current verified consent and completion mandatory. Recipient receives no automatic reverse effect. R3 no automatic Hostility, Treachery, Reputation or reverse effect.

### Hostility and cross-track decisions

| Situation | Expected H1 |
|---|---|
| Routine cavalry raid / forward pressure at nearest flank | 0 |
| Ordinary raid against existing Hostility III | 0 |
| Lower-rated victim or eventual defeat alone | 0 automatically |
| Substantive invasive pressure with qualified distinctive persistence | ordinarily 1 |
| Renewed invasive campaign with independent continuing vulnerability | 1 or 2 per significance |
| Strongly corroborated unusual conduct with independent distinguishing circumstances | up to 3 |
| Ordinary FFA elimination | 0 |

H2 can independently add 0.5 victim→actor with qualifying source-linked judgment, not reciprocity. Existing history cannot bootstrap ordinary antagonism. Alternative opponents require meaningful actual opportunity, not roster size. For one significant A→B protective intervention during sustained incoming pressure: Chivalry A +2, Bond A→B +2, Hostility A→B weakening 2 only if reconciliation independently qualifies, Rivalry A→B weakening 0.5 only if de-escalation independently qualifies. No automatic reverse or cross-track effects. These effects may coexist.

## 3. Reciprocity and historical allocation

| Evidence | Movement | Independent credit |
|---|---|---|
| Voluntary Round Table choice/acceptance | yes | no |
| Substantive directed competition/active resistance | yes | yes |
| Accepted FFA attribution alone | yes | no |
| Distinctive own antagonism | yes | yes |
| Victim's testimony alone | yes | no |
| Beneficiary-specific protective/material assistance | yes | yes if source-qualified |
| Mercenary service alone | yes | no |
| Receiving help | no | no |
| Strict Treachery | exceptional | no |
| Capped independent ordinary deed | no additional movement | yes |
| Qualified Chronicle interpretation with own qualifying conduct in same linked Battle | possible | possible |

Anchor earliest reliably ordered qualifying independent actor deed per Event/direction/track. Preserve credits on regression/dormancy, re-anchor/remove on correction. No equality requirement for current stages. Example from 10: four Events A→B 2,2,2,1 and B→A 1,2,2,2; both directions reach III with sufficient independent anchors; stages I,I then II,II then II,II then III,III. Delayed reciprocity: A→B at II U4 with 4 credits, B→A at II U0 with 2. B gains third independent Event credit and +1: A becomes III U0 at that moment; B remains II U1. No retroactive unlock.

## 4. Deduplication and deterministic allocation

Reuse canonical SHARED_1 incident/claim/contribution IDs, Game = authoritative Battle+Game; Battle = Match; all Games share Battle allowance. Stable lineage separate from revisions. Reputation effect scope incident/player/track; directed effect scope incident/from/to/track/effect. Event movement allowance Battle/pair/direction/track. Relationship budget Event/pair/track/direction/effect; Reputation Battle and Event/player/track. Reciprocity separate.

| Combination | Treatment |
|---|---|
| Challenge issuance/consent/completion/victory | one contest |
| G1 +1 and victory +2 | max 2 |
| G1/G2 same accomplishment | stronger once |
| G1 + distinct independent G2 | both under caps |
| C1/C2 same campaign | stronger once |
| Correlated raid detectors / placement support | one underlying deed |
| Defence + reinforcement same intervention | one Chivalry |
| One intervention several beneficiaries | no automatic multiple Chivalry |
| Distinct recipient-specific assistance | separately qualify Bond |
| R1/R2 same episode | stronger once |
| R1 + distinct R2 | independently eligible under caps |
| R3 + same recorded elimination | stronger once |
| H1/H2 same direction/incident | strongest, no additive bonus |
| H1 actor→victim and H2 victim→actor | independent directions |
| Service consent/completion/payment/result | one B3 and independently CH2 |
| Retry, alternate POV, replacement revision | no additional deed |
| Multi-Game Battle | shared Battle allowance |
| Several Battles in Event | shared Event allowance |
| High Treason and EX1 same incident | one exceptional transition |

Pipeline: canonical authority → qualified incident identity → merge overlapping facets → independent track grades → repeated voluntary G1 limit → reserve exceptional capacity → ordinary cap allocation → independent credit anchors (retain capped actor proof) → replay actual historical positions → authorized projections. Never resolve consequential unknown order by upload time/lexical ID. Restore displaced allocations on correction. Repeated G1 convention from preparation: first chronologically qualifying voluntary contest per opponent/Event, not later higher-grade rematch; correction replays and can restore next. Verify accepted #308 semantics before change.

## 5. Exceptional history, dormancy and access

Strict EX1 preserves effective mutual alliance, ordered attributable unilateral rupture, qualified hostile aftermath, confirmed victim king loss, attributable responsibility, association/mode/mapping/provenance and binding actual victim judgment of betrayal. Unanswered indefinite private; fair game no exception; ordinary independently qualified deeds unaffected. No reverse effect, fabricated points or reciprocity.

| Pre-incident victim→actor Hostility | Post-incident |
|---|---|
| 0/I/II | III |
| III | IV |
| IV/V | V |

Reserve 2 units of ordinary Event Hostility strengthen capacity per distinct strict incident, ordered historically, bounded by 3. Ordinary capacity with 0/1/2/3 incidents = 3/1/0/0. Guaranteed transitions survive exhausted capacity. Example: ordinary +2 precedes EX1 in same Event starting 0 → ordinary credits 1 (stage I), EX1 jumps III. Correction retracts EX1, ordinary restored to 2. Later weakening separate; III U0 D0 → II after 2 → I after 2 → 0 after 1, peak III retained. V→IV requires 4 weakening across allowance (assuming no unfinished strengthening); peak V retained.

Dormancy: two separate covered meaningful opposed non-contact Events for nonzero Rivalry/Hostility, no calendar decay, no stage/peak loss, no ordinary Bond dormancy. Reactivate on independent track-relevant engagement (ordinary competition not Hostility). Unknown coverage or absence of movement insufficient. Dormancy alone does not invalidate War Room access.

Trial decisive superiority: victor's direction concludes to Competing II; defeated direction only on explicit acknowledgment and settlement. Clear stale unfinished strengthening, preserve valid peak and reciprocity. Extraordinary parity plus both reaffirmations establishes reciprocal Archrival; qualified Against the Odds victory reciprocal Blood Sworn without mandatory reflection; High Treason same EX1 once. Source gates in 12, not another grading system.

Before authorized opening no progression/threshold/reciprocity/eligibility leakage through any API or narrative. After opening permitted Reputation summary league-visible; full directed pair history pair-only; secret Hostility/testimony stricter. Current Pending blocks new dependent activation; mere uncertainty need not invalidate previously fully activated valid challenge. Definitive original eligibility correction uses existing settlement, ranking and prize safeguards; no automatic physical prize reclamation. Preserve factual Battles and independent points. Feud requires both verified current Hostility >=III and historical stage-III reciprocal gate, not unilateral EX1. No automatic rewards.

## 6. Pacing (hypothetical, not observed frequency)

Events to threshold = ceil(threshold / average credited units per eligible Event); no weakening and sufficient reciprocity for Relationships. V Reputation unlimited accumulation, ordinary Relationship IV ceiling. Average 0.5/1/1.5/2/3:

| Average | Rep I | Rep II | Rep III | Rep IV | Rep V | Rivalry/Bond III | Rivalry/Bond IV | Hostility III | Hostility IV |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| .5 | 8 | 20 | 44 | 84 | 140 | 14 | 34 | 16 | 40 |
| 1 | 4 | 10 | 22 | 42 | 70 | 7 | 17 | 8 | 20 |
| 1.5 | 3 | 7 | 15 | 28 | 47 | 5 | 12 | 6 | 14 |
| 2 | 2 | 5 | 11 | 21 | 35 | 4 | 9 | 4 | 10 |
| 3 | 2 | 4 | 8 | 14 | 24 | 3 | 6 | 3 | 7 |

Cap 5 is not expected Reputation per Event; cap 3 not expected directed movement. No distribution quotas. Missing reciprocity extends time indefinitely. First tune false positives/overlap, not thresholds. Retain initial approved values for owner E2E.

## 7. Source qualification and outstanding technical assumptions

| Parameter | Value | Authority |
|---|---:|---|
| Prior threat | 90 in-game seconds | candidate; reuse reviewed narrow methods |
| Sustained pressure | 60 in-game seconds | candidate, continuity evidence required |
| Renewed pressure separation | 120 in-game seconds | candidate, independence not elapsed time alone |
| Concentration | >=70% | candidate |
| Attribution coverage | >=80% | candidate |
| Independent pressure episodes | >=2 | candidate |
| Meaningful relevant alternative opponents | >=1 | candidate |
| Streak | 3 consecutive eligible wins | approved initial anchor, existing authority |
| Renewal | 1 earlier completed deliberate-challenge Event | approved |
| Dormancy | 2 qualified opposed non-contact Events | approved anchor, method gated |

Candidate prior-threat window: 0 < entry - threat <=90s, exact 90 included, 89 included, 91 excluded, later excluded, unresolved same instant Pending if consequential. Preserve stronger existing method-specific order. Existing pilot 2 original commands and 90s are not universal thresholds. Concentration = target pressure / all attributable directed pressure; coverage = attributable / all observed relevant directed pressure. Prefer qualified duration/commitment; merge overlapping observations, define consistent exposure and denominator before admission. Compare unrounded ratios, no division by zero. 1000 observed,800 attributed,560 target =80%,70% pass candidate context if 2 episodes and meaningful alternative; 559 target fails; 799 attributed,600 target is inadequate coverage; 900/1000 fails without alternative or two episodes; zero attribution unavailable. Passing context still requires qualifying H1 conduct. No fabricated live army, successful construction, damage, resource delivery, rescue or intent.

| Route | Current disposition |
|---|---|
| G1/CH2/R1/R3/B3 | accepted private Event path #308; no hosted authorization; handicap route remains gated |
| R2/G2 | #309 pending, ORDINARY 1 only: AOF_SV1E_PAIR_RAID_ENGAGEMENT_CONTEST_1 and AOF_SV1E_CHALLENGED_RETURN_PRESSURE_1; fixed opposition; opportunity predicate mandatory |
| B1/CH1 | existing narrow AOF_SV1E_THREAT_LINKED_DIRECTED_HELP_1 and AOF_SV1E_NOTEWORTHY_THREAT_PROTECTION_1; bind only after bounded review |
| C1/C2/H1 | qualify economic-directed pressure, independent prior vulnerability and distinctive context, not merely commands or routine raids |
| Broader R2/G2, B1/CH1, dynamic FFA | authentic positive and nearby negative with attribution/opportunity; higher grades independently corroborated |
| B2, tribute/repair | unavailable without source-proven material assistance |
| R4/H3/B4, H2, EX1, dormancy, legendary | qualified source/authority integration remains; strict proof unchanged |

#309 reports authentic corpus: 1v1_1 24 episodes/R2 5/G2 0; 2v2 18/6/0; 4v4 92/29/1; FFA_diplo 97/0/0. Withholding independent raid detector removes all admissions. Thin G2 genuine evidence, no claimed new method or runtime reader. Do not equate synthetic history envelopes with genuine source proof. Review earliest same-pair/opponent recording overlap shortcut and R3 ambiguity hold; explicitly bind same episode and true completion chronology, not Battle-wide suppression.

Other technical preparation conventions (not new policy): separate stable incident from evidence revision; integer half-unit arithmetic optional; exact terminal receipt distinction (allocated vs applied reserve) preserves legitimate surplus and audit; pre-Treachery bank convention proposed to clear pre-transition downward bank only on actual exceptional upward transition, keep prior evidence and legitimate strengthening surplus. Verify #308's accepted implementation and preserved SOC rules before considering any change; if conflict, defer narrow issue to Organiser, not redesign. Preserve unsupported contexts as Pending; qualified lower grade may survive missing higher context. Existing #308 already implements caps, career permanence, asymmetric boundaries, terminal guard, exact bands and Event contributions; do not redo. Old #303 pilot scaling, broad Battle overlap, missing Event Reputation and legacy array symmetry are historical findings, not claims about current main. Preserve admission fences.

## 8. Consumption and handover

Use [normalized cases](01-acceptance.md) and [JSON fixtures](01-fixtures.json) at pure source-qualified boundary; adapt only missing regressions to existing tests, not duplicate accepted tests. Use authentic recordings for source predicates and selected integrated chain, separate from synthetic fixtures. Sequence: accepted evaluator/Event regression → #309 independent acceptance → protection → economic pressure/vulnerability/distinctive antagonism → qualified reconciliation and exceptions → Chronicle/War Room projections and owner E2E. Organiser may adjust sequencing. No separate scorer, new questionnaire, runtime deployment or hosted writes. This package was prepared from approved design and targeted repository reads, not execution of repository tests.

## Council V2 · 17 December 2026 amendment

Test ordinary +1 versus corroborated +2 total, no grievance reciprocity, opposing banks and correction. Baseline reciprocity remains binding outside the isolated trial. [Candidate matrix, authority and test cases](../../council-v2.md). No runtime approval.
