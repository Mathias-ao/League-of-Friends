# 14 — Age of Friends: Commendations, Distinctions & Honours
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product design  
**Edition:** 1.5 — current edition, 19 December 2026 (Edition 1.4 opening mastery and hidden Three Schools, Edition 1.3 vocabulary retained)  
**Date:** 9 December 2026  
**Scope:** Commendations, Distinctions, personal bests, competitive records, High Distinctions, trophies, epithets, Chronicle merit evaluation, presentation and balancing; sobriquets deferred  

This specification consolidates the latest owner decisions and supersedes conflicting historical recognition proposals, including the former ten-honour catalogue freeze and the optional endorsement policy for exceptional military medals. The revised catalogue is frozen. Outstanding numerical calibration, source-method qualification and technical integration do not authorize catalogue expansion or changes to the established recognition philosophy. Existing accepted evidence, source authority, correction, access and runtime safeguards remain binding.

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

Recognition celebrates what Retainers accomplish, master and undertake throughout their AoF careers. It provides meaningful opportunities for every skill level while preserving the prestige of genuine expertise and extraordinary warfare.

Recognition emerges from genuine gameplay, not attendance, popularity or a secondary competitive rating. An experienced Retainer may possess numerous Distinctions without ever earning a military High Distinction. A developing Retainer may earn the same prestigious medal through one extraordinary deed recognized by comrades and adversaries. The exceptional honour must have an exceptional story behind it.

## 2. System boundaries

| System | Responsibility |
|---|---|
| Statistics | Reliable measurement and qualified gameplay evidence |
| Commendations | Immediate Battle and Event highlights (qualified per-Game performances within Battles) |
| Distinctions | Personal milestones and mastery across four ranks |
| Personal bests | Individual performance extremes |
| Competitive records | Comparable competitive performance extremes |
| Personality | Measured tendencies and earned traditions |
| Reputation | Accumulated career renown |
| Relationships | Directed interpersonal history |
| Chronicle | Historical narration, contextual merit evaluation and independent testimony |
| Council | Attributed declarations that confirm what only a person can know, for the Distinction ranks that name them |
| Honours | Authoritative recognition entitlements |
| War Room | Deliberate competitive opportunities |

Reuse common qualified evidence. Do not derive recognition automatically from Personality identities, Reputation scores, Relationship stages, Commendation selection or narrative prominence. **Council declarations and Distinctions.** A Council declaration can complete a Distinction rank, on top of the recorded deed and never instead of it. Two families use it: a grievance after a recorded betrayal lifts Turn on Ally to Practiced, and a Royal Sanctuary from the King’s owner lifts House an Allied King to Practiced ([14b](14b-attainment-requirements.md)). Honourable Conduct and Man of the Hour feed Reputation only. Four warfare medals take their endorsements from the Council, the other four from the Chronicle (§13.4). An ordinary Council honour is never an endorsement.

Recognition does not automatically grant Gold, Season Points, Power Rating changes or social progression.

### 2.1 Binding recognition vocabulary — 9 December 2026

| Term | Player-facing meaning |
|---|---|
| Commendation | Noteworthy performance in a Battle or Event; formerly Game/Battle/Event accomplishment or accolade. |
| Distinction | Career mastery recognition; 38 progressive families with four ranks (Initiate, Practiced, Expert, Elite), plus three hidden single-stage School Distinctions. All four ranks are Distinctions. |
| High Distinction | Special medal for an exceptional deed, eligible for the voluntarily selected nameplate slot. |
| Trophy | Competitive honour governed by its existing possession and succession rules. |
| Epithet | Earned title of distinction, voluntarily displayed according to its existing entitlement and lifecycle. |
| Sobriquet | Earned nickname; reserved for a later design decision, not a V1 entitlement or implementation commitment. |

Honours is the collective thematic term. Records and personal bests retain their independent statistical meaning. Retire Accomplishment, Accolade and Achievement as formal player-facing recognition category labels; do not use Commendation for lower mastery ranks. Ordinary-language uses of accomplishment, achievement or distinction are not new categories. Older contracts, registry keys, code identifiers, persisted data, asset mappings and historical records may retain legacy terminology; interpret them by this explicit mapping without renaming stable identities, changing grants or migrating data. Edition 1.3 supersedes conflicting legacy category labels. Edition 1.4 changes only the expressly approved opening mastery framework, Boom family, three single-stage School Distinctions, related epithet dependency and secret discovery policy; all other qualification, catalogue, art, reward, correction, access and release policies are preserved. See [creative companion](14-recognition-ceremonial-identity.md) for unchanged visual direction.

## 3. Frozen V1 catalogue

- 38 progressive Distinction families and 152 rank positions (all original 37 retained plus Boom).
- Three hidden single-stage lifetime School Distinctions: The Club, The Sword and Bow, The Plough. Not progressive ranks or High Distinctions.
- 26 competitive records, compared in the pools of [14b §3](14b-attainment-requirements.md#3-records-26).
- 64 ranked Battle and Event Commendations.
- Two trophies: Fast Castle Trophy and Wonder Trophy.
- Two epithets: The Unbroken and Master of the Three Schools.
- Twelve High Distinctions:

| Category | High Distinction |
|---|---|
| Offensive warfare | The Hammer of the Empire |
| Offensive warfare | Pillager’s Black Lance |
| Offensive warfare | The Iron Tempest |
| Defensive warfare | Heart of the Realm |
| Defensive warfare | Guardian’s Star of Salvation |
| Objective-specific warfare | Royal Executioner’s Star |
| Objective-specific warfare | Sovereign’s Summit |
| Objective-specific warfare | Holy Cross |
| Other exceptional performances | The Last Standard |
| Other exceptional performances | The Seal of Prosperity |
| Other exceptional performances | The Imperial Compass (reserved; deferred) |
| Other exceptional performances | The Gilded Dominion (source validation required) |

The eight warfare medals replace generic Aggression and Defence. Heart of the Realm supersedes Star of the Unbroken Line. Sixteen selected core honours (two trophies, two epithets and twelve High Distinctions) remain unchanged, plus the separately approved three legendary War Room recognition families. The only new ordinary Distinctions authorized by Edition 1.4 are Boom and the three single-stage Schools.

**Attainment requirements (20 December 2026):** the owner-approved requirements for every Distinction family, record and Commendation, recognition config version 1, are in [14b](14b-attainment-requirements.md), with the opening and School predicates in [14a](14a-opening-mastery.md). They supersede the registry's pending thresholds and open decisions, and the Commendation thresholds below. The numbers are in [recognition.json](../../../functions/config/recognition.json) ([guide](../../design/recognition.md)) and every identity in one [list](../../../functions/src/engines/recognitionCatalogue.ts), which replaced the older registry on 25 December 2026. Its achievement/accomplishment identifiers map to Distinctions/Commendations respectively; all stable IDs remain unchanged. Version applicable policy changes, preserve stable identities and retain superseded concepts as reserved historical designs.

<a id="4-achievement-progression"></a>

## 4. Distinction progression

| Rank | Classification | Meaning |
|---|---|---|
| I — Initiate | Distinction | Genuine improvement and meaningful demonstrated ability |
| II — Practiced | Distinction | A substantial milestone of established competence |
| III — Expert | Distinction | Difficult performance demonstrating genuine expertise |
| IV — Elite | Distinction | Exceptional mastery deserving considerable respect |

Initiate shall not be trivial for a beginner; merely attempting a strategy is insufficient. Practiced shall be attainable through genuine development but remains a significant accomplishment; Retainers are not expected to attain Practiced in every family. Expert and Elite require real expertise and shall not become inevitable through participation.

Preserve registry family-specific progression methods. BEST_QUALIFIED_GAME requires complete same-Game qualification, no stitching across Games. CUMULATIVE_DISTINCT_BATTLES counts substantive qualifying deeds across distinct canonical Battles, not duplicate POVs or multiple Games as additional Battle contributions. Use fixed standards, not league rankings. Award the highest genuinely qualified rank without sequential acquisition. Preserve earned ranks across weaker subsequent performances and Seasons; corrections may withdraw invalid qualification.

Initial development priorities remain:
- Wave A: Relic Touch, Gold Control, Walls, Town Center Count, Military Investment at 20, Raids Performed, Fish Trapper.
- Wave B: Drush, Archer Rush, Scout Rush, Fast Castle, Fish Boom, Farms at 20, Scout Enemy, Defensive Assists.

All original 37 families remain; Boom is the 38th progressive family. Numerical requirements are configurable and calibrated against genuine AoF gameplay. No unapproved historical sandbox threshold becomes an approved production default merely through reuse. One evolving badge per family; preserve applicable artwork and at most one advanced branch ribbon. All four ranks of Distinctions appear in the Distinction collection, not the High Distinction nameplate slot. The three single-stage Schools appear only after valid earned discovery, subject to §8.2 and the opening mastery companion. Battle and Event Commendations remain associated with their qualifying Battle or Event. Missing evidence is not zero progress.

<a id="5-game-and-event-accomplishments"></a>

### 4.1 Opening mastery and the Three Schools

The owner-approved [Progression of Mastery functional companion](14a-opening-mastery.md) defines eight opening archetypes, their complete same-Game rank predicates, initial numerical calibration and source qualification. Fast Castle is military exploitation of early Castle advancement; Boom is dedicated economic mastery, including Fast Castle Boom. Fast Castle Trophy remains the independent speed competition. Preserve advanced variations within families, specialized Distinctions and all competitive records. Expert/Elite reflect demanding strategic execution with approximately 1500 ranked Elo as an Elite execution reference, never eligibility or Power Rating. Three independent single-stage Schools are hidden discovery rewards between Expert and Elite difficulty; see §8.2. The companion supersedes earlier Drush Flush-only Elite and Fast Castle Boom-only Elite Fast Castle policies. No automatic conversion of historical entitlements.

## 5. Battle and Event Commendations

Preserve the 64-ranked catalogue, artwork, stable identities, rank and family selection principles. Its bars, rates and per-category limit are set by [14b §4](14b-attainment-requirements.md). Display up to four qualified Commendations for each selected Game within its canonical parent Battle, and four to five meaningful Event Roundoff selections where supported. No filler. Non-victory source-qualified Commendations may be eligible while the result is pending; victory claims require authoritative results. Commendation selection creates no other entitlement or social progression. Preserve correct Game selection, source revision ownership, result-dependent qualification and applicable opportunity disclosure. Separate Event meta-Distinction remains deferred.

## 6. Personal bests and competitive records

Personal bests describe a Retainer's best qualified comparable performance; competitive records describe the best qualified performance within an explicitly defined Season or League cohort. Use the 26 definitions and the comparison pools of [14b §3](14b-attainment-requirements.md#3-records-26).

Preserve the private owner-only personal best ledger in the Chronicle, complete qualified Record Book, exactly three featured record plaques per each of the five Statistics categories, shared competitive record possession for exact qualified ties and up to three voluntarily showcased record codes. Featured selections remain calibration. A record or PB does not automatically grant a Distinction or trophy. Season and League scopes remain independent. Corrections rebuild affected extrema and valid historical succession.

## 7. Competitive trophies

Trophies represent current competitive possession rather than permanent holder emblems. Both operate within the Season. Archive final valid possession and history at Season conclusion; new Season starts a new competition. Former holders retain factual dated succession but lose the current emblem.

**When players see them (owner, 25 December 2026):** a trophy stays hidden until somebody holds one, and the Grand Opening does not hold it back. The first holder brings a temporary trophy box to the Players tab, with the other trophy as an outline without a holder. At the Grand Opening the War Room takes over ([12 §15](12-war-room.md)).

### 7.1 Fast Castle Trophy

Stable internal identity: AR2_TROPHY_SWIFT_ASCENT. Public name Fast Castle Trophy, not Swift Ascent or Castle Crown.

Require qualified comparable standard-start Castle Age timing, **17:00 or faster in-game clock**, sufficient Season competition maturity and fastest eligible comparable performance. The 17:00 threshold is owner-approved. Approved initial maturity is seven days, five independent eligible Battles and four eligible competing Retainers. The days count from the Season's first Battle with a comparable Castle Age time. For the Battles and Retainers every comparable time counts, also one slower than 17:00.

An early record may remain provisional before maturity; earlier eligible performance may claim on maturity, not backdated. A strictly faster qualified performance transfers possession immediately. Exact ties retain incumbent; an exact tie without an incumbent stays unclaimed until strictly superior performance.

**The real Castle Age time counts (owner, 25 December 2026):** the research request plus the research time of the player's own civilization. A bonus such as that of the Malay may give a head start for now; the first retuning ([14b §1](14b-attainment-requirements.md#1-rules-for-every-honour)) looks at it again. A time that cannot be worked out is Pending; validate duration, cancellation, Game opportunity and start comparability. Research request alone is not completed advancement. Trophy eligibility is independent of Expert or Elite Fast Castle Distinctions and classifier scores. Do not silently mix Nomad/unusual starts with comparable standard starts. Every official map with a standard start counts in the same competition, water maps included. A player with a handicap above 100% cannot take the trophy.

### 7.2 Wonder Trophy

First independently verified personal Wonder victory immediately establishes eligibility. No Season maturity or additional victory-duration requirement.

Rank by number of personal verified Wonder-victory Games descending, then total Wonder points descending.

| Qualified deed | Points |
|---|---:|
| Completed own Wonder | 0.5 |
| Personal Wonder victory | 2 |
| Qualified allied Wonder victory | 1 |
| Victory in a sanctioned Wonder Race | 3 additional |

Use integer half-point units. Credits are additive; each canonical Game counted once for the victory count. Zero personal verified Wonder victories cannot possess. Strictly superior challenger transfers possession; exact equality retains incumbent; an exact tie without an incumbent stays unclaimed until strictly superior performance. Completed construction, victory method, Wonder ownership, allied credit and sanctioned race result require qualified evidence. BUILD request or ordinary official winner does not prove Wonder victory. Wonder Race is not merely fastest construction.

## 8. Epithets

Epithets are earned titles of distinction, voluntarily equipped; never replace authoritative account identity. Sobriquets (earned nicknames) are a deferred separate concept and do not alter any existing epithet.

### 8.1 The Unbroken

Require at least four distinct officially decided non-FFA Game victories during the current Season and no qualifying non-FFA defeat in that Season. Ignore FFA wins and losses. First qualifying defeat revokes active eligibility; subsequent wins in same Season cannot restore it. Next Season provides new opportunity. Unresolved relevant outcomes prevent unsupported undefeated claims.

Upon earning the epithet create one evolving Chronicle commemoration recording the undefeated campaign. Update the verified streak as it develops. At defeat or Season conclusion preserve the final valid streak and historical remembrance. This is not a permanent equippable epithet, separate medal or new catalogue entry. Do not confuse the Game-based Season campaign with the independent Battle-based Gold winning-streak system.

### 8.2 Master of the Three Schools

Stable identity AR2_EPITHET_THREE_SCHOOLS. Require all three valid, independently earned single-stage lifetime School Distinctions:

- **The Club** — early Militia warfare.
- **The Sword and Bow** — military development through a complete infantry, cavalry or ranged route.
- **The Plough** — agricultural prosperity through economic expansion, farming and economic technologies.

Each School must qualify completely within one canonical Game according to the [binding predicates and initial calibration tables](14a-opening-mastery.md#4-the-hidden-three-schools-binding-meaning-candidate-values). Multiple Schools and progressive Distinctions may qualify independently in the same Game. Schools can be earned across Games and Seasons. All three are needed for the lifetime epithet; no Elite opening rank is required. Voluntary equip and correction remain binding; weaker subsequent play does not revoke. Do not silently convert old Elite components or historical entitlements.

**Hidden discovery:** neither unearned School identities nor the unearned epithet/prerequisite checklist, counters, hints, locked assets, pending eligibility or associated player-facing data are disclosed. **An earned School is public (owner, 25 December 2026):** "if they are awarded it should also be explained so everyone can sees it. The other schools still not awarded in the league stays hidden." The whole league sees it with its explanation, on the profile of whoever earned it and in the Imperial Verdict of that Event, and nothing that points to another School. The explanation names the requirements by the numbers that granted it. Earned Schools are shown individually under ordinary authorized recognition rules; the title and its three earned prerequisites are revealed only once the final valid School qualifies. Internal authorized owner/admin review remains possible. Refer to the companion for exact secrecy, presentation, correction and registry boundaries.

## 9. Shared recognition evidence

Distinguish direct source observations, deterministically reconstructed measurements, validated bounded inference, independently confirmed execution/outcomes and attributed player testimony. Recorded requests do not independently establish completed construction, trained units, actual damage, resource receipts, completed rescues, successful attacks, king kills or objective possession.

Player testimony evaluates experienced significance and cannot manufacture missing objective evidence. One canonical Game may have several recording perspectives; duplicate POVs never create additional deeds. One canonical Battle may contain several Games. Unavailable evidence is Pending, not zero or proof of failure.

## 10. Warfare High Distinctions — common qualification contract

The eight warfare medals are exclusive to genuine official Main Event Games. Warmups, Mercenary Battles, unofficial Games and separate War Room challenges do not qualify in V1. Each concerns one attributable deed or coherent campaign within one Game.

The sequential gates are mandatory:

1. Authoritative Game admission.
2. Reliable statistical deed detection.
3. Chronicle player-specific exceptional merit assessment.
4. Relevant independent witness qualification.
5. Chronicle question or Council attestation (§13.4).
6. Required positive endorsements.
7. Authoritative High Distinction entitlement.

No stage substitutes for an earlier stage. No self-nomination, manual popularity vote or testimony bypasses statistical qualification. Victory is not mandatory unless the specific medal requires it. This is a compulsory endorsement exception for the eight warfare medals only, superseding the earlier optional merit policy.

## 11. Warfare medal qualification predicates

The following deed meanings, evidence floors and contextual principles are binding product requirements; exact numerical thresholds require calibration. Each route must pass the shared Chronicle and endorsement gates in sections 12–13.

### 11.1 Heart of the Realm

**Meaning:** Extraordinary active resistance in defence of one's realm.

Require substantial independently attributed incoming military pressure, relevant actor-owned defensive actions or counter-engagements and sustained or genuinely renewed active resistance. Exceptional context: multiple attackers, superior opposition, demanding sustained pressure or extraordinary resistance relative to capacity. Distinguish personal resistance from allied assistance; survival and victory not compulsory.

Witnesses: relevant opposing attackers and allies with grounds to evaluate resistance. Reject passive victimhood, ordinary construction, routine resistance and pressure without active personal counterplay.

### 11.2 The Hammer of the Empire

**Meaning:** Extraordinary invasive warfare associated with forward military positions.

Require relevant forward military construction activity in qualified enemy territorial context, associated offensive actions, opposing resistance and sustained or renewed invasive pressure. Exceptional context: contested Castle drops, operational forward Castles, multiple relevant forward positions and continued warfare against demanding counterattacks.

A placement command alone is insufficient. Preserve stricter existing Forward Castle operational and same-instance production requirements wherever an operational claim is used (including the existing specific opponent geometry and applicable timing proof). Witnesses: affected opponents and relevant allies. Reject uncontested construction, unrelated placements and ordinary offence without a forward warfare connection.

### 11.3 Guardian’s Star of Salvation

**Meaning:** Extraordinary intervention in defence of an endangered ally.

Require independently established severe beneficiary-specific threat preceding intervention, substantial attributable protective military commitment and relevant counter-engagement with the threatening opposition. Exceptional context: multiple attackers, formidable opposition, continuing danger and substantial renewed intervention.

Actual beneficiary must endorse exceptional significance and acknowledge that intervention made an exceptional difference to their defensive experience; relevant opposing aggressors must endorse under applicable format requirements. Actual completed rescue, prevented elimination or measurable material effect requires separate objective proof. Reject incidental help, routine reinforcement, common-target participation and merely moving through allied territory.

### 11.4 Royal Executioner’s Star

**Meaning:** Exceptional Regicide warfare resulting in the downfall of enemy kings.

Require genuine official Regicide, independently confirmed enemy king loss and reliable individual responsibility for the relevant king kill. Principal initial route: at least two verified enemy king kills attributable to nominee within one Game; a single kill may qualify through a stricter contextually extraordinary route. Two is an initial calibration proposal; same-Game proof and exceptional context are compulsory.

Reuse existing Reckoning attribution authority without duplicate elimination adjudication. Credited elimination through resignation is not a literal king kill. Witnesses include directly affected opposition and applicable allies. Reject ordinary king elimination without exceptional context, unsupported last-hit attribution and cumulative career kills substituted for a same-Game deed.

### 11.5 Pillager’s Black Lance

**Meaning:** Extraordinary sustained economic warfare.

Require substantive directed economic raids, reliable attribution of affected Retainers and economic locations and sustained or genuinely renewed economic pressure. Exceptional context: contested raids, several meaningful economic locations, sustained trade-route warfare and continued pressure against active countermeasures.

Verified trade-cart kills or actual economic disruption may strengthen qualification where independently established. Do not infer losses or interrupted trade from movement and attack commands alone. Witnesses: opponents experiencing economic warfare and relevant allies. Reject incidental contact, routine raiding, command spam and ordinary attacks against already overwhelmed opposition without exceptional context.

### 11.6 The Iron Tempest

**Meaning:** Extraordinary military commitment and sustained participation in demanding battlefield warfare.

Require all: substantial resource-weighted military commitment; multiple substantive attributable military engagements; meaningful personal contribution to contested warfare; sustained or genuinely renewed military activity across relevant phases.

Use opportunity-sensitive comparisons accounting for duration, phase, unit cost, civilization, role and available engagement opportunities. Raw army size, unit count, engagement count or investment alone is insufficient. Use team engagement participation only with qualified denominator and individual attribution. Exceptional context: remarkable commitment relative to capacity, extensive meaningful participation, formidable opposition and sustained fighting across multiple fronts.

Witnesses: relevant participants from both sides. Reject large but inactive military commitments, insignificant repeated skirmishes and inflated totals caused solely by Game duration. Queue commitment must not be presented as actual fielded army or investment in a specific encounter without proof.

### 11.7 Sovereign’s Summit

**Meaning:** Extraordinary warfare in the struggle for control of the Monument.

Require official King of the Hill, verified relevant Monument state and substantial attributable military contribution to contested objective warfare. Routes: extraordinary capture, recapture or sustained defence. Retainer need not personally possess the Monument if individual contribution qualifies. Victory not compulsory.

Witnesses: relevant allies and opponents contesting Monument. Reject mere proximity, uncontested possession and automatic winning-team awards.

### 11.8 Holy Cross

**Meaning:** Extraordinary individual contribution to a relic victory.

Require official applicable relic victory conditions, independently verified relic victory and verified individual contribution to acquiring, recovering or protecting relics. Contribution must be extraordinary under demanding circumstances and relevant opposing resistance. Routes: exceptional contested acquisition, decisive recovery or extraordinary protection of relic-holding positions during victory countdown.

Actual relic victory compulsory. Witnesses: allies and opponents familiar with qualifying contribution. Reject uncontested routine collection, nominal monastery ownership and automatic winning-team recognition. Relic Touch alone is insufficient.

## 12. Chronicle exceptional merit assessment

The Chronicle owns the player-specific determination of whether a statistically qualified deed warrants independent evaluation. This is not a new rating, progression score or spendable resource.

Every candidate must satisfy its medal-specific substantive evidence floor. Low Power Rating, improvement, defeat, received pressure or unusual circumstances cannot substitute for qualifying conduct.

Two routes:
- **Absolute excellence:** independently extraordinary military or objective performance under meaningful competitive circumstances.
- **Contextual excellence:** substantive qualified conduct whose exceptional nature becomes apparent through established player capacity, meaningful personal contribution and particularly demanding circumstances.

Both require the same mandatory source evidence and independent endorsements, and yield identical medals.

Use historical pre-Battle Power Rating classifications of relevant opponents, comparable personal performance history available before Game, actual independently established circumstances, personal contribution relative to opportunity, and relevant map/civilization/role/format/phase. Do not use current ratings retrospectively. Provisional or unavailable ratings remain neutral. Newcomer without sufficient history retains eligibility through independently exceptional conduct.

Approximately five to ten comparable Games is an initial personal-history reference-window candidate, not an eligibility waiting period. Routine strong-player domination must not automatically qualify. Developing players must not be patronized or granted lower-standard medals.

## 13. Chronicle invitations and endorsements

Issue questions only after statistical and contextual qualification. First establish sufficient relevant witnesses to make the required combination possible. Witness selection must be incident-specific, authenticated and independent. Presence in the Game alone does not establish grounds for evaluation.

### 13.1 Team format requirements

Approved initial endorsement combinations:

| Format | Required recognition |
|---|---|
| 4v4 | Two allies and two enemies, or three allies and one enemy |
| 3v3 | Two allies and one enemy, or one ally and two enemies |
| 2v2 | One ally and one enemy |

Additional endorsements may satisfy these requirements; minimum cross-team combination remains mandatory. Guardian’s Star of Salvation additionally requires actual beneficiary among endorsing allies. Opposing endorsements must concern directly experienced qualifying warfare.

**FFA and FFA Diplomacy (owner decision, 22 December 2026).** The endorsements scale with the number of players who started the Game:

| Players | Required recognition |
|---|---|
| 3 to 5 | Two opponents who directly faced the deed |
| 6 to 8 | Three opponents: at least two who directly faced the deed; the third may be any opponent who fought the nominee in that Game |

None may have been in an effective alliance ([14b §2](14b-attainment-requirements.md)) with the nominee during that Game. Guardian’s Star of Salvation also requires the rescued player among the endorsers, in addition to these opponents. The player numbers are initial calibration.

Ordinary 1v1 warfare medals stay Pending until an independently justified witness policy is approved; do not manufacture allies or silently lower requirements.

### 13.2 Question design

Reuse the existing Chronicle invitation service and the Q05 and Q06 families with medal-specific structured contexts. The four medals of §13.4 are asked in the Council instead. Objective-specific merit may require narrowly extended structured variants, not a separate questionnaire engine.

Identify the actual deed; use qualified non-leading factual descriptions; invite evaluation of experienced significance; offer exceptional, noteworthy, ordinary and insufficient-knowledge responses, defer and decline; preserve private independent authenticated submission, review and binding confirmation.

Only explicit exceptional response satisfies endorsement. Do not disclose medal eligibility, remaining votes, other answers or nominee's hidden contextual assessment.

### 13.3 Invitation limits

Medal questions are the witness class of [11 §10.1](11-chronicle.md) (owner decision, 21 December 2026): each witness is asked at most once per complete Event, across Warmups, Mercenary Battles, Main Event and Reckoning. If a player could witness two medals, the stronger candidate is asked first, and the other medal looks for its other witnesses. A medal waits for its other witnesses rather than polling again after an unfavourable answer.

Retain strict exceptional-judgment priority, including Treachery/High Treason. Assess known Main Event merit candidates before exhausting invitations on discretionary reflections. Select witnesses consistently; do not replace unfavorable responses with additional polling until medal qualifies. Reuse an existing response only when its explicit meaning and binding actually satisfy the independent contract. No duplicate question for the same deed.

If too few witnesses remain, retain the deed and the unadjudicated candidate without relaxing endorsements. Late evidence, correction or decline cannot issue a second question to the same witness for the same deed.

### 13.4 Council attestation

**Owner decision, 22 December 2026.** A recording shows orders, not how a fight was lived, so four medals are confirmed openly in the Council. The recorded evidence floor (§11), the merit assessment (§12) and the ally and opponent mix (§13.1) stay the same. The recording detects the deed; the witnesses supply what it cannot show, such as whether the danger was real or the help made the difference.

| Medal | Confirmed in | Why |
|---|---|---|
| Heart of the Realm | Council | Orders do not show how desperate the defence was |
| Guardian’s Star of Salvation | Council, including the rescued ally | Orders do not show whether the help mattered |
| The Hammer of the Empire | Council | Orders do not show whether the ground was truly contested |
| Pillager’s Black Lance | Council | Orders do not show the harm done |
| Royal Executioner’s Star, The Iron Tempest, Sovereign’s Summit, Holy Cross | Chronicle (Q05, Q06) | An objective, a testimony or measured commitment already carries the deed |

The steps, the player’s own sentence and its approval are in [15 §4.6](15-council-chronicle-living-history-integration.md#46-telling-the-deed-council-attestation-for-four-warfare-medals). A deed attested in the Council is never asked again in the Chronicle, and attesting does not use up a witness’s one question per Event (§13.3). The medal itself still appears with the others, once the Chronicle opens.

## 14. Entitlement and overlap protection

Eight warfare medals are permanent lifetime entitlements, subject to valid original qualification. One medal per family per Retainer in every Battle ([§15](#15-other-high-distinctions), owner, 25 December 2026). One underlying incident must not create multiple medals through overlapping detector descriptions; select its defining qualifying deed. Distinct independently exceptional deeds in the same Game may qualify separately.

Within one Battle, a medal already awarded triggers no further award invitation; later extraordinary deeds of that Battle may enrich ordinary Chronicle history. Silence, refusal, uncertainty and ordinary appraisal do not satisfy endorsements or erase conduct.

Bind endorsements to same nominee, medal, Game, incident and applicable policy/source revision. Grant only when all gates remain satisfied. Retain immutable response provenance, idempotent granting and correction-aware reconciliation. No self-award or public popularity poll.

## 15. Other High Distinctions

**Once in every Battle (owner, 25 December 2026):** "games from duels and challenges also count - let me rephrase to 'once per battle'." This holds for The Seal of Prosperity, The Gilded Dominion, the Imperial Compass and the eight warfare medals, each with its own conditions. Two qualifying Battles of one Event give two awards; several Games or recordings of one Battle give one. War Room Duels and other contests count. A correction takes back only the award of its own Battle. The collection shows one medal with its count and where it was won, not copies, and the nameplate still shows one chosen medal. The Last Standard keeps its grades by number of victories.

**Public (owner, 25 December 2026):** "High distinctions should not be actively hidden but public." Every active member sees them on the player's profile, with the count and the Events. The Imperial Verdict of an Event announces those won in its Battles, once it is open; a correction removes them. The player's own Chronicle keeps them too. One rule decides both public places. Until the Grand Opening, a War Room contest is mentioned in neither.

**Every earned honour is public (owner, 25 December 2026):** "see all kinds of honours and achievements, the different tiers and hierachy of the ahcievement gained should be visually discernable in size and colour/ornaments. This way we create envy, hype and motivation and also admiration." Nothing earned waits for the Verdict. A profile shows everyone all High Distinctions, trophies in possession, earned Schools, epithets and Distinctions with their rank, in this order; at most four stand on its shelf and the rest one step away ([companion §1.6](14-recognition-ceremonial-identity.md#16-tiers-on-the-profile-and-in-the-verdict)). Until the Grand Opening it leaves out what a War Room contest brought: a Distinction then shows the highest rank that an Event brought, and the epithet for the three Schools appears only when all three may be seen. A trophy follows [12 §15.1](12-war-room.md). Unearned Schools stay hidden (§8.2). There is no wall of locked awards, no percentage and no ranking by number. The Chronicle's private ledger and the answers about medals stay private. The [companion §1.6](14-recognition-ceremonial-identity.md#16-tiers-on-the-profile-and-in-the-verdict) describes the look.

**The Imperial Verdict announces every honour of its Event (owner, 25 December 2026):** "Also includes other honours and achievements, but the weight of the achievements vs high distinctions must be visually apparant in size framing." High Distinctions stand in the largest frames, trophies and Schools in middle ones, and the Distinction ranks reached in the Event in one small line for each Retainer. A rank stays in the Verdict of the Event that brought it when a later Event brings a higher one. The epithet for all three Schools is not announced.

These four lifetime honours retain independent evidence-based qualification. They do not inherit compulsory warfare endorsements or player-relative Chronicle merit assessment. All numerical requirements below are initial E2E calibration, owner-configurable through AoF Balance & Customisation and retuned under [14b §1](14b-attainment-requirements.md#1-rules-for-every-honour). Preserve stable identities; former names are historical aliases, not extra awards.

### 15.1 The Last Standard — formerly FFA Victory

**Meaning:** Triumph as the sole remaining victorious standard upon the field.

- Require a genuine official FFA or FFA Diplomacy Battle and authoritative sole individual victory (PLAYER_WIN, not COALITION_WIN).
- Earlier diplomatic cooperation is permitted; no minimum personal elimination count or additional field-size requirement beyond official FFA admission.
- Count distinct canonical Battles, never duplicate recordings or multiple Games as additional Battle contributions. One lifetime evolving medal, initial grades at 1, 2, 4 and 7 qualifying victories; ordinary subsequent defeat does not remove a grade.
- Chronicle remembrance of first acquisition and each grade milestone. No separate elimination adjudication or award questions.

**Examples:** Sole official victory following temporary alliances qualifies; coalition victory, fixed-team victory or repeated recordings of one Battle do not increase the count.

**V1 status:** Included, subject to existing result authority, correction and activation safeguards.

### 15.2 The Seal of Prosperity — formerly Boomer

**Meaning:** Exceptional development of a flourishing and geographically expanding economic realm.

Require all of the following within one comparable Game by 30:00 in-game:

- Verified starting Villager count plus qualified net Villager queue estimate of at least 120.
- At least three additional distinct Town Centre sites relative to verified starting TCs.
- Nominal additional housing capacity of at least 50 population spaces, with civilization-specific opportunity adjustments; no House requirement for civilizations without that mechanic.
- At least four qualified remote economic settlement clusters.

Reuse the approved Personality economic development and Settler–Expansionist settlement foundations (08 §§8, 14), cancellation-aware and time-bounded plausible production estimates, unique placement sites and comparable economic opportunities. Repeated or impossible last-minute queue commitments cannot qualify; estimates are not completed production or surviving population. Nominal housing placement capacity is not proof of completed housing. Farms and Houses do not independently create eligible economic clusters; preserve the qualified economic placement and home-anchor semantics.

No military investment ceiling or victory requirement. Initially comparable standard-start land Random Map Games in supported 1v1, fixed-team and FFA contexts, including eligible official Warmups and Main Events. Under [one rule for every map](02-events.md#supported-game-settings), unusual starts, Deathmatch, Nomad, fishing-oriented economies and unsupported contexts require separate qualification or remain unavailable.

One medal per Battle, kept for life, no upgrade grades. Chronicle remembrance of original exceptional development; later personal bests remain independent.

**Examples:** 124 qualified estimated Villagers, three additional TC sites, applicable housing and four remote sites within 30 minutes qualifies even while fighting; same scale reached at 60 minutes, cancelled or implausible queues, repeated placements and unexpanded economies do not.

**V1 status:** Included following authentic source validation. Reuse shared Personality projections with a 30-minute composite, plausible queue and civilization-aware housing qualification; defer an unsupported route rather than claim completed construction or economic outcomes. The Villagers count when the recording proves the share of them the owner sets. Extra resources, another start than the standard one, and water maps leave the Seal out ([02](02-events.md#supported-game-settings)).

### 15.3 The Imperial Compass — formerly Explorer

**Meaning:** Extraordinary personal exploration of the world.

Future qualification targets at least 90% conservatively estimated personal exploration of applicable territory within a calibrated Game window, initially 30:00. Start with comparable standard land maps; separately calibrate larger team maps, naval and unusual contexts. Require validated plausible movement, terrain, unit identity and availability, applicable vision and opportunity; deduplicate explored areas. Shared allied vision, movement destinations, early Scout orders and command-map coverage do not independently establish personal exploration. Display estimated coverage honestly.

One medal per Battle, kept for life, no upgrades; Chronicle remembrance of the original qualified feat.

**Examples:** A validated conservative 92% personal coverage qualifies in an eligible future route; clicks across 92% of the map, inaccessible terrain, orders to lost units and borrowed allied visibility do not.

**V1 status:** Deferred. Preserve stable reserved identity and concept without obtainable entitlement. Reconsider only when a reliable proportionate source method is available; no new replay simulation engine solely for this award.

### 15.4 The Gilded Dominion — formerly Gold

**Meaning:** Exceptional command of strategic gold infrastructure, deliberate commercial development and independently substantial gold-based investment.

Exclusive to official multiplayer Main Events and War Room contests (owner, 25 December 2026). Exclude 1v1 and Warmups. Eligible 2v2, 3v3 and 4v4 fixed teams; FFA formats require a legitimate trading opportunity that can be qualified from existing determined Statistics and authoritative gameplay context. Victory is not required.

Require all of the following within one Game by 45:00 in-game:

- Deposit-weighted gold infrastructure influence of at least 130% of an equal individual share: 130 / original eligible player count, expressed as a percentage.
- At least two distinct remote gold-associated economic sites.
- At least 25 qualified net Trade Cart production requests, cancellation-aware and within plausible production opportunity.
- At least one distinct own Market placement site.
- At least 4,000 qualified gold-denominated resource commitments, excluding Trade Cart commitments.

| Format | Required influence |
|---|---:|
| 2v2 | 32.5% |
| 3v3 | 21.7% |
| 4v4 | 16.25% |

Use a qualified deposit-weighted denominator including eligible unclaimed deposits; account for map geometry and comparable opportunities. Prevent duplicate infrastructure influence and exploitation through placements around allied starting deposits. Do not treat shared deposit influence as multiple full deposit credits. Remote sites must be distinct and gold-associated under the qualified shared economic placement clustering methodology.

Commercial development means a substantive, source-qualified commitment to establishing a trade economy, not measured trade profitability or confirmed completed journeys. Use net Trade Cart requests, deduplicated and cancellation-aware, with plausible production opportunity and sufficient time within the same window; reject last-minute mass queues that cannot plausibly be produced. Require the independent own Market placement gate. Where existing qualified evidence supports it, Trade Cart commands towards eligible allied Markets may corroborate context but are not an additional compulsory predicate. A placement is not completed construction, and a production request is not a trained or surviving unit.

Reuse existing Resource Commitment, Gold Infrastructure Influence, Trade Cart queue, Market placement and remote economic settlement projections with a consistent 45-minute window. Gold-denominated commitments are cancellation-aware, appropriately priced nominal orders, not actual expenditure or acquired resources. Exclude Trade Cart costs from the 4,000 threshold so commercial development and other gold-based investment qualify independently. Market exchange volume, tribute requests and duplicate orders must not inflate commitment. Infrastructure influence does not establish actual mining or persistent territorial ownership. Native AoE2 gold is entirely separate from AoF Treasury Gold.

Actual Trade Cart receipts, trade-income proportions, mining totals and new economic reconstruction are not required. Do not infer them from determined Statistics. Trade Cogs do not substitute for the initial Trade Cart route.

One medal per Battle, kept for life, no upgrade grades; Chronicle remembrance of the original qualified strategic economic development using evidence-honest language. No Chronicle merit assessment, questions or endorsements.

**How it is read (25 December 2026).** The economy is measured at 20:00, 30:00 and 45:00, and all five requirements must hold at the same one. In an FFA the player must have sent a Trade Cart to another player's Market by 45:00. Orders to an enemy's Market are not recorded, so without such an order it stays Pending. The influence of gold fields within reach of an ally's starting Town Center is left out, unless the player's own starting one reaches them too. In an FFA, where alliances change, gold beside anybody's start leaves the award Pending if it would decide it.

**Examples:** In 4v4, 21% qualified influence, two remote gold-associated sites, 28 qualified net Trade Cart requests, an own Market site and 4,800 qualified non-Trade-Cart gold commitments by 45 minutes qualify even in defeat. Gold control with eight carts, 40 carts without sufficient territorial influence, or 26 carts and qualifying territory but only 2,500 non-Trade-Cart gold commitments do not qualify. Cancelled or implausible queues, repeated placements, allied-start inflation and Treasury Gold spending do not qualify. A 1v1 or Warmup cannot qualify even if all numerical requirements are met.

**V1 status:** Included following authentic source validation and E2E calibration. Keep the entitlement disabled wherever compulsory determined-Statistics evidence is unsupported. Reuse shared projections with modest extensions; do not develop a new replay simulation engine or actual income reconstruction solely for this award. The earlier conditional trade-income requirements are superseded by this owner-approved commercial-development composite.

### 15.5 Shared entitlement and remembrance

Require authoritative evidence, applicable opportunity, stable identity, deterministic qualification and correction-aware entitlement. No mandatory Chronicle questions, player-specific merit assessment or peer endorsements. Preserve factual historical remembrance without overstating measurements. Deferred concepts remain within the frozen catalogue but unavailable for acquisition. Calibration and source readiness are separate from implementation and runtime authorization.

## 16. Statistics dependency requirements

Use shared incident producers, not separate medal-specific recording parsers.

| Medal | Reusable foundations | Required qualification work |
|---|---|---|
| Heart of the Realm | Pressure, raids, G2 counterplay | Active defensive response and attacker attribution |
| Hammer of the Empire | Placement, geometry, territorial pressure | Associated contested campaign and applicable operational building proof |
| Guardian’s Star of Salvation | CH1 assistance | Prior severe need, actor-specific intervention and protective context |
| Royal Executioner’s Star | Reckoning and king-loss foundations | Confirmed personal king-kill attribution |
| Pillager’s Black Lance | Economic raid episodes | Sustained targeting and applicable trade-specific evidence |
| Iron Tempest | Military commitment and engagements | Comparable sustained personal participation |
| Sovereign’s Summit | Military and spatial evidence | Monument state and relevant objective contribution |
| Holy Cross | Relic interaction evidence | Relic custody, acquisition and victory method |
| The Last Standard | Canonical FFA Battle and authoritative result | Sole individual victory, distinct Battle count, correction |
| The Seal of Prosperity | Personality economy/settlement evidence, Villager queues and placements | Plausible 30-minute composite and civilization-aware housing |
| The Imperial Compass | Scout commands, map geometry and command coverage | Deferred: validated conservative personal exploration, not commands or shared vision |
| The Gilded Dominion | Gold commitments, deposit influence, expansion clusters, Trade Cart requests and Market placements | Qualified 45-minute projections, scaled deposit denominator, distinct remote sites, plausible net Trade Cart queues, own Market site and non-Trade-Cart gold commitment; actual income not required |

Every incident preserves canonical Game/Battle identity, participant mapping, relevant actors, source provenance, applicable clock interval, qualification method and revision. Table describes dependencies, not verified present-day source availability. New source methods require authentic positive and nearest-negative recording examples. Do not require complete replay simulation merely to implement source-honest conduct routes. Where essential source method unavailable, affected route remains Pending or disabled. Independently supported recognition continues.

## 17. Player profile and nameplate

Player profile presents every earned honour to all members ([§15](#15-other-high-distinctions), owner, 25 December 2026) alongside Personality and authorized identity. Preserve existing approved artwork wherever semantically applicable.

Nameplate: one voluntarily equipped active epithet, every trophy held right now, and up to two earned High Distinctions of the player's choice. Ordinary Distinctions remain in the Distinction collection; Commendations remain associated with their qualifying Battle or Event. **The newest is worn until the player chooses (owner, 27 December 2026: "Show the newest"):** it replaces the former rule that nothing is worn automatically. "High distinctions, trophies and epithets are special in that they should be showcased with the player on leaderboards and also in matchups where there is room for it": in the Season standing and beside the players of a Battle, "Trophy should always be showcased, up to 2 high distinctions, they should be same height as the player name font where used and follow the same line as the player". The title is lettering under the name. On their own profile, under the shelf, a player chooses a title or none and up to two High Distinctions or none, or keeps the newest; the first line of the control shows the name as everyone will see it. Only what the public profile shows may be worn. Automatically remove invalidated or lost current entitlement from applicable slot. New warfare artwork must have stable identity association and distinct visual character; artwork production is outstanding implementation/design work.

## 18. Chronicle remembrance and revelation

Record genuinely earned recognition, valid upgrades, PB milestones, competitive records, trophy succession and epithet lifecycle. Every warfare medal preserves original qualifying Game and defining deed. Award commemoration conveys significance of actual conduct and independent recognition without exposing private testimony or fabricating objective effects. Preserve historical date of deed and actual date of later qualification.

Recognition must not leak concealed Relationship progression or the detailed private evidence behind Personality and Reputation summaries. Chronicle publication/privacy and authorized revelation remain governed by approved Chronicle specification. Corrections are not fresh celebrations.

## 19. War Room integration

Retain Fast Castle contests and Wonder Races as dedicated honour opportunities. Ordinary eligible Games remain able to challenge trophy possession. Official sanctioned Wonder Race win contributes three additional Wonder points. Other War Room contests may provide legitimate ordinary Distinctions through independent predicates.

Eight warfare medals remain Main Event-exclusive. Qualified non-FFA War Room warfare Games can count for The Unbroken. Both Trophy Races are excluded from The Unbroken, rating and streaks. No challenge acceptance, Gold expenditure or Reckoning result automatically grants honour. War Room specification owns formats, scheduling, stakes, invitations and access.

Three separate legendary War Room recognition families use their own qualified contest and original-source authority without warfare endorsements. The Last Contest awards the lifetime epithet The Unrivalled. Battle to the Death awards the lifetime personalized Slayer epithet after valid persona retirement settlement. Qualified Against the Odds gives each companion The Blood Sworn lifetime High Distinction. The final contests consume one entitlement-bearing opportunity per qualifying historical chapter. Preserve stable identity, voluntary equip, valid original qualification and correction under [12 — War Room](12-war-room.md).

## 20. Season persistence and historical corrections

Lifetime recognition persists across Seasons. Season trophies and Season records archive current valid competition history; League records and lifetime PBs remain independent. The Unbroken resets active competitive opportunity each Season while retaining prior commemorations. Master of the Three Schools remains valid while underlying components remain valid.

Source, result, identity, chronology and method corrections deterministically rebuild affected recognition. Preserve valid historical claims and unaffected evidence. Withdraw invalid entitlements and stale emblems; retain appropriate private audit without presenting invalidated deeds as genuine historical achievements.

## 21. Centralised balancing and customisation

Provide one coherent owner-facing **AoF Balance & Customisation** document alongside the existing [Gold economy configuration](../../../functions/config/economy-balance.json) and [balance guide](../../design/economy-balance.md).

| Area | Editable parameters |
|---|---|
| Gold Economy | Existing rewards, prices, bounties, multipliers |
| Distinctions | Names, descriptions, four rank requirements, supported applicability |
| High Distinctions | Deed thresholds, contextual sensitivity, witness counts, grades |
| Trophies | Timing requirements, maturity, approved point values |
| Epithets | Display names, applicable qualification values |

Group all 38 progressive families' four ranks together; configure the three single-stage Schools separately in the authorized owner balancing surface without exposing them to players before earned discovery. Display names independent of stable internal IDs. No application-code changes for routine numerical balancing or naming. Validated versioned configuration; unsupported source methods cannot be enabled by permissive settings. Changes prospective by default; deliberate retrospective development recalibration only under explicit authority. Several underlying validated modules acceptable if owner has one coherent maintainable balancing surface.

Numerical adjustment cannot bypass mandatory source verification, actor attribution, Game eligibility or independent endorsements.

## 22. Acceptance

### 22.1 Product acceptance

- REC-A01: Initiate reflects real learning; Practiced substantial competence; Expert/Elite genuine expertise; attendance does not inevitably complete collection.
- REC-A02: Warfare medals rare without quotas or cooldowns; strong and developing players can qualify for identical prestigious medal. Reject routine strong-player domination and ordinary weak-player improvement.
- REC-A03: All eight medal-specific compulsory predicates, negative cases, same-Game binding and witness requirements enforced.
- REC-A04: Qualified independent endorsements compulsory for warfare medals only; ordinary other recognition unaffected.
- REC-A05: Correct Season/lifetime scopes, trophy transfers/ties and Unbroken historical remembrance.
- REC-A06: The Last Standard counts sole individual victories once per canonical FFA Battle; test grade boundaries, coalition exclusion and correction.
- REC-A07: The Seal of Prosperity requires all same-window economic gates, cancellation-aware plausible queues, deduplication and civilization opportunity; military participation does not disqualify.
- REC-A08: The Imperial Compass remains unobtainable in V1; command coverage and shared vision cannot grant it.
- REC-A09: The Gilded Dominion rejects 1v1/Warmups, missing compulsory determined evidence, cancelled or implausible cart queues, duplicate or allied-start influence inflation, cart requests alone and Treasury Gold. Test player-count scaling, all five same-window gates, exclusion of Trade Cart costs from the 4,000 commitment threshold, and unsupported-route disabled state. Actual trade receipts and income proportions are not qualification requirements.
- REC-A10: All four use independent evidence qualification and Chronicle remembrance without mandatory questions or warfare endorsements; no duplicate or unsupported entitlement.

### 22.2 Source acceptance

For each enabled recognition route require authentic recording evidence of relevant positive and nearest ordinary/misleading negative. Test Game/Battle/participant attribution, cancellation-aware metrics, opportunity/duration comparability, duplicate POV/upload handling, replacement/withdrawal/incomplete evidence, objective state/victory methods and witness eligibility.

Synthetic fixtures may establish deterministic evaluator behavior but do not establish authentic recording-source readiness.

### 22.3 Chronicle acceptance

Demonstrate complete sequence: qualified Main Event recording → specific deed detection → individualized exceptional merit → valid witness selection → private Chronicle questions, or Council attestation for the four medals of §13.4 → sufficient independent endorsements → exactly one valid entitlement → historical commemoration and nameplate availability.

Test insufficient endorsements, ordinary responses, uncertainty, refusal, late recording processing, conflicting candidate priority, exhausted allowances, source correction, repeated/concurrent submission and invalidated entitlements. No unavailable evidence or incomplete endorsement path silently grants medal.

### 22.4 Experience acceptance

Retainer understands why a Distinction was earned and what next rank represents. Trophy transfer feels competitive and meaningful. Warfare medal feels like exceptional occasion, not routine post-match reward. Owner can tune initial difficulty and requirements without redesign.

Additional opening/School acceptance: use [opening mastery preparation](../preparation/02-opening-mastery.md) for all same-Game gates, strategic branches, hidden discovery, no rating gate, independent entitlement and correction, source-positive/nearest-negative and Plough/Elite Boom ordering cases. All cases remain NOT_RUN until assigned.

## 23. Final product policy versus outstanding calibration and implementation

**Settled:** frozen sixteen-core-honour catalogue, 38 progressive Distinction families/152 rank positions and three hidden single-stage Schools, revised Three Schools epithet dependency, Distinction hierarchy and difficulty philosophy, lifetime versus Season recognition, Fast Castle 17:00 threshold, Wonder points, Unbroken remembrance, eight warfare medal meanings, Main Event exclusivity, reliable Statistics → player-specific Chronicle → mandatory independent endorsement → entitlement sequence, cross-team recognition principle, question limits, independent non-warfare recognition and owner-facing common balance surface. Final four identities and availability: The Last Standard included, The Seal of Prosperity included subject to source validation, The Imperial Compass deferred, The Gilded Dominion included subject to source validation, multiplayer Main Event only with compulsory qualified commercial development through Trade Cart requests and an own Market placement, independently substantial non-Trade-Cart gold commitments and scaled gold infrastructure influence. Section 15 supersedes the earlier provisional four concepts; numerical values are initial calibration.

**Remaining technical qualification and calibration:** source coverage and authentic positive/nearest-negative evidence, the initial 152 rank thresholds and three single-stage School predicates, medal incident thresholds, the stricter single-king route, and unsupported-format witness authority. The four final High Distinction decisions in §15 are settled. Their approved numerical values are initial E2E calibration. The Imperial Compass remains deferred.

**Implementation requirements:** authentic source qualification for each enabled route; shared incident evidence producer; stable new medal IDs and artwork; invitation allocation, settlement, source/revision binding and correction integration; owner-editable configuration validation and presentation; registry and documentation reconciliation. No runtime grant until independently qualified and separately authorized. Preserve reserved identities, do not implement a new replay simulation engine or disproportionate infrastructure solely for the four final distinctions.

**Supersession:** the October ten-honour freeze in #218 and the historical registry are retained as development evidence. Use the current catalogue and §§10–14 for mandatory warfare endorsement. Ordinary merit corroboration remains optional in [11 — Chronicle](11-chronicle.md).

## 24. Sources and detailed contracts

- [Recognition identities](../../../functions/src/engines/recognitionCatalogue.ts) and [numbers](../../design/recognition.md)
- [Integrated semantic decisions](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/AOF-V1-INTEGRATED-SEMANTIC-DECISIONS-2026-10-28.md)
- [Issue #218](https://github.com/Mathias-ao/League-of-Friends/issues/218) — former catalogue freeze and retained source principles.
- [PR #193](https://github.com/Mathias-ao/League-of-Friends/pull/193) — historical recognition design and owner corrections.
- [PR #217](https://github.com/Mathias-ao/League-of-Friends/pull/217) — historical test-only honour foundations.
- [04 — Main Event](04-main-event-reckoning.md), [05 — Gold Economy](05-gold-economy.md), [06 — Power Rating](06-power-rating.md), [07 — Statistics](07-statistics.md).
- [08 — Personality](08-personality.md), [09 — Reputation](09-reputation.md), [10 — Relationships](10-relationships.md), [11 — Chronicle](11-chronicle.md), [12 — War Room](12-war-room.md).

Later explicit owner decisions supersede conflicting historical proposals. Existing accepted evidence, identity, security and correction protections remain binding.

## 25. Final approved concept

AoF recognizes noteworthy Battle and Event performances through Commendations, development and expertise through four-ranked Distinctions, exceptional deeds through High Distinctions, competitive superiority through trophies and titles of distinction through epithets. Sobriquets are deferred.

Statistics establishes the deed. The Chronicle establishes whether circumstances and individual contribution merit exceptional evaluation. Fellow Retainers independently acknowledge extraordinary warfare. Honours grants the corresponding valid entitlement.

The strongest Retainer is not inevitably the most decorated. Every Retainer shall have the opportunity to perform a deed so extraordinary that it becomes part of the enduring history of the Empire.
