# 08 — Age of Friends: Personality & Earned Identity
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product design  
**Date:** 5 December 2026  
**Edition:** 1.0 — current edition, 19 December 2026
**Scope:** Personality, military and economic identity progression, portrait selection, Player profile presentation and revelation  

This specification supersedes the earlier Personality preservation draft and conflicting Personality product proposals. Existing accepted evidence, source authority, correction and runtime safeguards remain in force. Numerical parameters below are approved initial V1 calibration, subject to genuine gameplay validation. Since the owner's 19 December 2026 vision update in [00](00-core-identity.md), Personality profile summaries are no longer veiled (§19).

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

Personality describes how a Retainer tends to play Age of Empires II: Definitive Edition.

Earned identities represent military and economic traditions that a Retainer has genuinely practised throughout their history within the Empire.

The system should make Retainers recognisable as individual characters through authentic gameplay rather than questionnaires, arbitrary class selection, competitive ranking or generic experience points.

The principal measure of success is whether an ordinary player recognises themselves in their developing Personality and earned identity.

Personality is descriptive, not competitive or moral. Neither endpoint of a dimension is inherently superior.

The system must accommodate ordinary recreational players, varying skill levels, different civilizations, changing strategies and the natural evolution of player behaviour.

The V1 objective is a credible, enjoyable and practical system, not theoretically perfect behavioural classification.

---

## 2. System boundaries

| System | Purpose |
|---|---|
| Personality | Recurring strategic and behavioural gameplay tendencies |
| Earned identity | Sustained military and economic traditions |
| Reputation | Recognition arising from qualifying deeds and conduct |
| Relationships | Meaningful history between individual Retainers |
| Chronicle | Authored historical interpretation of genuine gameplay |
| Recognition | Independently earned Distinctions, High Distinctions, trophies and epithets |
| Statistics | Measured gameplay evidence |
| Power Rating | Competitive strength |
| Gold | Economic rewards and purchasing power |
| Season Points | Campaign competition |

Personality and identity progression may reuse Statistics evidence shared with other systems, but qualification and interpretation remain independent.

Personality does not derive directly from victory, Power Rating, Season Points, Gold, Reputation, Relationships or recognition.

### Superseded designs

The following Personality dimensions are removed:

- Guerrilla ↔ Frontline Fighter.
- Devious ↔ Honourable.

Guerrilla and frontline warfare overlap with other battlefield tendencies and do not require independent Personality measurement.

Devious–Honourable introduces unnecessary overlap with Reputation and risks turning Personality into a moral assessment.

Preserve useful underlying Statistics and Event evidence. Round Table challenges, handicap decisions, Mercenary service and Reckoning decisions may be considered by the Reputation and Relationship design processes, subject to their own qualification policies.

Do not implement Event-driven Personality scoring.

---

## 3. Final Personality dimensions

Four independent dimensions constitute Personality V1.

| Left endpoint | Right endpoint | Meaning |
|---|---|---|
| Prosperous | Militarist | Economic development versus military investment priorities |
| Cautious | Daring | Secure versus forward strategic commitments |
| Traditionalist | Innovator | Familiar versus varied and changing military approaches |
| Settler | Expansionist | Concentrated versus geographically distributed economic development |

All four dimensions use an internal 0–100 scale.

Zero represents the left endpoint and 100 the right endpoint.

Each dimension develops independently. Mixed and apparently contrasting combinations are legitimate.

Examples:

- A Prosperous Expansionist develops economic capacity across multiple territories.
- A Prosperous Settler concentrates economic development within an established domain.
- A Cautious Militarist prioritises military strength while retaining secure infrastructure.
- A Daring Traditionalist repeatedly commits forward using familiar military strategies.

Personality describes observed choices, not their success or the player's presumed intentions.

---

## 4. Shared evidence and measurement principles

### 4.1 Canonical evidence

The normal independent sample unit is the canonical Battle.

A Battle may contain multiple Games. A recording represents one Game. Duplicate recordings, alternative perspectives, retries and corrected sources must not manufacture additional independent samples.

Evidence must derive from:

- Genuine authoritative recordings.
- Verified Retainer and recording-slot mappings.
- Current accepted Battle and Game identities.
- Qualified Statistics projections.
- Appropriate recording build and entity catalogue applicability.
- Sufficient observation coverage.
- Valid canonical chronology and Event admission.

Preserve existing source qualification, access controls, authority revisions and correction protections, particularly those established by PR #260 and subsequent integration work.

### 4.2 Evidence semantics

Recorded unit requests are not necessarily completed unit production.

Building placement commands are not necessarily completed construction.

Military commands do not independently prove successful movement, combat, damage or strategic intention.

Personality and earned identity may legitimately use qualified requests and attempted commitments because these systems describe player choices.

They must not misrepresent those choices as confirmed gameplay outcomes.

### 4.3 Missing evidence

Missing, incomplete, unverified or incompatible evidence must not become zero, a neutral midpoint or evidence of the opposite tendency.

Each dimension and identity tradition qualifies independently.

Insufficient evidence produces Developing, Pending or Context-limited status as appropriate.

A genuine measured zero is valid only where the relevant opportunity and evidence coverage are established.

### 4.4 Corrections

Source replacement, withdrawal, disputed results, player remapping, corrected chronology and other authoritative revisions must trigger deterministic recalculation or retraction of affected evidence.

Do not preserve invalid entitlements merely because they were previously displayed.

### 4.5 Updates to AoF (owner, 24 December 2026)

What a Game earned always stays when AoF is updated. This covers Relationships, Reputation, Personality and identity marks.

- **A release never hides, shifts or recalculates it.** An improvement applies to new Games only, so one history may join Games read by different versions.
- **Only approved versions count.** The owner approves each version of the recording reader. A Game read by an unapproved one stays Pending.
- **Corrections still apply** (§4.4). A corrected, disputed or withdrawn earlier Game is judged again by the method it was judged by before.
- **Recalculating chosen Games** is a separate owner decision.

Statistics follow their own rule: old and new measurements are never averaged or compared ([07](07-statistics.md#what-counts-as-requested-owner-24-december-2026)).

---

The numbers in use today are in [personality.json](../../../functions/config/personality.json) ([guide](../../design/personality.md)). Sections 5–16 are the approved design.

## 5. Prosperous ↔ Militarist

### 5.1 Meaning

Measures whether a Retainer prioritises economic development or military resource commitment.

It is not a measure of economic success, army strength, military effectiveness or victory.

The timing of military investment is important. A Retainer who develops a substantial economy before producing a large army should not automatically become Militarist.

### 5.2 Primary measurements

| Component | Weight |
|---|---:|
| Military commitment share during the first 20 in-game minutes | 70% |
| Military commitment share throughout the complete Game | 30% |

For each observation window:

`Military share = classified military resource commitments / total classified resource commitments`

Use the existing verified resource commitment accounting, including recorded request quantities.

Numerator and denominator must refer to the same observation period and applicable accounting taxonomy.

### 5.3 Normalization

| Military share | Early-window score | Whole-Game score |
|---:|---:|---:|
| 10% or less | 0 | 0 |
| 20% | 25 | 20 |
| 30% | 50 | 40 |
| 40% | 75 | 60 |
| 50% | 100 | 80 |
| 60% or more | 100 | 100 |

Interpolate linearly between anchors and clamp to 0–100.

Equivalent formulas, using shares expressed as fractions:

`Early score = clamp(100 × (early share − 0.10) / 0.40, 0, 100)`

`Whole score = clamp(100 × (whole share − 0.10) / 0.50, 0, 100)`

`Game score = 0.70 × early score + 0.30 × whole score`

### 5.4 Qualification

Require:

- At least 20 in-game minutes of qualified observation.
- Complete applicable Game observation.
- Positive and reconciled denominators for both windows.
- Verified producing processor, cost catalogue, actual catalogue selection and relevant request-cost coverage.
- No unresolved unknown costs or invalid quantities affecting the calculation.

Preserve the exact cost-attestation safeguards identified in PR #260.

Zero unpriced-command counters alone do not prove complete cost coverage.

Military expenditure undertaken in defence still contributes to Militarist. The dimension describes investment priorities, not necessarily offensive aggression.

Games ending before 20 minutes remain unavailable for this measurement until separate short-Game calibration is approved.

### 5.5 Statistics changes

Extend existing resource commitment Statistics to support the first 20-minute window.

Reuse the established whole-Game projection and cost-accounting infrastructure.

Economic investment timing, additional Town Centres and offensive commands may support interpretation and calibration, but do not add further weighted components in V1.

---

## 6. Cautious ↔ Daring

### 6.1 Meaning

Measures preference for secure home strategic positions versus forward strategic commitments.

The V1 measurement is geographical commitment posture, not a comprehensive psychological assessment of risk tolerance.

### 6.2 Formula

`Game score = min(100, 400 × forward placements / (home placements + forward placements))`

A quarter of strategic placements forward is therefore fully Daring (owner, 22 December 2026). On a plain share, all 18 players in the genuine 1v1 recordings looked Cautious.

Use the existing reviewed spatial classification.

Exclude mid-map and ambiguous placements from both numerator and denominator.

### 6.3 Strategic building taxonomy

Include:

- Castles.
- Every tower, Bombard Towers included, but not Outposts, which only watch.
- Barracks.
- Archery Ranges.
- Stables.
- Siege Workshops.
- Monasteries.
- Civilization-specific equivalents: Kreposts, Donjons and Fortified Churches.

Exclude:

- Houses and Farms.
- Walls and Gates.
- Town Centres.
- Every other known building, such as economic buildings, Fish Traps, Settlements and Mule Carts.

An excluded building is ignored. Only one the catalogue does not know leaves the scale Pending.

Exact entity IDs must come from the applicable verified building catalogue.

### 6.4 Qualification

Require:

- At least four unique classified strategic placements.
- Verified starting Town Centre and home anchor.
- Qualified map and starting context.
- Valid source-linked placement evidence.
- Deduplicated observations.
- Reviewed strategic building taxonomy.

Do not infer perceived danger, completed construction or actual military exposure.

Do not introduce a second movement or combat reconstruction system.

### 6.5 Statistics changes

Reuse the existing building-sector evidence and approved practical measurement.

Review and finalize the building taxonomy.

Military command posture may support E2E validation but does not independently influence this V1 score.

---

## 7. Traditionalist ↔ Innovator

### 7.1 Meaning

Measures preference for familiar military approaches versus varied and changing military commitments.

It does not measure strategic intelligence, successful adaptation or competitive skill.

An unsuccessful experiment may still express Innovator tendencies.

### 7.2 Measurement A — Military-family diversity

Weight: 60%.

Use normalized Shannon entropy:

`D = −sum(pᵢ × ln(pᵢ)) / ln(K)`

Where:

- `pᵢ` is the share of qualified military requests belonging to family i.
- `K` is the number of genuinely available eligible military families.
- Zero-share terms contribute zero.

Use reconciled positive request quantities.

The opportunity denominator includes genuinely available but unchosen alternatives.

### 7.3 Personality family taxonomy

Initial functional families:

- Infantry.
- Foot archers.
- Melee cavalry.
- Mounted ranged units.
- Siege.
- Monks.
- Gunpowder.
- Naval military, where separately qualified.

Map civilization-specific units and replacements consistently.

This taxonomy serves Personality diversity measurement and is not required to be identical to the eleven earned identity traditions.

### 7.4 Measurement B — Composition changes

Weight: 40%.

Divide the Game into consecutive ten-minute intervals of in-game time.

Each eligible interval requires:

- At least ten qualified positive military requests by quantity.
- At least two available military families.
- Sufficient reconciled observation.
- A verified military opportunity set.

Compare adjacent eligible intervals with compatible opportunity sets.

Do not treat age advancement or the unlocking of a new technology by itself as innovation.

For each eligible comparison:

`T = 0.5 × sum(abs(pᵢ,new − pᵢ,old))`

Calculate the median of qualified transition values.

`V = min(1, 2 × median(T))`

The final Game score is:

`Game score = 100 × (0.60 × D + 0.40 × V)`

### 7.5 Qualification

Require:

- At least 30 qualified military requests across the Game.
- At least two genuinely available military families.
- Reconciled quantities and complete applicable classification.
- At least one qualified adjacent interval comparison.

If the diversity component is available but transition evidence is missing, retain the available information as Statistics rather than silently reallocating its weight.

Automatically assigned civilizations do not independently provide Innovator evidence.

Longitudinal opening-strategy comparison is deferred.

### 7.6 Statistics changes

Reuse existing military-family composition and opportunity classification.

Extend the existing projection with time-windowed family quantities and compatible opportunity context.

---

## 8. Settler ↔ Expansionist

### 8.1 Meaning

Measures concentrated versus geographically distributed economic development.

It does not measure total economic size, number of villagers, population, territory controlled or economic success.

### 8.2 Formula

`Game score = 100 × remote economic sites / (home economic sites + remote economic sites)`

Use distinct economic placement clusters on both sides.

This replaces the asymmetric previous formula comparing remote clusters against individual home placements.

Reuse the established spatial clustering and home-radius framework rather than introduce arbitrary new distances.

The original home settlement counts as one home site once qualifying economic development is observed there.

### 8.3 Eligible economic placements

Include:

- Town Centres.
- Mills.
- Lumber Camps.
- Mining Camps.
- Markets.
- Equivalent qualifying economic infrastructure.

Docks qualify only within separately reviewed naval or hybrid contexts.

Exclude Houses, military structures, Walls and isolated defensive structures.

Farms may support settlement interpretation but do not individually create additional economic sites.

A remote site requires source-linked eligible economic placement evidence.

Repeated placement commands at the same site must not manufacture additional sites.

### 8.4 Qualification

Require:

- At least six unique eligible economic placements.
- Verified starting Town Centre and spatial context.
- Validated distinct site membership.
- Qualified economic opportunity.

Do not interpret an uncertain forced relocation as voluntary expansion.

Nomad starts have no such anchor, so they leave this scale out ([Settings](#settings)).

### 8.5 Statistics changes

Reuse existing expansion-zone analysis.

Extend clustering to home economic sites using compatible semantics.

---

## 9. Context and normalization

The eventual target is one coherent Personality per Retainer, not a separate Personality for every map or civilization.

Evidence from different contexts may be combined only when their normalized measurements are meaningfully compatible.

| Context | V1 treatment |
|---|---|
| Standard land 1v1 | Initial full qualification target |
| Official maps, open or closed | All count together ([02](02-events.md#supported-game-settings)). A map may steer style a little, as a civilization does |
| Fixed-team Battles | Extend after role and spatial qualification |
| FFA | Extend after appropriate context qualification |
| FFA Diplomacy | Require relevant authoritative dynamic relationship evidence |
| Water maps and starts without a Town Center | Per measure, under [Settings](#settings) below. Mixed maps count in full |
| Custom scenarios | Excluded ([02](02-events.md#supported-game-settings)) |
| Ranked or unranked lobby | Never a condition; league Games are played in private lobbies |
| Changed start, treaty or larger population | Per measure, under [Settings](#settings) below |
| Paid handicap Battles | Qualify only where measurement context remains comparable |

### Settings
Owner decisions, 23 December 2026, for the settings in [02](02-events.md#supported-game-settings), whose one rule for every map also governs Personality.

| Setting in the played Game | Prosperous–Militarist | Cautious–Daring | Traditionalist–Innovator | Settler–Expansionist | Identity progress |
|---|---|---|---|---|---|
| Later start, extra resources, Town Centers or Villagers, or starting military buildings | Left out | Counts | Counts | Counts | Left out |
| No starting Town Center | Left out | Left out | Counts | Left out | Left out |
| Water map, as defined in 02 | Counts | Left out | Counts | Left out | Left out |
| A warship or Transport Ship was requested | Counts | Counts | Left out | Counts | Left out, except Economy when the first ship came after 30:00 |
| Treaty | Left out | Left out | Counts | Left out | Left out |
| Population above 200 | Counts | Counts | Counts | Counts | Left out |
| Custom scenario, modded map, data mod or cheats | Left out | Left out | Left out | Left out | Left out |

- **Effects add up.** A measure counts only if no played setting leaves it out. Left out means as in 02: never zero, and no spill-over to the Battle's other Games.
- **Pending:** an unreadable setting holds the measures it affects, and an unreadable start holds them all. Settings that 02 does not list hold every measure.
- **Every other requirement still applies,** such as one verified starting Town Center for placements.
- **Locked or unlocked teams** make no difference in a 1v1.
- **Every official map counts together** for one Personality (owner, 23 December 2026). [02](02-events.md#supported-game-settings) says what an official map is.
- **Placements need a verified home,** so a water map or a start without a Town Center leaves out Cautious–Daring and Settler–Expansionist.
- **Ships** have no place yet among the military families and traditions, so they cannot be measured there. Fishing Ships and Trade Cogs are economy and leave nothing out.
- **All civilizations count together** for one Personality. The civilization must still be known, and still decides what was available within each Game. Accepted trade-off: some civilizations steer players towards a style, so a result partly reflects the civilization.

Account for civilization opportunities, starting conditions, map type, duration and evidence coverage.

Do not assume that Statistics availability automatically establishes Personality comparability.

The current practical Personality policy is more restrictive than the general Statistics system. Expanded format support must preserve source-specific qualification rather than bypass it.

The approved numerical anchors are initial calibration values. Additional context-specific adjustments require genuine gameplay review.

---

## 10. Longitudinal Personality progression

Preserve the existing approved PR #260 aggregation framework.

### 10.1 Battle aggregation

A canonical Battle contributes one independent measurement per qualified dimension.

For a Battle containing multiple required Games:

`Battle score = arithmetic mean of qualified required Game scores`

Preserve the existing complete required-Game evidence gates. Missing required evidence must not silently become zero or disappear from the averaging denominator.

### 10.2 Lifetime and recent influence

`Personality = 0.75 × career median + 0.25 × recent median`

The recent median uses the three most recent comparable qualified Battles in authoritative chronological order.

Retain full internal precision. Round only for authorized presentation.

The career component provides stability. The recent component allows legitimate evolution.

Personality does not decay simply because a Retainer stops playing.

### 10.3 Evidence maturity and minimum numeric disclosure (owner, 23–26 December 2026)

| Qualified comparable canonical Battles | Evidence maturity |
|---:|---|
| 0–1 | Developing |
| 2–4 | Early tendency |
| 5–11 | Emerging personality |
| 12–24 | Established personality |
| 25 or more | Mature personality |

These are evidence-quantity descriptors, not Distinction ranks or a rating of certainty. A Retainer starts with no inferred midpoint. Preserve the baseline requirements of at least **three accepted original Games and three complete canonical Battles**. For **each numerical Personality axis**, additionally require **at least three qualified comparable canonical Battles on that axis** before showing its score, slider position, left/right descriptor or any derived numerical tendency to *any* player, including the owner. This is a more conservative presentation gate than the former two-comparable-Battle minimum; it does not alter source admission, the underlying measurements, their stored values or other dimensions' qualification.

A profile may show a quiet neutral **Developing** or **Context-limited** state for an unavailable axis, without numeric position, direction or declaration-derived hints; other qualified axes can appear independently. Do not convert a missing or invalid measurement into zero or fifty. This evidence gate is separate from the Grand Opening: an eligible Personality summary may be visible to authenticated league members **before or after** it, under the existing disclosure authority. A source correction that lowers qualification below the gate removes the previously published numeric value from *every* authorized reader, page and cache.

### 10.4 Tendency bands

| Score | Interpretation |
|---:|---|
| 0 to below 20 | Strong left tendency |
| 20 to below 40 | Leaning left |
| 40–60 inclusive | Mixed |
| Above 60 to 80 inclusive | Leaning right |
| Above 80 to 100 | Strong right tendency |

After at least five qualified samples, an interquartile range of at least 40 points adds a Variable descriptor.

This distinguishes consistent mixed tendencies from alternating strategic extremes.

Insufficient evidence must never produce an invented midpoint.

---

### 10.5 First Inscription V3: small declared prior and later comparison

The original First Inscription is **declared** identity, stored privately as a dated historical record; it is not replay evidence. Its ten-question V3 catalogue, version handling and protected literature belong to [11 §3](11-chronicle.md#3-first-inscription-and-admission). The owner-approved V3 declaration influences only the **eligible published Personality projection**. The measured result and its career/recent history remain genuine gameplay-only and must always be retrievable internally without the declaration. A V1/V2 inscription has **no numerical prior**, and no member is re-questioned or retroactively assigned an invented answer.

**Initial calibration, subject to owner E2E and genuine Battle review:**

- For each axis, two separate V3 answers are mapped **server-side**. Within Q1–Q3 and Q5–Q8, A/B/C/D map respectively to **10 / 35 / 65 / 90** on that assigned 0–100 axis. The Q4 order is reversed: A/B/C/D map to **90 / 65 / 35 / 10** on Cautious–Daring. An answer U means **unsettled**, not a midpoint; Q9 and Q10 never affect scores.
- Let m be the number of settled answers for that axis (0, 1 or 2). For m greater than zero, D is the arithmetic mean of their anchor values. If m=0, D is **absent**, not 50.
- Let n be the number of independently qualified **comparable canonical Battles for the axis**, preserving one Battle per unit and all required Game evidence gates. Let G be the existing gameplay-only score from §10.2: 0.75 × career median + 0.25 × recent-three median. Do not recompute or store G from the declaration.
- Only if §10.3's full presentation gate is met, compute **published score P = clamp(G + w × (D − G), 0, 100)**, where **w = 0.10 × max(0, min(1, (10 − n) / 7)) × (m / 2)**. For m=0, P=G. Preserve full precision until final presentation.
- At n=3 with both answers settled, the declared contribution is at most 10% of the difference from G; at n=5 it is about 7.14%, n=7 about 4.29%, and **n≥10 gives exactly P=G**. With one settled answer, halve those maxima. The declaration never counts as a Battle, cannot unlock a missing score and never changes sample status, qualification or maturity.
- Derive the public tendency band and value from **P after qualification**; derive evidence maturity, variability and all internal source diagnostics from **G and actual qualified Battles** only. Store/version the bounded mapping and numeric parameters with the Personality configuration in **functions/config/personality.json**, following the approved configuration fingerprint and independent-review workflow. The client must not calculate or receive D, m, raw self-declared answers or w. Source corrections and configuration changes rebuild P deterministically through existing league-meaning/read-model pathways; they never rewrite the sealed First Leaf.
- Do not use this prior for earned identity, Reputation, Relationships, ratings, Gold, Season Points, awards, War Room eligibility or any other progression. Do not mark the published slider as directly measured without preserving the distinction in the owner's private interpretation.

**Private Chronicle comparison** (not a public Personality label or a hidden challenge): it is permissible only when **n≥5**, the original declared axis has an unambiguous leaning (**D≤35 or D≥65**), the gameplay-only G is unambiguously to one side (**G≤35 or G≥65**), and there is no Variable descriptor (**interquartile range below 40**). Consistent means both lie on the same side, challenged means opposite sides; anything mixed, unsettled, unavailable, context-limited or variable is **not established**, and generates no retrospective claim. Use **G, never P**, to avoid mechanically confirming a Retainer's own words. This axis-level comparison does not imply a specific raid, courage, motive or other unmeasured behaviour. In particular, §6 measures forward strategic **building** commitments rather than direct attacks; Q4 is only indirectly comparable. Follow [11 §3.4](11-chronicle.md#34-what-later-battles-canand-cannot-test) and [11 §4.2](11-chronicle.md#42-claim-discipline).

For **evolution** over time, do not infer a change from one anomalous Battle. Where the source supports it, compare two **non-overlapping, chronologically ordered windows of at least three qualified comparable Battles** each, using their median scores and requiring clearly opposed polarities as above. The later private Chronicle note must cite the real qualifying window/date through server provenance, be stable under replay/corrections and not be appended repeatedly for the same crossing. The original inscription is never revised. No forced automatic narrative is required when the evidence is inconclusive.

---

## 11. Earned identity system

### 11.1 Purpose

Every Retainer begins with the neutral Retainer identity.

Through genuine gameplay, Retainers gradually earn identities reflecting their sustained use of military and economic traditions.

Identity progression is independent of the four Personality scores.

A Paladin may be Prosperous or Militarist, Cautious or Daring.

Identity progression is cumulative across Seasons and does not depend on winning Battles.

### 11.2 Traditions

Eleven independent traditions, each containing three successive identities.

| Tradition | Tier I | Tier II | Tier III |
|---|---|---|---|
| Gold Cavalry | Knight | Cavalier | Paladin |
| Gold Mounted Archers | Horse Archer | Steppe Rider | Mangudai* |
| Elephants | Battle Elephant | War Elephant | Sovereign Elephant* |
| Camels | Camel Rider | Mamluk | Imperial Camel* |
| Infantry | Footman | Man-at-Arms | Vanguard |
| Archers | Bowman | Yeoman | Arbalestier |
| Levied Forces | Conscript | Levy | Warden |
| Unique Units | Specialist | Chosen | Paragon |
| Monks | Friar | Monk | Bishop |
| Siege | Sapper | Engineer | Artillerist |
| Economy | Settler | Guildsman | Tycoon |

Total: 33 earned identities plus the neutral Retainer.

*Final naming details remain subject to confirmation. The owner's original alternatives included Keshik, Mahout and Ghazi. Levied Forces is the proposed thematic name for the conventional AoE2 Trash Units category.

Naming does not affect progression mechanics.

### 11.3 Independent progression

Retainers develop all traditions automatically through qualified gameplay.

No initial class selection, mutually exclusive progression trees or manual allocation of experience.

Multiple traditions may progress during the same Battle.

---

## 12. Military tradition classification

Each military unit belongs to one primary functional identity tradition.

| Tradition | General classification |
|---|---|
| Gold Cavalry | Knight line, Steppe Lancers and qualifying gold-cost melee horse cavalry |
| Gold Mounted Archers | Cavalry Archers and qualifying mounted ranged horse units |
| Elephants | Military elephant units, including elephant archers |
| Camels | Camel-based military units |
| Infantry | Qualifying gold-cost melee infantry |
| Archers | Qualifying gold-cost foot ranged units, including Hand Cannoneers |
| Levied Forces | Spearman, Skirmisher and Scout Cavalry lines and qualifying equivalents |
| Monks | Religious conversion units and equivalents |
| Siege | Rams, Mangonels, Scorpions, Trebuchets, Bombard Cannons and equivalent siege units |
| Unique Units | Separately tagged civilization-specific unique units |

Siege Elephants belong primarily to Siege.

Functional classification takes precedence where necessary. Temporary resource discounts do not automatically change unit tradition.

Maintain one reviewed, versioned identity taxonomy applicable to the recording build.

A separate naval military tradition is deferred.

### 12.1 Unique Unit overlap

Unique Units is the deliberate overlapping tradition.

Mangudai may contribute to Gold Mounted Archers and Unique Units.

Samurai may contribute to Infantry and Unique Units.

War Elephants may contribute to Elephants and Unique Units.

The same unit must never be counted twice in the overall military commitment denominator.

Regional units do not qualify as civilization-specific Unique Units merely because their availability is restricted.

---

## 13. Balanced military commitment

Do not use raw lifetime unit totals as the progression mechanism.

Elephants, Monks and Siege units are ordinarily used in smaller quantities than conventional infantry or Levied Forces.

Balance traditions using individually calibrated reference quantities and normalized relative commitments.

### 13.1 Reference quantities

| Tradition | Meaningful quantity | Substantial quantity |
|---|---:|---:|
| Gold Cavalry | 10 | 20 |
| Gold Mounted Archers | 10 | 20 |
| Elephants | 4 | 8 |
| Camels | 10 | 20 |
| Infantry | 15 | 30 |
| Archers | 15 | 30 |
| Levied Forces | 30 | 60 |
| Unique Units | 5 | 10 |
| Monks | 3 | 6 |
| Siege | 4 | 8 |

Quantities refer to qualified positive unit requests.

They are progression-balancing parameters, not assertions of equivalent military strength or actual resource expenditure.

### 13.2 Relative commitment

For each primary military tradition:

`Normalized commitment = qualified quantity / substantial reference quantity`

`Relative commitment = tradition normalized commitment / total normalized military commitment`

The denominator uses mutually exclusive primary classifications.

For Unique Units, calculate the normalized commitment of tagged unique units using their respective primary tradition reference quantities.

Divide by the same nonduplicated military denominator.

### 13.3 Relative qualification thresholds

| Tradition | Minimum relative commitment | Strong focus |
|---|---:|---:|
| Gold Cavalry | 15% | 50% |
| Gold Mounted Archers | 15% | 50% |
| Elephants | 15% | 50% |
| Camels | 15% | 50% |
| Infantry | 15% | 50% |
| Archers | 15% | 50% |
| Levied Forces | 35% | 65% |
| Unique Units | 20% | 50% |
| Monks | 10% | 40% |
| Siege | 10% | 40% |

Higher Levied Forces requirements prevent routine supporting trash-unit production from automatically defining every Retainer.

Lower Monk and Siege requirements recognize meaningful supporting strategies.

### 13.4 Game progression formula

Evaluate full progression before half progression.

Award 1 mark when either condition holds:

- Substantial quantity and minimum relative commitment are reached.
- At least 75% of the substantial quantity, rounded upward to an integer, and the strong-focus threshold are reached.

Otherwise award 0.5 marks when both meaningful quantity and minimum relative commitment are reached.

Otherwise award zero where qualified opportunity and coverage establish a genuine nonqualifying observation.

Missing evidence is not zero.

Maximum contribution: one mark per tradition per Game.

### 13.5 Examples

Assume complete qualified evidence and no other military requests.

| Recorded composition | Result |
|---|---|
| 40 Knights, 60 Halberdiers, 4 Monks | Cavalry +1; Levied Forces +0; Monks +0.5 |
| 12 Battle Elephants, 35 Pikemen | Elephants +1; Levied Forces +0 |
| 8 Monks, 30 Archers, 20 Pikemen | Monks +1; Archers +1; Levied Forces +0 |
| 100 Halberdiers, 10 Archers | Levied Forces +1; Archers +0 |
| 8 Siege units, 45 gold-cost Infantry | Siege +1; Infantry +1 |

This system recognizes meaningful commitments without requiring expensive or supporting units to outnumber conventional units.

---

## 14. Economy identity progression

Economy represents substantial economic development rather than routine Villager production.

Every ordinary player trains Villagers. This must not automatically qualify every veteran Retainer as a Tycoon.

Two economic pathways contribute to the same Settler–Guildsman–Tycoon tradition:

1. Economic development through investment in workforce and productive capacity.
2. Economic consolidation through substantial economic development and relatively restrained conventional military investment.

### 14.1 Observation window

Use the first 30 in-game minutes.

Initial calibration applies to standard land Random Map Games with sufficient qualified observation.

### 14.2 Evidence

- Qualified Villager requests.
- Additional Town Centre placements.
- Unique eligible economic building placements.
- Normalized conventional military commitment during the same window.

Use the military reference quantities defined in Section 13.

Do not double-count Unique Units.

### 14.3 Initial qualification

| Requirement | Meaningful development | Substantial boom | Substantial consolidation |
|---|---:|---:|---:|
| Villager requests | 35 | 45 | 50 |
| Additional TC placements | At least 1, or 6 eligible economic placements | 2 | Not required |
| Total eligible economic placements | 4 | 4 | 6 |
| Maximum normalized military commitment | 1.25 | 1.25 | 0.50 |
| Award | 0.5 | 1 | 1 |

All conditions within a pathway must be met.

Evaluate substantial pathways first.

Maximum one Economy mark per Game.

Example:

48 Villager requests, two additional Town Centres, five eligible economic placements and normalized military commitment of 0.70 qualify for one Economy mark through substantial booming.

### 14.4 Eligible economic buildings

- Additional Town Centres.
- Mills.
- Lumber Camps.
- Mining Camps.
- Markets.
- Qualified civilization-specific equivalents.

Farms and Houses do not independently qualify.

Deduplicate repeated placement commands at the same location.

### 14.5 Defensive economic players

Towers and Castles do not directly award Economy progression.

They also do not count as conventional military unit requests.

Consequently, a Retainer may qualify through economic consolidation while developing substantial defensive infrastructure.

Do not award Economy progression simply for tower rushing or constructing Castles without substantial economic development.

Victory is irrelevant.

### 14.6 Deferred economic contexts

Fishing and trade-based economic development may later qualify through separately calibrated opportunities.

Do not automatically equate Fishing Ships, Trade Carts or Trade Cogs with Villagers.

---

## 15. Identity progression over time

### 15.1 Canonical Battle contribution

Each independent canonical Battle contributes at most one mark per tradition.

For multiple required Games, average their qualified Game contributions rather than summing them.

Example:

`(1 + 0.5 + 1) / 3 = 0.833333... marks`

Retain full internal precision.

Duplicate recordings never increase progression.

Incomplete required evidence holds the affected contribution pending qualification.

### 15.2 Lifetime unlock thresholds

| Tier | Required cumulative marks |
|---|---:|
| Tier I | 3 |
| Tier II | 10 |
| Tier III | 25 |

Approximate progression:

| Recurring commitment | Tier I | Tier II | Tier III |
|---|---:|---:|---:|
| Full progression per Battle | 3 Battles | 10 Battles | 25 Battles |
| Half progression per Battle | 6 Battles | 20 Battles | 50 Battles |
| Average 0.75 per Battle | 4 Battles | 14 Battles | 34 Battles |

These thresholds are common across traditions. Balance individual traditions through their quantity and relative commitment requirements.

### 15.3 Permanence

Earned identities:

- Persist across official Seasons.
- Remain available after changes in playstyle.
- Remain available when a higher tier is unlocked.
- Are not lost through ordinary inactivity or competitive defeat.

Authoritative evidence corrections may invalidate an entitlement that was not genuinely earned.

Identity selection provides no gameplay benefit.

Gold cannot directly purchase identity progression.

---

## 16. Current affinities

Lifetime identity progression records historical commitment. Current affinity describes recent behaviour.

Use the most recent eight canonical Battles as the common observation window.

For each tradition, calculate the mean qualified progression contribution within that window and express it as a percentage.

`Current affinity = 100 × mean(qualified recent Battle contributions)`

Include genuine measured zero where a tradition was available and evidence is complete.

Exclude unavailable opportunities and missing evidence from the interpretation.

Require at least three qualified recent Battle opportunities.

| Recent affinity | Interpretation |
|---:|---|
| 0 to below 12.5% | Dormant |
| 12.5 to below 37.5% | Occasional |
| 37.5 to below 62.5% | Practised |
| 62.5–100% | Favoured |

Favoured additionally requires meaningful use in at least two independent Battles.

A Retainer may have several favoured traditions.

Do not erase a historical identity when current affinity changes.

Example:

A long-standing Paladin begins using Infantry in recent Battles. Cavalry affinity gradually declines while Infantry affinity grows. The Retainer may earn new Infantry identities and choose to display one of them.

Paladin remains available.

The system may recommend an earned identity matching recent affinities but must never impose a change.

No time-based decay occurs merely because the Retainer takes a break.

---

## 17. Identity opportunity and format treatment

Identity progression requires genuine strategic choice and qualified unit or economic evidence.

| Circumstance | Treatment |
|---|---|
| Civilization lacks a unit family | No opportunity |
| Emperor restricts civilizations | No penalty |
| Civilization randomly assigned | Genuine subsequent unit choices may qualify |
| Early Battle conclusion | Meaningful military commitments may still qualify |
| Lost Battle | Normal progression |
| Long team or FFA Battle | Same maximum contribution |
| Ordinary Warmup | Eligible |
| Main Event | Eligible |
| Mercenary Battle | Eligible as a genuine independent Battle |
| Paid handicap Battle | Requires reviewed comparable conditions |
| Incomplete recording | Pending or unavailable |
| Pre-existing scenario armies | Excluded unless separately qualified |

Identity evidence can potentially support broader formats than spatial Personality measurements because it does not always require reconstructing opponent geography.

Nevertheless, expanded identity format support requires its own qualified evidence policy.

Do not automatically inherit numerical authorization from general Statistics availability.

---

## 18. Player profile and interaction

The pre-opening Players gallery is the primary home of earned identity and the Personality summary; after authorized opening, the Living War Room replaces that navigation destination and provides access to revealed Retainer profiles. Follow the [Retainer Identity & Living War Room creative companion](12a-retainer-war-room-creative.md).

Do not introduce a separate main navigation tab.

### 18.1 Principal profile elements

- Selected Retainer portrait and earned identity.
- Four independent, read-only Personality sliders, shown to authenticated Retainers **only after the genuine evidence gate for each axis** (§10.3); otherwise a neutral Developing or Context-limited state.
- Access to the identity collection.

The selected portrait, name and earned identity dominate the warm wood and aged-gold personal profile. Personality occupies approximately 40% of the combined Personality/Reputation composition and Reputation 60%, before and after the Grand Opening. Relationships are absent until their authorized revelation, including empty placeholders and progression teasers.

The eleven traditions do not need to occupy permanent space on the profile.

Reputation and Relationships retain their own independently designed presentation.

### 18.2 Personality sliders

Use thematic endpoint names.

The sliders are read-only representations of evidence-backed tendencies (with V3's temporary, bounded declared prior where eligible), not controls that allow players to alter their Personality. Their values remain concealed until §10.3's genuine-evidence gate.

Display insufficient or context-limited evidence honestly.

A dimension may provide a restrained explanation of the observed tendency, evidence maturity and evolution.

Do not turn the Player profile into a telemetry dashboard.

### 18.3 Identity collection

The Retainer may access their earned portrait identities and select any legitimately unlocked identity, including earlier tiers.

Present recent affinities and historical traditions in a way that supports discovery and individual expression.

Do not encourage grinding, compulsory completion or artificial unit production.

The selected portrait may accompany the Retainer elsewhere in AoF where their identity is represented.

Exact artwork and final visual integration belong to the subsequent implementation and UI design process.

### 18.4 Visual identity

Historical, medieval and martial.

Serious with restrained humour.

Avoid generic fantasy, conventional esports styling and unnecessary cosmetic complexity.

Personal equipment is deferred.

Distinctions, High Distinctions, trophies and epithets remain within the separate recognition collection under [14 — Recognition](14-achievements-awards-honours.md).

---

## 19. Visibility and the veil

Personality is no longer beneath the veil (the owner's 19 December 2026 vision update in [00](00-core-identity.md)). Relationships and the Chronicle remain veiled under their own specifications.

| Feature | Visibility |
|---|---|
| Neutral portrait | Available |
| Earned portrait identities | Gradually unlocked |
| Identity selection and earned identity collection | Available |
| Personality measurements | Develop continuously |
| Personality sliders (profile summary) | Visible to authenticated Retainers **only after each axis has sufficient genuine qualified Battles (§10.3)**; independent of the Grand Opening |
| Detailed Personality interpretation and evidence | Owner-private |

Retainers should experience tangible identity development before the War Room opens.

Conceal undiscovered identity requirements to discourage deliberate farming and preserve natural discovery.

Do not expose detailed private Personality evidence to other Retainers through portraits, notifications, APIs, cached data, derived summaries or alternative routes.

Portraits are independently earned from military and economic traditions and must not stand in for slider values.

The Grand Opening of the War Room ([12](12-war-room.md#3-grand-opening-and-permanent-access)) presents the Retainer's Personality within the ceremonial hall but is no longer what makes it visible. The First Inscription records declared identity and supplies no measured evidence or earned-identity credit. Only new V3 inscriptions provide the bounded temporary influence on the otherwise gameplay-only **published** Personality score (§10.5), after qualification. Independently eligible War Room warfare or Race evidence may qualify under the same applicable source and opportunity rules.

---

## 20. Statistics and implementation dependency requirements

Reuse existing AoF Statistics and Personality infrastructure wherever appropriate.

| Evidence or capability | Required treatment |
|---|---|
| Positive military queue quantities | Reuse |
| Individual unit IDs | Verify projection coverage |
| Military-family composition | Reuse and extend |
| Entity and civilization catalogues | Reuse with reviewed taxonomies |
| Whole-Game resource commitment | Reuse |
| First 20-minute resource commitment | Extend |
| Ten-minute military composition intervals | Extend |
| First 30-minute economic and military quantities | Extend |
| Villager requests | Verify and reuse where available |
| Strategic building placements | Reuse |
| Timestamped economic placements | Reuse or extend projection |
| Remote economic expansion clusters | Reuse |
| Distinct home economic clusters | Extend |
| Independent Battle aggregation | Reuse |
| Canonical source authority and chronology | Reuse |
| Correction and withdrawal safeguards | Preserve |
| Existing Personality evaluator | Adapt |
| Identity entitlement and selection | Required capability |
| Visibility of summaries versus private evidence | Integrate with shared authority |

Avoid commissioning an entirely new replay-analysis engine.

Do not require verified actual unit production, confirmed kills or exact resource costs for earned identity progression.

The Prosperous–Militarist dimension separately retains strict resource-cost evidence requirements.

Identity progression and Personality should consume consistent canonical Statistics evidence, without implementing unnecessary parallel recording processors.

The Organiser determines the technical architecture after consolidating the complete Living History specifications.

---

## 21. Calibration and acceptance

All newly proposed numerical values adopted in this specification are initial V1 calibration.

They may be refined following genuine E2E gameplay.

Use approximately 20–30 genuine Battles as an initial review corpus, expanding where rare traditions or context coverage require it.

Include different players, civilizations, strategies, durations and formats.

### 21.1 Personality acceptance

Confirm that:

- Early economic priorities distinguish Prosperous from Militarist.
- Forward strategic placements meaningfully influence Daring.
- Changing military compositions influence Innovator.
- Geographically distributed economic development influences Expansionist.
- Civilization and map circumstances do not produce misleading tendencies.
- Missing evidence never manufactures a midpoint.
- One unusual Battle does not erase established history.
- Sustained changes in playstyle influence recent Personality.

### 21.2 Identity acceptance

Confirm that:

- Cavalry-focused Retainers develop Cavalry identities.
- Elephant, Monk and Siege players progress at reasonable rates despite smaller quantities.
- Routine supporting Levied Forces do not automatically dominate identity progression.
- Economy progression distinguishes deliberate economic development from ordinary Villager recruitment.
- Mixed armies legitimately develop multiple traditions.
- Unique Unit overlap does not inflate the denominator.
- Long Battles cannot generate unlimited progression.
- Duplicate recordings do not accelerate unlocks.
- Multiple Games within one Battle do not manufacture independent progression.
- Previously earned identities survive changing playstyles.
- Current affinities reflect recent genuine gameplay.
- Source corrections deterministically recalculate affected entitlements.

### 21.3 Experience acceptance

Confirm that:

- A new Retainer starts with a neutral identity, no numerical Personality slider before the evidence gate and no archetype from the First Inscription.
- Earned portraits provide satisfying natural discovery.
- Players retain control over portrait selection.
- Personality and identity remain independent.
- Other Retainers can retrieve only the approved Personality summary, never the detailed private evidence.
- Player profile presentation leaves appropriate space for Reputation and Relationships.
- Progression does not incentivize routine gameplay manipulation.

---

## 22. Deferred features and implementation clarifications

### Explicitly deferred

- Personal equipment and modular cosmetic customization.
- Naval military identity tradition.
- Additional Personality dimensions.
- Event-driven Personality scoring.
- Advanced reconstruction of actual movement, combat and perceived risk.
- Longitudinal opening-strategy comparison.
- Separately calibrated fishing and trade economic progression.
- Short-Game and unusual-start Personality calibration.
- Gameplay bonuses associated with identity.

### Clarifications before final implementation freeze

The Organiser should resolve these bounded details without reopening the approved product concept:

1. Final names for selected identity tiers and the Levied Forces category.
2. Exact versioned unit and building taxonomies, including civilization-specific equivalents.
3. Verified per-unit, Villager and temporal projection availability.
4. Context-specific calibration for additional map families and formats.
5. Exact treatment of structurally unavailable traditions within multi-Game Battles, distinguishing unavailable opportunity from missing evidence and preserving the one-Battle cap.
6. Denominator treatment for military categories without a V1 identity path, particularly naval warfare. Do not silently omit material military commitments and thereby inflate other traditions.
7. Deterministic quartile convention and display-rounding details.
8. Shared cross-player visibility authority for summaries versus private evidence.

These are explicit qualification, calibration or integration details rather than authorization to invent additional gameplay systems.

---

## 23. Sources and detailed contracts

Consult and preserve applicable accepted safeguards from:

- [Core Identity](00-core-identity.md)
- [Statistics](07-statistics.md)
- [Source Index](../SOURCE-INDEX.md), particularly S00, S08, S10 and S11.
- [Original Worker 3 implementation and calibration proposal](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/implementation/player-personality-v1-worker3.md)
- [Personality evaluator](../../../functions/src/engines/personalityV1/personalityV1.ts)
- [Practical policy](../../../functions/src/engines/personalityV1/practicalPolicy.ts)
- [Practical policy resource](../../../functions/src/engines/personalityV1/practicalPolicyResource.ts)
- [PR #260](https://github.com/Mathias-ao/League-of-Friends/pull/260) and its owner-approved practical policy and source-attestation requirements.

Repository: Mathias-ao/League-of-Friends.

Earlier design documents and policy resources contain superseded Personality terminology and measurements.

Preserve accepted safety and canonical evidence mechanisms while replacing superseded product semantics through an explicitly versioned policy.

---

## 24. Final approved concept

A Retainer develops four independent Personality tendencies through genuine battlefield behaviour.

The same Retainer independently develops eleven military and economic traditions, unlocking up to 33 selectable portrait identities through sustained commitments.

Historical identities remain available while recent affinities evolve.

Earned portraits become available naturally, and the Personality summary is visible to every Retainer from the start.

Reputation, Relationships, Chronicle and recognition retain their distinct purposes.

The result should be an atmospheric, recognisable and evolving personal identity within Age of Friends.

The system rewards genuine history, not competitive superiority, artificial grinding or arbitrary class selection.
