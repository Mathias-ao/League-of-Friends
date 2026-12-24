# 09 — Age of Friends: Reputation & Earned Renown
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product design  
**Date:** 5 December 2026  
**Edition:** 1.1 — current edition, 21 December 2026 (drama weights: §§11.1, 11.5)
**Scope:** Reputation, battlefield deeds, Event interactions, career progression, recognition and revelation  

This specification supersedes the earlier Reputation preservation draft and conflicting Reputation product proposals. Existing accepted evidence, source authority, correction, privacy and runtime safeguards remain in force. The numerical progression parameters are approved initial V1 calibration, subject to genuine gameplay validation. Candidate source-method parameters and outstanding qualification requirements are explicitly distinguished from approved product policy.

Since the owner's 19 December 2026 vision update in [00](00-core-identity.md), Reputation profile summaries are no longer veiled (§15) and player-driven drama through league features carries more weight (§11.5).

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

Reputation describes what a Retainer becomes renowned for through meaningful deeds throughout their career within the Empire.

It should create recognisable medieval identities through genuine Age of Empires II: Definitive Edition gameplay and participation in AoF's social and competitive experiences. The principal measure of success is whether ordinary recreational players recognise themselves and their fellow Retainers in their accumulated Reputation.

Reputation is not a competitive skill rating, a moral assessment of the player, a secondary Distinction catalogue, a spendable currency, a measure of activity alone or a compulsory gameplay objective.

Retainers should develop Reputation naturally through participation in AoF rather than deliberately performing repetitive actions to maximise progression. Winning is not a prerequisite for recognition: losing Retainers may perform more noteworthy deeds than victorious Retainers.

---

## 2. System boundaries

| System | Purpose |
|---|---|
| Personality | Recurring strategic and behavioural gameplay tendencies |
| Earned identity | Established military and economic traditions |
| Reputation | Renown earned through qualifying deeds |
| Relationships | Meaningful history between individual Retainers |
| Chronicle | Historical preservation and interpretation |
| Council | Attributed honours and grievances after a Battle |
| Recognition and honours | Independent Commendations, Distinctions, High Distinctions and trophies |
| Statistics | Measured and inferred gameplay evidence |
| Power Rating | Competitive strength |
| Gold | Economic rewards and purchasing power |
| Season Points | Campaign competition |

These systems may consume common underlying evidence, but qualification and progression remain independent.

Reputation must not automatically generate Gold, Season Points, Power Rating, Personality progression, Relationship progression or formal honours. No combined Reputation score or overall Reputation leaderboard shall be introduced.

---

## 3. Reputation tracks

Three independent tracks constitute Reputation V1.

### 3.1 Gallantry

Renown through rising to a challenge.

Recognises daring competitive commitments, disciplined resistance, meaningful counterplay and noteworthy competitive achievements under demanding circumstances.

Victory, high competitive strength, high APM, large military production, ordinary aggression, passive survival and remaining in a hopeless Battle do not automatically qualify.

Gallantry must be accessible to defensive, offensive, experienced and inexperienced Retainers.

### 3.2 Cruelty

Renown through ruthless and punishing warfare.

Recognises meaningful economic pressure, sustained harassment, invasive military commitments and exploitation of independently established vulnerability.

Cruelty is a medieval interpretation of battlefield conduct, not an accusation of real-world wrongdoing. Ordinary military aggression, attacking lower-rated opponents and defeating another Retainer do not automatically qualify.

Pre-existing vulnerability increases the significance of qualifying conduct but is not a universal prerequisite for ordinary Cruelty.

### 3.3 Chivalry

Renown through meaningful protection, assistance and service.

Recognises independently attributable assistance to another Retainer, including military intervention and completed voluntary service within AoF.

Sharing a team, attacking a common opponent, ordinary self-defence, economic development, receiving assistance and offering uncompleted assistance do not automatically qualify.

Meaningful assistance may qualify even when the intended protective outcome is unsuccessful.

### 3.4 Independence

The three tracks may coexist without restriction. A Retainer may simultaneously become renowned for Gallantry, Cruelty and Chivalry. Progression in one track never weakens another.

---

## 4. Permanent career accumulation

Reputation uses permanent accumulated renown. Each track has an independent, non-negative cumulative internal value increased by qualified and credited deeds.

Reputation does not naturally regress through inactivity, changing strategic preferences or civilizations, losing Battles, refusing challenges, performing fewer qualifying deeds, earning Reputation in another track or beginning a new Season.

Valid historical deeds remain part of the Retainer's career. Source corrections may retract incorrectly attributed deeds and recalculate affected Reputation, stages and dependent recognition. Such corrections are historical reconciliation, not gameplay regression.

This permanent-accumulation policy supersedes earlier Reputation weakening and regression proposals. Relationship-specific weakening, cooling, reciprocity and historical rules are unaffected.

---

## 5. Shared evidence foundations

### 5.1 Canonical evidence

Use existing authoritative AoF sources:

- Accepted original recordings and qualified Statistics projections.
- Directed pressure, raid, engagement and counterplay evidence.
- Defensive assistance and reinforcement evidence.
- Original source-linked commands and applicable spatial/territorial measurements.
- Historical Power Rating classifications and official competitive outcomes.
- Round Table challenge agreements and verified handicap agreements/application.
- Completed Mercenary service.
- Qualified Reckoning elimination attribution.
- Canonical historical chronology.

Preserve current player mapping, recording identity, authorization, Event admission, source revision and correction safeguards.

### 5.2 Canonical progression units

A Game is represented by its authoritative recording source. One league Battle is exactly one canonical authoritative Match, including all its Games. An Event may contain several Battles.

Alternative recording perspectives, repeated uploads, retries, source replacements and multiple statistical representations must not manufacture additional independent deeds. All Games belonging to one Battle share its Reputation allowance.

### 5.3 Evidence semantics

| Evidence class | Meaning |
|---|---|
| Observed | Original recorded command, action request or authoritative Event interaction |
| Bounded inference | Qualified interpretation combining relevant source evidence and context |
| Confirmed outcome | Independently established result or completed Event service |
| Personal testimony | Attributed statement, including qualified Reckoning evidence |

Recorded commands do not independently establish completed construction, successful military execution, damage, surviving army strength, delivered resources, rescued units or player motives.

Ordinary Reputation may qualify through reviewed bounded inference. Proof of successful execution is not universally required when the deed concerns meaningful attempted conduct.

Confirmed recognitions and exceptional proof-bound mechanics retain their existing stronger evidence requirements. Do not silently relax strict Treachery, Forward Castle or other independently proof-gated recognitions.

### 5.4 Shared deed evidence

Reuse the existing directed pressure, contest/counterplay and defensive assistance evidence families.

Where practical, preserve a common deed representation containing:

- Stable underlying incident identity and original lineage.
- Actor and relevant counterpart or beneficiary.
- Game, Battle and Event identity.
- Original action and observation references.
- Reliable game-clock timing and chronology.
- Applicable format, alignment and opportunity.
- Independently established entry circumstances and supporting contextual evidence.
- Relevant outcome evidence, where available.
- Source and qualification revisions.

Reputation and Relationships independently interpret these shared deeds. Neither system derives progression from the other's awarded points or stages.

---

## 6. Qualifying deed catalogue

Six semantic deed families constitute Reputation V1.

| ID | Track | Deed family |
|---|---|---|
| G1 | Gallantry | Undertaking a challenge |
| G2 | Gallantry | Rising to opposition |
| C1 | Cruelty | Ruthless pressure |
| C2 | Cruelty | Exploiting vulnerability |
| CH1 | Chivalry | Protective intervention |
| CH2 | Chivalry | Meaningful service |

These are product-level qualification families, not a requirement to replace existing evidence detectors or stable technical identifiers.

Map existing narrower source methods into these families wherever their semantics remain compatible. Do not expand the catalogue for individual unit types, civilizations, buildings or military tactics.

The approved product meaning does not by itself admit a new source method or authorize official scoring.

---

## 7. Gallantry qualification

### 7.1 G1 — Undertaking a challenge

**Meaning:** Voluntarily undertaking a demanding competitive encounter or achieving a noteworthy competitive outcome against independently established disadvantage.

**Primary evidence:** Authoritative challenge issuance and acceptance, frozen competitive strength classification, verified applicable handicap terms, genuine played Battle, meaningful individual participation and official competitive outcome when used for higher significance.

**Significant qualification: 2**

G1 has no ordinary grade: choosing the harder fight is itself significant (owner, 21 December 2026). Award for any of:

- Voluntarily issuing or accepting a Round Table challenge against established superior opposition and genuinely competing.
- Voluntarily agreeing to compete under a material sanctioned handicap disadvantage independently verified as applied during the actual Game.
- A verified underdog victory in an otherwise assigned or ordinary competitive encounter, with meaningful individual participation.

Either participant may qualify if their own circumstances satisfy the predicate.

Refusal, cancellation, agreement without play and ordinary equal challenges do not qualify.

**Exceptional qualification: 3 total**

Award when the voluntary challenging encounter, or the contest under an accepted disadvantage, ends in a verified victory for the qualifying Retainer. War Room contests follow §11.5.

A victory against superior opposition in a rigidly assigned Battle may therefore qualify at 2 even without voluntary Round Table selection.

Use existing relative-strength classifications. Do not introduce a Reputation-specific rating system. Unavailable or provisional ratings do not establish superior opposition. A verified material handicap may independently establish disadvantage where applicable.

**Applicable formats:** Primarily ordinary 1v1. Other formats qualify only where relevant disadvantage and individual contribution can be established without relying exclusively on a team result or nominal opponent count.

**Positive examples:** A lower-rated Retainer voluntarily challenges a stronger friend, genuinely competes and loses; a Retainer voluntarily competes under a verified disadvantage and wins.

**Negative examples:** A strong Retainer routinely defeats a weaker opponent; a weaker Retainer receives an invitation but does not play; a player purchases an advantage using Gold.

**Overlap and farming:** A qualifying challenge, its acceptance, participation and victory constitute one contest deed. Use the highest qualifying grade rather than separate contributions. Award repeated voluntary challenge recognition against the same opponent at most once per Event.

### 7.2 G2 — Rising to opposition

**Meaning:** Meaningful competitive commitment, resistance or counterplay against demanding opposition.

**Primary evidence:** Actor-owned original military actions, qualified directed engagement or pressure evidence, independently established incoming pressure or superior opposition, applicable counterplay/defensive response evidence and relevant prior circumstances.

**Ordinary qualification: +1**

Award for substantive directed competitive conduct where either:

- The actor engages independently established superior opposition; or
- The actor undertakes meaningful active resistance or counter-pressure against an independently established threat.

Existing challenged offensive pressure methods may be reused. Broader active-defender and engagement methods require appropriate source qualification.

Passive victimhood, garrisoning, response timing and ordinary command frequency do not qualify independently.

**Significant qualification: +2**

Award where ordinary qualification is accompanied by particularly demanding circumstances, such as:

- Independently established pressure from multiple opponents.
- Meaningful active resistance against established superior opposition.
- Sustained or genuinely renewed counterplay under independently established continuing pressure.

**Exceptional qualification: +3**

Award when independently qualifying significant conduct combines multiple distinct demanding circumstances with strongly corroborated substantive counterplay. An example is sustained active resistance against multiple independently qualified opposing threats, including established superior opposition.

Do not award exceptional recognition merely because several detectors describe the same encounter.

**Applicable formats:** 1v1, fixed teams, FFA and FFA Diplomacy, subject to reliable attribution and applicable alignment evidence.

**Positive examples:** A flank player actively contests two opponents while their teammate develops an economy; a player undertakes meaningful counter-pressure despite sustained attack.

**Negative examples:** A player survives behind walls without substantive competitive resistance; a player receives numerous attacks but performs no independently qualifying counterplay.

**Overlap:** Offensive and defensive facets of the same competitive episode contribute only the highest qualifying Gallantry grade. Apply the G1/G2 overlap and shared caps in section 12.

---

## 8. Cruelty qualification

### 8.1 C1 — Ruthless pressure

**Meaning:** Substantive economic warfare and particularly punishing or invasive military pressure.

**Primary evidence:** Qualified directed economic raid and pressure evidence, original actor-owned actions, independently attributable opposing Retainer, temporal/engagement evidence and applicable opponent-specific territorial context.

**Ordinary qualification: +1**

Award for independently qualifying substantive economic-directed pressure.

A single meaningful raid may qualify without requiring repeated raids, confirmed villager losses or independently established prior vulnerability.

An isolated ambiguous command, routine scouting, brief incidental contact or detector count is insufficient.

**Significant qualification: +2**

Award where qualifying economic pressure additionally constitutes:

- Sustained meaningful economic harassment.
- Genuinely renewed substantive economic pressure.
- A materially invasive military commitment linked to substantive pressure against a specific opponent's home economy.

Forward towers, Castles and other relevant military placements are supporting facets within this family. Placement alone does not qualify or prove completed construction.

**Exceptional qualification:** Normally evaluated through C2 where independently established vulnerability is present.

**Applicable formats:** All supported formats where the actor, victim and economic-directed conduct are attributable. Territorial routes require applicable and reliable spatial evidence.

**Positive examples:** Substantive cavalry pressure directed against a Retainer's economy; sustained infantry or siege pressure against an opponent's home settlement; meaningful harassment accompanied by invasive military placement.

**Negative examples:** A scout exploring an enemy settlement; a Castle on contested neutral ground without linked directed economic pressure; ordinary military production.

**Overlap and farming:** Continuous campaigns are not multiplied by detector boundaries, target switches within the same collective action, or multiple building/raid/engagement facets. A new deed requires genuine independence.

### 8.2 C2 — Exploiting vulnerability

**Meaning:** Substantive punishing pressure against opposition already facing independently established demanding battlefield circumstances.

**Primary evidence:** Qualifying C1 economic pressure or equivalent independently qualified punishing conduct, independently established vulnerability before the new deed, reliable incident chronology and relevant actor/counterpart attribution.

**Significant qualification: +2**

Award where substantive directed pressure is undertaken against an opponent already experiencing independently established material pressure or vulnerability.

Initial V1 should primarily establish vulnerability through:

- Sustained prior independently qualified pressure.
- Existing pressure from another opponent.
- Multiple independently attributed opposing threats.

These are bounded contextual measurements, not reconstructed current army strength.

**Exceptional qualification: +3**

Award where significant C2 conduct combines unusually demanding pre-existing vulnerability with sustained, renewed or otherwise strongly corroborated punishing pressure.

Multiple distinct prior opposing threats provide a particularly meaningful context. An accepted Reckoning elimination may contribute additional corroboration where independently linked to the deed.

**Applicable formats:** All supported formats with qualified vulnerability evidence. Multi-player formats naturally provide additional opportunities.

**Positive examples:** A Retainer begins substantial economic pressure against a player already experiencing sustained attacks from other opponents; a Retainer renews a punishing campaign against an opponent whose continuing vulnerability is independently established.

**Negative examples:** Defeating a lower-rated player in an ordinary 1v1; inferring prior vulnerability from a later defeat; assuming an opponent had no army because of their final score.

**Overlap:** C1 and C2 describing the same underlying campaign produce one contribution using the highest qualifying grade.

---

## 9. Chivalry qualification

### 9.1 CH1 — Protective intervention

**Meaning:** Meaningful military assistance, protection or reinforcement directed towards another Retainer.

**Primary evidence:** Original helper-owned actions, qualified defensive assistance or reinforcement evidence, independently attributable beneficiary, relevant preceding threat or material need and applicable alignment/interaction context.

**Ordinary qualification: +1**

Award for substantive beneficiary-specific protection or reinforcement during independently established need.

Meaningful assistance does not require desperate circumstances or proof of a successful rescue.

Existing narrow defensive-assistance methods should provide the initial source-qualified foundation. Broader reinforcement routes qualify when beneficiary attribution, need and substantive individual assistance are adequately established.

**Significant qualification: +2**

Award where qualifying assistance takes place during particularly demanding circumstances, such as:

- Sustained prior pressure against the beneficiary.
- Multiple independent opposing threats.
- Substantial, independently supported protective commitment during continuing need.

**Exceptional qualification: +3**

Award for strongly corroborated protective intervention combining multiple independent demanding circumstances and substantial attributable assistance. The protective outcome may be unsuccessful.

**Applicable formats:** Fixed-team Battles, FFA and FFA Diplomacy where directed beneficiary-specific assistance can be established. Formal alliance is not a universal product requirement for Chivalry, but unverified effective alignment must not be invented.

**Positive examples:** A pocket player meaningfully intervenes to defend an endangered teammate; an FFA participant provides independently attributable protection to another Retainer.

**Negative examples:** Two teammates attack a shared opponent; a player moves military units through a teammate's settlement; a player receives help; a player defends only their own economy.

**Overlap:** Defensive assistance and reinforcement forming part of the same protective intervention constitute one deed. One intervention protecting several beneficiaries does not automatically generate multiple Chivalry contributions.

### 9.2 CH2 — Meaningful service

**Meaning:** Completed voluntary service or material assistance benefiting another Retainer.

**Initial V1 route:** Authorized Mercenary service.

**Required evidence:**

- Existing Mercenary eligibility and completed formal Warmup prerequisite.
- Authoritative pairing opportunity and beneficiary.
- Mutual consent.
- Genuine completed Mercenary Battle.
- Existing completion and correction authority.

**Ordinary qualification: +1**

Award the Mercenary one Chivalry unit for completed authorized service.

The recipient does not receive Chivalry merely for receiving assistance. Victory, payment and Gold settlement do not add further Chivalry. Receiving payment does not invalidate meaningful service.

Retain the existing Mercenary participation limitations without modification (at most one agreed Mercenary Battle per Retainer per Event under the approved Round Table rules).

**Higher qualification:** No additional +2 or +3 Mercenary route is required for V1. Future independently verified exceptional material assistance may be introduced under CH2 without creating another Reputation family, subject to separate source-method/policy admission.

**Resource assistance:** Tribute requests, repair commands and similar observations may support historical context. They do not independently prove successful material assistance. Do not make verified resource delivery, economic sacrifice or repair reconstruction a dependency for V1. Unsupported material-assistance routes remain unavailable.

**Positive example:** After completing their formal Warmup, a Retainer voluntarily completes an authorized Mercenary Battle so an unpaired Retainer can play.

**Negative examples:** An offer is refused or cancelled without play; the recipient merely receives the service; a payment is recorded without genuine completion; a tribute request alone.

**Overlap:** One completed service is one deed. Consent, play, completion, result and payment do not create multiple CH2 contributions. Apply the shared Battle and Event caps.

---

## 10. Contextual significance

### 10.1 General principle

Qualification determines whether a deed is meaningful. Context determines its significance.

Use small integer grades rather than additive modifiers, continuous multipliers or civilization-specific scoring formulas.

| Grade | Contribution | Meaning |
|---|---:|---|
| Not qualified | 0 | Routine conduct or complete evidence that fails the predicate |
| Ordinary | 1 | Meaningful qualifying conduct |
| Significant | 2 | Qualifying conduct with noteworthy circumstances |
| Exceptional | 3 | Rare, strongly corroborated conduct with unusual significance |

Pending evidence is not equivalent to zero. Do not use prior Reputation or Relationship stages as automatic multipliers.

### 10.2 Relative competitive strength

Reuse AoF's authoritative historical relative-strength classifications. Use the applicable frozen pre-Battle or agreed-pairing classification.

Do not apply current ratings retrospectively, treat provisional ratings as established superiority, interpret competitive rating as actual current military strength, or automatically award Cruelty for attacking lower-rated players.

No separate Reputation Elo calculation is required.

### 10.3 Prior pressure and vulnerability

Prior pressure must be independently attributed and temporally relevant to the deed. Use original game-clock chronology. Later outcomes cannot establish earlier vulnerability.

Initial practical source-method calibration may reuse the existing 90-second prior-threat window. Continuing pressure requires a source-linked sequence or episode demonstrating continuity rather than an arbitrary count of commands.

For newly qualified sustained-pressure methods, approximately 60 in-game seconds of relevant continuing pressure provides a starting calibration. For genuinely renewed pressure, approximately 120 in-game seconds of separation provides a candidate distinction, but elapsed time alone does not establish an independent episode.

These are candidate source-method parameters for review through genuine gameplay, not universal approved thresholds or evidence that these methods are already admitted.

### 10.4 Military commitment

Do not use raw unit counts as a universal requirement. Recognise the different roles and costs of cavalry, infantry, archers, siege, monks, naval military and civilization-specific units.

Where available, source-qualified episode-specific commitment measurements may support significance.

Historical production and resource requests cannot be treated as verified surviving armies or allocated automatically to a particular encounter.

V1 does not require continuous reconstruction of military strength.

### 10.5 Wider V1 acceptance

Meaningful conduct may qualify through reviewed combinations of available evidence without confirmed successful execution.

Preserve existing source-method minimums. Do not impose a universal minimum command count, minimum episode duration or unit quantity across all families.

New source methods should demonstrate credible positive and nearby negative gameplay examples.

Qualification may be deliberately broader during V1 testing, provided source truth, attribution and deed meaning remain intact. Higher grades require stronger contextual corroboration.

### 10.6 Opportunity and format

Account for relevant opportunity differences between civilizations and military compositions; open and closed maps; land, naval and hybrid maps; standard and unusual starts; 1v1, fixed teams, FFA and FFA Diplomacy; and offensive, defensive and economically focused strategies. [One rule for every map](02-events.md#supported-game-settings) governs what a map or start leaves out.

Unsupported geometry or interaction context limits only the affected route. Do not globally suppress unrelated valid evidence.

Do not compensate for absent opportunities by manufacturing deeds or awarding automatic progression. Different opportunities may legitimately produce different career reputations.

---

## 11. Event integration

### 11.1 Round Table

Reuse existing challenge, acceptance, pairing and actual Battle authority.

| Interaction | Reputation effect |
|---|---|
| Unplayed invitation | None |
| Ordinary equal challenge | None automatically |
| Voluntary superior-opponent challenge, genuinely played | +2 Gallantry |
| Qualified victory in that challenging contest | +3 Gallantry total |
| Voluntarily accepted and verified material disadvantage | +2 Gallantry |
| Qualified victory under that disadvantage | +3 Gallantry total |
| Refusal | None |
| Cancellation without genuine play | None |
| Purchasing a handicap | None |

Rigid assigned pairings do not establish voluntary selection. Special Warmups retain their existing mechanics.

All eligible genuine Warmup Battles may independently provide battlefield deeds, regardless of their Season Points treatment.

### 11.2 Handicaps

Reuse the existing handicap authority.

Require demonstrable voluntary agreement to the disadvantage and reliable evidence that it applied to the correct participant during genuine play.

An imposed disadvantage without independently established voluntary agreement does not qualify through this route.

Do not activate handicap-based Reputation before the underlying handicap method is source-qualified. No changes to handicap prices or economic mechanics are required.

### 11.3 Mercenary service

Completed authorized voluntary service qualifies under CH2.

Its separately approved directed Bond significance remains independent.

No additional questionnaires, confirmation screens, service payments or matchmaking interactions are required.

### 11.4 FFA elimination testimony

Accepted elimination attribution constitutes corroborating outcome evidence.

It does not independently establish Gallantry, Cruelty, Chivalry, Hostility, betrayal, prior vulnerability, specific military damage or elimination chronology.

A qualified elimination may increase the significance of an independently qualifying Gallantry or Cruelty deed by one grade, up to grade 3, where:

- The responsible Retainer and victim match the deed.
- The deed has independently qualified.
- The elimination is independently connected to that deed.
- The outcome provides meaningful additional corroboration.
- Any additional exceptional qualification requirements are satisfied.

Retain the applicable family-specific grade ceilings. Do not manufacture the connection from shared Battle participation alone.

Do not infer elimination order from FFA elimination testimony's graphical connections or testimony submission order.

Missing, disputed or corrected attribution must not generate unsupported Reputation.

Retain the existing Reckoning testimony, review, reveal and correction rules, including the distinction between accepted attribution and original recording facts.

Do not introduce moral assessments or additional Reputation questions.

### 11.5 Player-driven drama

**Owner direction (19 December 2026):** players may play the roles they want through league features. Deliberate role-playing deeds can count toward Reputation more than before. A player acting as a villain or a loyal champion, for example, does so through challenges, Mercenary service, FFA eliminations, Council speech and War Room challenges. A role is the player's own choice: the league never asks for, records or tracks one, and never labels a player with it. It recognises a role only through the deeds and drama the player creates in league features (owner, 20 December 2026).

**Owner decisions (21 December 2026):** the drama model of [10 §9.4](10-relationships.md#94-player-driven-drama) applies to Reputation as below. Recorded deeds keep their grades (G1–G2, C1–C2, CH1–CH2, each 1 / 2 / 3) and the caps of §12.3. All numbers are candidate values in `functions/config/`.

| Source | Gallantry | Cruelty | Chivalry |
|---|---|---|---|
| Round Table challenge against a stronger opponent, played (§11.1) | 2; 3 with victory | — | — |
| Accepted handicap, played (§11.1) | 2; 3 with victory | — | — |
| The Upset, played | Issuer 2; 3 with victory | — | — |
| Against the Odds, played | Each Shield Brother 2; 3 with victory | — | — |
| Mercenary service (§11.3) | — | — | 1 |
| FFA elimination with accepted testimony (§11.4) | Raises a connected qualified deed one grade | Same | — |
| Worthy Adversary from A | Raises B's recorded rising-to-opposition deed (G2) one grade | — | — |
| Faithful Companion from A, or Q02 "particularly important" | — | — | Raises B's recorded protection (CH1) one grade |
| Grievance from A | — | **Never** | — |
| Honourable Conduct ([15 §4.1](15-council-chronicle-living-history-integration.md#41-universal-honourable-conduct--recipient-chivalry)) | — | — | 1, first per author per Season; at most 1 per recipient per Event; career cap 6 |
| Man of the Hour ([15 §4.1](15-council-chronicle-living-history-integration.md#41-universal-honourable-conduct--recipient-chivalry)) | 1, first per author per Season; at most 1 per recipient per Event; career cap 6 | — | — |

Honours can lift a player's renown for deeds the recording saw. An accusation never raises or lowers anyone's Reputation: a villain earns Cruelty only by what they did on the field. A voice raises a recorded deed at most one grade, and the deed stays within its family ceiling. Declaration-origin units are stored and shown apart from recording-qualified deeds, so a correction rebuilds each on its own. The three tracks stay independent. A Council voice counts at once, because its words are public; Q02’s effect on a visible Reputation summary waits for the Grand Opening, like every Chronicle answer ([11 §13](11-chronicle.md#13-the-veil-publication-and-security)).

---

## 12. Progression and balancing

The numbers in use today are in [reputation-relationships.json](../../../functions/config/reputation-relationships.json) ([guide](../../design/reputation-relationships.md)). This section is the approved design.

### 12.1 Contribution values

| Deed significance | Internal units |
|---|---:|
| Ordinary | 1 |
| Significant | 2 |
| Exceptional | 3 |

Units are internal calibration values, not player-facing currency.

### 12.2 Recognised stages

Each Reputation track independently uses the following cumulative thresholds.

| Stage | Required units | Recognition |
|---|---:|---|
| 0 | 0–3 | Unestablished |
| I | 4 | Emerging |
| II | 10 | Recognised |
| III | 22 | Distinguished |
| IV | 42 | Renowned |
| V | 70 | Legendary |

Stage V is the highest recognised V1 stage. Underlying qualified career accumulation continues indefinitely beyond 70 units.

Reaching the highest stage does not stop future qualifying deeds from entering history. No exceptional deed quota is required for higher stages. Repeated genuine ordinary deeds may establish substantial career renown over time.

### 12.3 Progression caps

| Allowance | Maximum |
|---|---:|
| Per underlying deed per track | 3 |
| Per canonical Battle per Retainer per track | 3 |
| Per Event per Retainer per track | 5 |
| Voluntary challenge credit against the same opponent | One qualifying contest per Event |
| Career accumulation | Unlimited |

Apply the caps independently to Gallantry, Cruelty and Chivalry. Distinct qualifying deeds may accumulate within available allowances.

Event-based and recording-based contributions share the applicable Battle and Event allowances.

Unused allowances do not carry forward. Capped contributions do not create future spendable progression.

### 12.4 Allocation and overlap

Use the following initial allocation policy:

1. Establish canonical deed identity and source qualification.
2. Merge overlapping facets describing the same underlying deed.
3. Independently determine the highest qualifying grade for each applicable track.
4. Apply the repeated voluntary-challenge limitation.
5. Apply the per-Battle allowance.
6. Apply the per-Event allowance.
7. Accumulate credited units into permanent career history.
8. Derive recognised stages and milestone transitions.

Use authoritative historical ordering for competing distinct deeds and cap allocation, not upload or completion time as a substitute for approved chronology.

Where a qualifying contribution exceeds the remaining allowance, credit only the remaining available units and retain the capped remainder as historical evidence.

Do not introduce synthetic progression from unresolved ordering; defer only dependent effects.

A challenge and its related recognition or battlefield conduct must not receive duplicated same-track credit for substantially the same competitive accomplishment.

A distinct independently qualifying battlefield episode may receive additional credit where it is not merely another representation of the challenge deed.

### 12.5 Initial balancing expectations

The design should produce varied career identities rather than uniform progression.

| Average units per Event in one track | Stage I | Stage III | Stage V |
|---|---:|---:|---:|
| 0.5 | 8 Events | 44 Events | 140 Events |
| 1.0 | 4 Events | 22 Events | 70 Events |
| 1.5 | 3 Events | 15 Events | 47 Events |
| 2.0 | 2 Events | 11 Events | 35 Events |
| 3.0 | 2 Events | 8 Events | 24 Events |

These are hypothetical balancing scenarios, not measured historical frequencies.

Ordinary deeds should constitute the majority of qualifying contributions. Significant deeds should be less common. Exceptional deeds should remain rare.

The caps represent safety ceilings, not expected Event rewards.

---

## 13. Historical integrity and corrections

Reuse the existing historical progression evaluator (#139) and source revision foundations wherever practical.

Maintain stable underlying deed identity and distinguish it from changing evidence and qualification revisions.

Corrected or withdrawn sources may:

- Retract affected contributions or change a deed's qualifying grade.
- Restore legitimately qualifying deeds previously displaced by caps.
- Recalculate cumulative Reputation and previously attained stages and milestones.
- Update dependent Chronicle interpretation.
- Correct dependent future War Room eligibility under its own rules.

An update to AoF never changes what a Game earned ([08 §4.5](08-personality.md#45-updates-to-aof-owner-24-december-2026)). Corrections must be deterministic and idempotent. Do not increment Reputation through upload retries, duplicate perspectives or repeated evaluation. Retain valid underlying historical evidence even where a contribution is capped.

All six families follow the same incomplete-evidence policy: missing necessary evidence leaves affected qualification Pending, Developing or unavailable; complete applicable evidence that fails qualification produces no contribution. Corrections apply to both recording and Event routes.

Where only higher-grade context is unavailable, an independently qualified lower grade may remain valid. Missing evidence cannot manufacture qualification, erase unrelated valid evidence or establish the opposite conduct.

---

## 14. Presentation and recognition

### 14.1 Retainer profile

Reputation occupies approximately 60% of the combined Personality/Reputation composition in the warm wood and aged-gold personal profile, in the Players gallery before the Grand Opening and in the Living War Room after it. Follow the [Retainer Identity & Living War Room creative companion](12a-retainer-war-room-creative.md).

Display three independent Reputation insignia: Gallantry, Cruelty and Chivalry.

Use the common recognised stage vocabulary. Adopt carved heraldic reliefs with authentic aged metalwork: Gallantry — upright sword and laurels; Cruelty — clenched iron gauntlet; Chivalry — clasped armoured hands. Retain the central symbol throughout each track; express increased standing through craftsmanship, engraving, depth and ornamentation. Keep these distinct from Distinction shields, medallions, trophies and epithets.

Reputation is visually distinct from Personality's continuous behavioural sliders.

Do not present exact numerical units or precise progress towards the next stage. The player should experience earned recognition rather than manage another progression currency.

### 14.2 Recognition boundaries

Reputation stages are personal historical standing. They do not replace existing epithets, trophies, High Distinctions or Distinctions.

Do not introduce fifteen separate automatic player titles. Preserve the established honours and Commendation catalogues. A stage transition does not automatically award a formal honour.

### 14.3 Insufficient evidence

Distinguish genuinely unestablished Reputation from insufficient or unavailable evidence. Do not present unsupported qualification as proof that a Retainer has never performed meaningful deeds.

Player-facing explanations should be understandable without exposing technical detector details or exact scoring thresholds.

---

## 15. Visibility and the veil

Reputation is no longer beneath the veil (the owner's 19 December 2026 vision update in [00](00-core-identity.md)). Every authenticated Retainer may see approved Reputation profile summaries (the three insignia at their recognised stage) before and after the Grand Opening. Visibility persists across official Seasons.

Detailed evidence, private judgments, exact units and progress towards the next stage remain protected (§14.1). Do not expose them through progress indicators, notifications, Event rewards, Statistics summaries, Gold transactions or other indirect surfaces.

Existing independently authorized Statistics, Commendations and honours remain available under their own rules.

Preserve authenticated access, authorization and privacy protections. Relationships and the Chronicle remain veiled under their own specifications.

---

## 16. Chronicle integration

The Chronicle may consume genuinely qualifying Reputation deeds and credited stage transitions.

Reputation progression should not generate a manuscript entry for every internal contribution. Prioritise historically meaningful developments and attained milestones.

Narrative must distinguish observed facts, bounded inference, confirmed outcomes and personal testimony.

Do not invent motives, emotions, successful rescues or military consequences.

Reputation milestone recognition may become an appropriate historical entry.

The Chronicle's detailed selection, narrative, interaction and presentation policies remain within its independently approved specification. The Chronicle awards no Reputation of its own; its one effect is Q02 “particularly important”, which raises a recorded CH1 one grade (§11.5).

---

## 17. Relationship integration

Relationships may reuse shared source deeds and contextual measurements.

| Deed | Reputation interpretation | Relationship interpretation |
|---|---|---|
| Meaningful challenging contest | Gallantry | Potential Rivalry |
| Sustained economic pressure | Cruelty | Potential Rivalry or Hostility |
| Pressure against vulnerable opposition | Cruelty | Potential Hostility |
| Protective intervention | Chivalry | Potential directed Bond |
| Completed Mercenary service | Chivalry | Independently qualified directed Bond |
| Worthy Adversary, Faithful Companion | Raises the recorded G2 or CH1 one grade | The author’s own Rivalry 1 or Bond 1 |
| Grievance | None, never Cruelty | The author’s own Hostility 1 |
| Royal Sanctuary | None | The author’s own Bond 1 |
| Honourable Conduct, Man of the Hour | Chivalry 1, Gallantry 1, capped | None |

These are independent interpretations.

Reputation does not establish Relationship reciprocity, weakening, hostility, allegiance or personal sentiment. A high Reputation stage does not imply a particular Relationship standing.

The Relationship system retains its own progression, directionality, context, caps and qualification authority. Preserve the approved Relationship foundations until superseded by explicit owner-approved Relationship policy.

---

## 18. War Room integration

Qualified War Room gameplay can contribute eligible deeds under the same career-track rules. One standalone challenge counts as one equivalent Event occasion wherever an allowance applies. A series does not create multiple Battle or allowance occasions. Use the shared versioned Balance & Customisation configuration without altering evidence admission or revelation.

Initial V1 Reputation does not automatically grant competitive advantages, military handicaps, Gold bonuses, Season Points, access restrictions, challenge eligibility, trophies or formal recognition.

Future Reputation-qualified opportunities require explicit approval through the War Room design.

Do not introduce a new War Room currency through Reputation.

---

## 19. Implementation boundaries

Reuse and extend existing foundations rather than redesigning surrounding systems.

| System | Required treatment |
|---|---|
| Personality | No scoring or behavioural changes |
| Statistics | Targeted source qualification and contextual derivation only |
| Power Rating | Read existing historical classifications |
| Gold | Read independent service and handicap authority |
| Round Table | Read existing consent and participation authority |
| Reckoning | Read accepted attribution and corrections |
| Council | Read sealed honours and voices; never a grievance |
| Historical social evaluator | Configure permanent Reputation accumulation and approved qualification rules |
| Relationships | Consume shared evidence independently |
| Chronicle | Consume eligible historical deeds and milestones |
| War Room | Present and use Reputation only under approved policy |

Do not require a new replay simulation engine, continuous army or economic state reconstruction, new competitive rating calculations, separate scoring models for every civilization, additional post-Battle surveys, new reward currencies, replacement Distinction catalogues or a second independent historical progression engine.

Unsupported source routes may remain unavailable without blocking unrelated supported Reputation functionality.

Product qualification should be broad enough for genuine V1 testing, without weakening source authority or inventing evidence.

The Organiser determines technical architecture after consolidating the complete Living History specifications.

---

## 20. Calibration and acceptance

### 20.1 Approved policy versus outstanding source qualification

The six families, the two universal honours (§11.5), three independent permanent tracks, 1/2/3 contribution grades, stage thresholds, caps, Event interaction rules and presentation/revelation direction are owner-approved V1 product policy.

The numbers in section 12 are approved initial calibration, not evidence of measured frequency or authorization to activate runtime scoring. The proposed source-method windows in section 10 are candidate calibration only.

| Route | Implementation/source readiness |
|---|---|
| G1 — Voluntary challenge and underdog result | Combine existing Event, frozen relative-strength and participation/result authority; verify exact source bindings |
| G1 — Handicap | Inactive until voluntary agreement and actual applied handicap can be reliably established |
| G2 — Challenged offense | Existing narrow bounded-inference method; preserve its reviewed minimums and applicability |
| G2 — Broader engagement/defender counterplay | Validate new source routes against genuine positive and nearby negative recordings |
| C1 — Substantive economic pressure | Existing raid/pressure/placement ingredients; broader Cruelty admission requires validation |
| C2 — Prior vulnerability | Validate ordered, attributable prior-pressure contexts; no guessed army strength |
| CH1 — Protective intervention | Existing narrow defensive-assist method; broader reinforcement and FFA support require validation |
| CH2 — Mercenary service | Reuse existing consent, eligibility and completion authority; verify actual source bindings |
| CH2 — Tribute/repair/material delivery | Deferred where completion/benefit cannot be established |
| Council honours and voices | Honourable Conduct and Man of the Hour need only a sealed declaration; Worthy Adversary and Faithful Companion need the recorded G2 or CH1 they raise |
| War Room contests | The Upset and Against the Odds need the played contest, its frozen strength class or applied handicap |
| Reckoning corroboration | Reuse qualified attribution; independently establish connection to the qualifying deed |

This is a product/source-readiness distinction, not a certification of current hosted implementation or activation. Previously proposed pilot values or synthetic fixtures do not establish source admission or official grants.

The existing narrow source methods include challenged raid/engagement with independently established prior pressure, and exact beneficiary-specific defensive assistance with independently established prior third-party threat. Preserve their existing source-method minimums; do not infer broader source support from their presence.

### 20.2 Behavioural acceptance

Verify representative positive and negative cases for all available families. Confirm that:

- A losing underdog earns Gallantry through a genuinely qualifying contest.
- An ordinary victory produces no automatic Reputation.
- Meaningful active resistance can qualify independently of offensive aggression.
- Passive survival produces no automatic Gallantry.
- Substantive economic pressure can earn ordinary Cruelty; ordinary aggression does not automatically do so.
- Independently established vulnerability can increase significance.
- Routine team participation does not award Chivalry.
- Beneficiary-specific intervention can earn Chivalry without a confirmed successful rescue.
- Completed authorized Mercenary service earns one Chivalry contribution; uncompleted service earns nothing.
- Reckoning elimination alone earns no Reputation.
- A grievance changes no Reputation; Honourable Conduct and Man of the Hour stop at 1 per recipient per Event and 6 per career each.
- A voice moves a recorded deed at most one grade and creates none.
- Overlapping detectors do not multiply same-track contributions.
- Alternative recording perspectives and retries do not duplicate progression.
- Multi-Game Battles share their Battle allowance.
- Battle and Event caps operate independently for each track.
- All three tracks may progress simultaneously.
- Reputation persists across Seasons.
- Stage V does not stop underlying accumulation.
- Missing evidence remains distinguishable from measured non-qualification.
- Source corrections deterministically rebuild affected history.
- Exact units, next-stage progress and detailed evidence never leak; other Retainers see only the summary insignia.

### 20.3 Genuine gameplay calibration

Evaluate frequency of qualifying deeds, distribution of ordinary/significant/exceptional grades, progression per Retainer and Event, differences between gameplay styles and formats, frequency of capped contributions, false positives and missed meaningful deeds, and whether Retainers recognise their developing reputations.

Actual deed frequencies have not yet been measured. Initial balancing estimates are hypothetical.

The calibration is intentionally adjustable. Routine implementation decisions and source-method refinements do not require reopening the approved product design. Material changes to Reputation meaning, progression philosophy, recognised stages or integration boundaries require separate owner approval.

### 20.4 Deferred features and bounded implementation clarifications

Explicitly deferred or source-gated:

- Continuous army/economy reconstruction and new replay simulation capability.
- Tribute/repair-based material assistance without verified completion.
- Unqualified handicap application, effective FFA Diplomacy alignment and exceptional proof routes.
- New questionnaires, Reputation currencies, automatic honours or gameplay bonuses.
- Additional recognised stages beyond Stage V.

The Organiser should resolve exact source method/policy versions, method-specific materiality and time-window calibration, exact Event authority bindings, overlapping challenge/episode lineage and deterministic allowance handling, and coordinated revelation/access integration without reopening the approved product concept.

Preserve reviewed source admission, authentic positive and nearby negative evidence, corrections, privacy and separate runtime authorization gates. A wider product qualification policy is not permission to fabricate or publish unsupported evidence.

---

## 21. Sources and detailed contracts

Consult and preserve applicable accepted safeguards from:

- [Core Identity](00-core-identity.md)
- [Warmup & Round Table](03-warmup-round-table.md)
- [Main Event, Main Battle & The Imperial Verdict](04-main-event-reckoning.md)
- [Gold Economy](05-gold-economy.md)
- [Power Rating](06-power-rating.md)
- [Statistics](07-statistics.md)
- [Personality & Earned Identity](08-personality.md)
- [Source Index](../SOURCE-INDEX.md), particularly S00, S08, S11 and S12.
- [Ordinary inference amendment](../../architecture/social-v1-inference-amendment.md)
- [Three military social families](../../architecture/fixed-alignment-military-social-families-v1.md)
- [Integrated semantic decisions](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/AOF-V1-INTEGRATED-SEMANTIC-DECISIONS-2026-10-28.md)
- [Shared social V1 contract](../../../contracts/social-v1/)
- [Existing source-grade methods](../../../replay-tools/social_v1_source_grades.py)
- [Historical evaluator PR #139](https://github.com/Mathias-ao/League-of-Friends/pull/139)
- [Private pilot calibration PR #166](https://github.com/Mathias-ao/League-of-Friends/pull/166)
- [Source qualification PR #291](https://github.com/Mathias-ao/League-of-Friends/pull/291)
- [Central acceptance issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218)

Repository: Mathias-ao/League-of-Friends.

Earlier conflicting Reputation thresholds, regression proposals, deed catalogues and numerical pilot configurations are superseded. Preserve accepted safety and canonical evidence mechanisms while replacing superseded product semantics through an explicitly versioned policy.

---

## 21a. Council V2 trial (17 December 2026)

The trial matrix is history. §11.5 replaces its values, including its four-unit recognition limit (now 6 for each universal honour). [Trial record](../../council-v2.md).

## 22. Final approved concept

A Retainer develops three independent forms of permanent career renown through six meaningful deed families: Gallantry through challenging competition and resistance; Cruelty through ruthless pressure and exploitation of independently established vulnerability; Chivalry through protection and meaningful service.

The Round Table establishes voluntary choices, the battlefield establishes conduct in context, and FFA elimination testimony supplies qualified outcome corroboration. The same genuine history may independently inform Relationships and Chronicle without duplicating qualification or progression.

Recognition is visible to every Retainer as it develops, and is celebrated in the authorized War Room experience. Five recognised stages provide long-term identity while underlying valid career deeds continue accumulating.

The system rewards genuine history, not competitive superiority, artificial grinding or arbitrary moral judgement.
