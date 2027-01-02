# 12 — Age of Friends: The Living War Room
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product direction and decisions; bounded unresolved decisions, calibration and source qualification identified below  
**Date:** 6 December 2026; owner-approved presentation revision 11 December 2026\
**Edition:** 1.2 — current edition, 22 December 2026 (§§3.2, 5, 6.1, 15: no announcement before the opening, league-visible stages, Formal Duel from Rivalry II)
**Scope:** Permanent revelation, Relationship-qualified challenges, Trophy Races, Gold expenditure, legendary Relationship transitions and recognition, Battle arrangements, historical integrity, and iconostasis-inspired War Room presentation  

This specification carries the final approved Living War Room V1 policy. Routine initial calibration and unqualified source methods remain subject to technical validation. The design grants no runtime or deployment authorization.

Under the owner's 19 December 2026 vision update in [00](00-core-identity.md), the Grand Opening still reveals Relationships and Chronicle-linked history, but no longer Personality or Reputation, which are visible from the start. War Room challenges are among the league features through which players create their own drama.

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

The Living War Room gives Retainers meaningful reasons to act upon the history they have created through genuine Age of Empires II: Definitive Edition gameplay.

Official Events remain the heartbeat of the Empire: gathering friends, generating competitive Season glory and earning Gold. The War Room is a prestigious extension, not a second ordinary league or an always-on casual matchmaking service. Aim for a few memorable, deliberately arranged Battles between Events rather than a flood of additional Games.

An established rival can be challenged; a persistent underdog can overcome stronger opposition; a personal grievance can be confronted; companions can fight together and former adversaries can reconcile; Retainers can deliberately pursue trophies and extraordinary legendary recognition. The gameplay remains native AoE2. Its significance arises from the Retainers' actual histories.

History determines opportunity. Gold makes commitment meaningful. Mutual consent arranges the contest. The battlefield determines the result. The Chronicle remembers what follows.

## 2. System boundaries and explicit supersessions

| System | Role |
|---|---|
| Season Points (League Points) | Official Event campaign competition; no new War Room allocation |
| Power Rating | Existing competitive-strength authority; applicable War Room warfare contributes |
| Gold | Persistent wealth, earned principally through Events, spent on War Room opportunities |
| Statistics | Qualified canonical Game evidence |
| Personality and earned identity | Independent strategic tendencies and earned traditions |
| Reputation | Independent career renown; The Upset and Against the Odds earn Gallantry ([09 §11.5](09-reputation.md#115-player-driven-drama)) |
| Relationships | Independent directed Rivalry, Hostility and Bond; played contests add units and open stage IV ([10 §9.4](10-relationships.md#94-player-driven-drama), [10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)) |
| Council | Honours and grievances about a played stage IV contest ([15 §5](15-council-chronicle-living-history-integration.md#5-council-interaction-permanence-and-public-proceedings)) |
| Chronicle | Source-linked interpretation, private reflection and selective historical remembrance |
| Commendations, Distinctions & Honours | Independent recognition predicates, trophy succession and explicitly authorized legendary recognition |
| War Room | Authorized revelation, qualification, consent, paid challenge contracts, Battle arrangement and factual challenge records |

The War Room consumes authoritative outputs; it does not implement a competing social scorer, rating, record book, award engine, questionnaire engine, general-purpose currency or Event system.

### Superseded designs

- Periodic closure and re-veiling at Season boundaries; separate permanently competing Players and War Room navigation destinations.
- Legacy single-score encounter/rivalry eligibility; historical peak as current qualification; generic positive War Room Points, 0/3 scoring, universal War Room leaderboard and standing-based titles.
- Free or inexpensive new challenges; modest Honour commissioning fees; optional Gold wagers and winner-takes-purse settlement. The owner explicitly removed additional wagers from V1.
- Artificial scarcity through seasonal quotas, repeat cooldowns or compulsory intervening encounters. Gold expenditure is the primary scarcity mechanism; genuine consent, duplicate protection, evidence and existing progression safeguards remain binding.
- Former Relationship display names and absence of legendary Rivalry/Bond: see §4 and §7. Ordinary progression thresholds and independent reciprocity are retained.
- Earlier blanket exclusion of War Room warfare from Power Rating, winning streaks and The Unbroken; the owner explicitly includes applicable warfare and explicitly excludes both Trophy Races from those three systems.
- FFA elimination testimony remains the established FFA post-Battle ceremony. War Room contests are named independently.
- The former single-column hall and selected-pair-only thread composition, summary-only portrait action and separate contextual detail panel are superseded by §15's owner-directed redesign. Gameplay and disclosure authority remain unchanged.
- The former recognition-catalogue freeze is extended only for the three legendary Relationship reward families in §8. No general expansion or ordinary challenge medals are authorized.

Preserve issue #232's prohibition on new positive legacy War Room Point issuance. Preserve valid historical legacy balances and correction-only reductions under the existing contract; do not reallocate withdrawn historical credit to another winner. Preserve all independent legitimate records and economic effects of earlier Battles. This new specification does not activate or revive the legacy reward route.

## 3. Grand Opening and permanent access

The Emperor authorizes a shared inaugural opening no earlier than completion of official Event II. Event III or IV is the expected opening period, not an automatic trigger or a forced deadline. The Emperor may defer if qualified evidence or operational readiness is insufficient. Neither universal stage-III Relationships nor universal attendance is required. Do not tune Relationship progression to manufacture opening-day opportunities.

The Emperor checks readiness and performs the opening in Season administration, which no player sees (owner, 27 December 2026). A completed opening leads straight into the room.

Provide an appropriate readiness assessment: qualified source coverage, canonical Event settlement, availability of required revelation authorities and safe challenge capabilities. No premature disclosure of hidden Retainer progression merely to demonstrate readiness.

### 3.1 Four-act player journey

1. **The Opening of the Doors:** short shared ceremonial introduction to the chamber; the Players tab transforms into the War Room.
2. **The Nature of the Retainer:** present the Retainer's Personality tendencies and Reputation, already visible, within the ceremonial hall; connect to the existing profile rather than award or duplicate earned identities.
3. **The Company They Keep:** discover meaningful authorized directional Relationships, their independent tracks and historical context; distinguish current standing, historical peak, dormancy and pending verification.
4. **The Unfinished Business:** discover genuine qualified challenges, trophy holders, possible Honour opportunities and relevant Chronicle history. The Retainer may act, explore or leave without obligation.

The shared opening authorizes permanent revelation; each Retainer can complete or revisit the personal experience on their own time. Absentees are not penalized. Later entrants may access the opened chamber, discover whatever is genuinely available and see honest Developing, Unestablished or Pending states. Earned portraits, Distinctions and previously authorized records remain discoverable before opening. Do not grant artificial maturity or unlock hidden progression through portrait selection.

No reset of revelation, Gold, legitimate historical peaks or lifetime recognition at a Season boundary. Subsequent Convocations may be lightweight occasions for announcement, recognition and sanctioned opportunities; no mandatory recurring ceremony, new event-scoring programme or free entry override is established.

### 3.2 Access and veil

**No announcement before the opening (owner decision, 22 December 2026).** The Imperial Verdict never hints that a hidden Relationship has deepened. This replaces the earlier generic Tier III announcement, which would have broken the promise that Q11 and its answer stay private.

Apply authorization before all reads, narrative selection, visual signals, notification construction and challenge eligibility projection. Pre-opening outputs must not differ merely because concealed progression differs. This includes tile position, connection colour, badges, opportunity counts, tooltip wording, invitation availability, cached/API fields and Chronicle decoration.

After opening, every authenticated Retainer sees the current Relationships of the whole league (below), and each pair its own full history. Preserve separate private Chronicle leaves, raw notes, pending responses and source-specific consent. Internecine Strife remains secret/restricted; never disclose it through a public line, label or availability badge. An invitation may reveal only the terms necessary for informed voluntary participation under an approved projection, not the underlying private judgment.

**League announcement (owner decision, 21 December 2026).** When a Nemesis Challenge or a settling Grudge Match is accepted, the league is told that the pair's contest has escalated. Accepting is both players' consent; the message names the pair and the contest only, never stages, scores or evidence ([10 §17.2](10-relationships.md#172-the-veil)).

**When the league learns of a challenge (owner decision, 27 December 2026).** "A formal duel should be announced in the war room upon entering the war room. IF more challenges are made, the same window uppon entering the war room shall list them chronologically. to not have a lot of popups. If a higher challenge is created and accepted, then the whole league should be notified thorugh the banners handing from the main page notification area as well as the normal war room notification." A Formal Duel is announced "once accepted". After the opening this means:

- One window on entering the War Room lists every newly accepted challenge in order of time.
- An accepted higher challenge also hangs as a banner in the front page's notification area, for the whole league. Higher are the Nemesis Challenge, the settling Grudge Match, the Trial of Supremacy, legendary contests and Against the Odds (owner, 2 January 2027; [13](13-ui-ux.md#notifications)).
- From acceptance on, the Battles tab may name the challenge to everyone. An invitation that is open, declined or withdrawn is never named anywhere but to its two sides.

**Agreed terms (owner decision, 28 December 2026).** The map and settings of a Duel or a Special Warmup are private to its players and the Emperor until the Battle is played, that is until one of its Games has a readable recording or an official result. A cancelled Battle that was never played stays private. Afterwards every member may see them, like those of any played Battle.

**Until this is built,** the Battles tab names a challenge to its two sides once it is arranged, and to the rest of the league with the official result. That is the more reserved rule, and no challenge is possible before the opening.

All authenticated league Retainers may see approved Personality and Reputation profile summaries before and after the opening. **After the permanent authorized opening, every pair's current Relationships are visible to every authenticated Retainer (owner decision, 22 December 2026):** the track, the stage name in each direction, and dormancy, including feelings only one side holds. Numbers, units, thresholds and closeness to a next stage are never shown to anyone. How the pair came to stand there, with its evidence and private answers, is shown in full only to the pair. Chronicle books stay owner-private. Secret legendary Hostility, testimony, detailed evidence and hidden qualification remain restricted. Apply this across reads, caching, notices, invitations, narrative and visual connections.

## 4. Frozen Relationship terminology and qualification authority

The owner froze the following catalogue. Stage 0 is Unestablished. Each unordered pair still has six independent directions.

| Stage | Rivalry | Hostility | Bond |
|---|---|---|---|
| I | Friction | Grudge | Goodwill |
| II | Competing | Bad Blood | Fellowship |
| III | Rivalry | Enmity | Fealty |
| IV | Nemesis | Blood Feud | Shield Brother |
| V — legendary/exceptional | Archrival | Internecine Strife | Blood Sworn |

Blood Feud replaces Vendetta; it is a directional stage, not proof of mutual Feud. Fellowship now denotes Bond II, Fealty denotes Bond III, Shield Brother denotes Bond IV. Use stable identities rather than migrating numerical standing on account of renamed labels.

Ordinary I–IV progression, grades, caps, chronological evaluation, weakening, reciprocity, dormancy and evidence qualification remain governed by [10 — Relationships](10-relationships.md). Strengthening boundaries are not relaxed to unlock War Room opportunities. A played contest may supply one stage III reciprocity credit, and stage IV opens through an escalation and Q12 ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)). Ordinary accumulation cannot establish stage V in any track.

Use a trusted read-only projection of current independently verified directional standing, applicable reciprocal gates, valid incident references, historical peaks, dormancy, authorization and evidence/authority revision. Never use deprecated encounter scores, historical peaks alone, test fixtures or last-known pending standing for a new challenge. Reciprocity is not the same as equal directional numerical stages. A unilateral exceptional Hostility transition does not establish mutual Feud. Dormancy alone does not erase established standing.

## 5. Challenge catalogue and Gold expenditure

The table gives the approved initial whole-Gold fees and supported challenge formats. The numbers in use today, for the Formal Duel and the opening, are in [war-room.json](../../../functions/config/war-room.json) ([guide](../../design/war-room.md)).

| Challenge | Qualification summary | Native gameplay | Fee and payer |
|---|---|---|---|
| The Upset | Issuer Rivalry III+; established stronger counterpart | 1v1 | 50 issuer; opponent free |
| Formal Duel | Issuer Rivalry II+ | 1v1 | 60 issuer; opponent free |
| Nemesis Challenge | Issuer Rivalry III holding the stage IV units ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)) | 1v1 | 100 issuer; opponent free |
| Grudge Match | Issuer directed Hostility III+; to settle a grudge, mutual Enmity III holding the stage IV units | 1v1 | 60 issuer; opponent free |
| Feud | Both current Hostility III+ and independent mutual Feud gate | Best-of-three 1v1 | 100 issuer; opponent free |
| Trial of Supremacy | Reciprocal Nemesis IV or higher, independently qualified | Best-of-three 1v1 | 100 each |
| Brothers in Arms | Qualifying companions at Fealty III+ | 2v2, 3v3 or 4v4 | 100 each qualifying companion; free supporting participants |
| Against the Odds | Reciprocal Shield Brother IV or higher | 2v3 | 150 each of the two companions; free opposing participants |
| Fast Castle Race | No Relationship requirement | Comparable advancement timing contest | 200 initiator; 100 each other entrant |
| Wonder Race | No Relationship requirement | Native individual Wonder Race | 200 initiator; 100 each other entrant |
| The Last Contest | Reciprocal Archrival V | Single decisive 1v1 | 150 each |
| Battle to the Death | Current verified Internecine Strife V in issuer's direction | Single decisive 1v1 | 150 issuer; opponent free |

A plus sign means current stage at or above the specified minimum, subject to the independent challenge predicate and runtime authorization.

Fees buy an opportunity, not an honour, result, Relationship, handicap advantage or entitlement. No wagers, transferable purse, winner refund, routine War Room participation/victory Gold or generic War Room Points. Keep War Room handicap balancing separate from the paid Warmup handicap mechanism. Ordinary Events remain the source of campaign Points and principal Gold earnings. No new automatic Gold award for a stage crossing or legendary result.

War Room contests award no Season Points or Gold bounties, including streak-breaking Gold. Eligible warfare still changes streaks. Both Trophy Races are excluded from competitive streaks.

## 6. Ordinary Relationship-qualified contests

### 6.1 Rivalry — The Upset and Formal Duel

A verified Rivalry direction at stage II (Competing) or higher permits a Formal Duel against that specific counterpart (owner decision, 22 December 2026; previously III). It is one of the ways to stage III: once played it gives Rivalry 1 each way and may supply the one reciprocity credit a contest can give, while the other gates of [10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026) still apply. Identical current levels are not necessary. Agree map, eligible civilization choices and supported victory conditions; decide by authoritative ordinary warfare result.

The Upset uses applicable Rivalry and established stronger opposition through the existing relative-strength classification. Freeze relevant qualification at activation. Previous defeats can inform historical framing, with no minimum required.

Victory or defeat is recorded, with no dedicated new honour. Once played, The Upset gives issuer and acceptor Rivalry 1 each, and the issuer Gallantry 2, or 3 with victory; a Formal Duel gives Rivalry 1 each way ([10 §9.4](10-relationships.md#94-player-driven-drama), [09 §11.5](09-reputation.md#115-player-driven-drama)). Meaningful genuine conduct can independently qualify. An underdog can establish Rivalry without having previously won.

**Nemesis Challenge (owner decision, 21 December 2026).** When a direction holds the stage IV Rivalry units, its author may pay 100 Gold to challenge the counterpart. The counterpart meets it in the significant-event window; accepting escalates both directions to Nemesis IV and consents to the league announcement (§3.2), and declining costs nothing and is never labelled. After the match both players answer Q12, which sets whether the rivalry stays heated, cools to III, splits, or becomes a friendly rivalry with Fealty III ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)).

**Revenge offer (owner decision, 21 December 2026):** after a close loss to a rival, the War Room offers that player The Upset against the rival where its eligibility holds, announced through the significant-event window. It is an offer only, with the usual eligibility and Gold, and declining costs nothing. Its triggers are in [11 §8](11-chronicle.md).

### 6.2 Hostility — Grudge Match and Feud

A Grudge Match (named Grievance before 21 December 2026; renamed by the owner so it is not confused with a Council grievance) is a directed personal challenge arising from current independently qualified Enmity or higher, including legitimate exceptional Treachery, High Treason or Internecine Strife. It does not require the counterpart to hold Hostility. A Feud requires both current directions at least III and independent stage-III reciprocal history. An exceptional unilateral stage jump never supplies missing reciprocal conduct.

A Grudge Match is single 1v1. Feud is best-of-three 1v1 with a durable head-to-head victory record and one challenge identity and fee settlement.

Remember Feud in the Chronicle. A Feud gives no additional medal. Once played, a Grudge Match gives the issuer Hostility 1 and the acceptor Rivalry 0.5, and a Feud gives Hostility 1 each way ([10 §9.4](10-relationships.md#94-player-driven-drama)). Independent ordinary gameplay effects still qualify under their own rules.

**Settling the grudge (owner decision, 21 December 2026).** When both hold Enmity III toward each other and the stage IV units, either may pay for a Grudge Match to settle it; the other accepts in the significant-event window, and the league is told (§3.2). After the match both answer Q12 "Is the grudge settled?": neither gives Blood Feud IV both ways, both cool to Bad Blood II, and one settled side cools alone while the other becomes Blood Feud IV ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)).

### 6.3 Bond — Brothers in Arms

Brothers in Arms enables two, three or four established companions to fight together in 2v2, 3v3 or 4v4 warfare against consenting Retainers. Each qualifying companion pays 100 Gold. Opposition may participate without any qualifying Bond. Their independently eligible Statistics, competitive career, Relationship and other Living History effects remain available.

Every pair among formally participating companions must qualify at Fealty III+ in at least one independently qualified direction with applicable reciprocity. Once played, it gives Bond 0.5 between each pair of companions ([10 §9.4](10-relationships.md#94-player-driven-drama)).

**The Shield Brother gate (owner decision, 21 December 2026).** When two companions both hold Fealty III toward each other and the stage IV units, winning their Brothers in Arms together opens Q12 (owner, 2 January 2027; after a loss both stay at Fealty III and may try again) "Would you stand beside them again, whatever comes?". Both yes gives Shield Brother IV both ways and opens Against the Odds; one yes raises that direction only; neither leaves both at III ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)). Supporting allies and opponents are free. Only formally qualifying companions pay. All participants remain eligible for their independent gameplay effects.

The purpose extends beyond the initiating fellowship. Two opponents with an established Feud may deliberately agree to fight alongside each other against a fellowship. Genuine beneficiary-specific assistance can independently qualify Bond and H3 reconciliation, weakening the helper's directed Hostility. Receiving help, team assignment, agreement, winning together and fee payment do not alone qualify reverse effects. The Feud ceases to be current if either required direction regresses below III; its history remains. Former enemies may eventually become Shield Brothers through genuinely earned development.

## 7. Exceptional Relationship transitions

The owner approved an exceptional culmination for each track. Preserve a single chronological historical evaluator. These are narrow source-bound exceptional transitions, not new ordinary points routes. Preserve correction, directionality, valid peaks, independent evidence, chronology, capacity and surplus protections. A fee alone, a title, an unsupported detector or a routine result never establishes a legendary stage.

### 7.1 Trial of Supremacy and Archrival

The Trial is the ultimate contest of ordinary Rivalry. Both rivals must have independently attained Nemesis IV (or qualified legendary standing for subsequent Trials); both pay 100 Gold and agree to a best-of-three 1v1 series. No additional reward for winning the ordinary Trial. The purpose is to settle or reaffirm a great Rivalry.

A valid series ends when one Retainer wins two Games. Preserve one canonical Battle/Match with up to three Games. A 2–0 score alone does not prove decisive superiority; a 2–1 alone does not prove extraordinary parity. Use qualified independent competitive conduct, comparative performance and actual series context. Do not equate army requests or duration alone with competitive parity.

Offer a dedicated **Judgment of Supremacy** Chronicle reflection to both Retainers after every valid completed Trial. Use the existing structured invitation service and applicable review/confirmation/privacy contracts. Each response is independent and voluntary; provide uncertainty, defer and decline. Do not reveal progression mechanics, private counterpart answers or optimization targets.

| Qualified outcome | Product direction |
|---|---|
| Genuinely decisive superiority | Conclude the dominant Retainer's established Rivalry in that direction |
| Defeated Retainer independently acknowledges superiority and considers Rivalry settled | Their direction may also conclude |
| Defeated Retainer remains determined despite acknowledged superiority | Their direction may remain established |
| Exceptionally close, independently supported competition with neither Retainer establishing convincing overall superiority; both reaffirm the Rivalry | Exceptional Archrival V in both directions |
| Ordinary, uncertain or incomplete result | No unsupported exceptional transition |

Qualified decisive superiority concludes the victor's direction to Competing II without another answer. The defeated Retainer's direction concludes only on explicit acknowledgment and settlement. Clear stale unfinished strengthening for each concluded direction and preserve valid peaks and reciprocity. Reciprocal Archrival requires independently qualified extraordinary parity and both reaffirmations. Outside this exception, ordinary protected regression and source requirements remain.

A close Trial may independently strengthen ordinary Rivalry or counterbalance unfinished weakening within existing limits. No automatic ordinary units for acceptance, victory or multiple Games. Archrival is exclusively exceptional, requiring both current qualified directions and extraordinary evidence plus mutual reaffirmation, not another accumulated-unit threshold. A single ordinary or ambiguous Trial should leave Nemesis unchanged unless independent ordinary effects qualify.

Offer one dedicated Judgment of Supremacy reflection per Retainer after each valid completed Trial. Deduplicate overlapping skill or contest reflection, preserve strict exceptional priority and treat it as a binding question, asked without a limit ([11 §10.1](11-chronicle.md)).

### 7.2 Internecine Strife

Retain the approved strict Treachery/High Treason proof, actual victim's binding judgment, exceptional capacity allocation and chronological effect. Internecine Strife arises only through a qualifying major exceptional incident when the affected direction is already Blood Feud IV. High Treason remains a specialization of Treachery, not a duplicate escalation.

No mutual legendary standing required. Preserve secret treatment and consent boundaries. It unlocks the exceptional Battle to the Death opportunity described in §8, not automatic material reward, punishment or name change.

### 7.3 Against the Odds and Blood Sworn

Against the Odds is the ultimate Bond challenge, not an ordinary equal-sized match against higher ratings. Exactly two reciprocal Shield Brothers, each committing 150 Gold, undertake a genuine 2v3 against three willing human Retainers.

Use supported native Random Map warfare, locked teams, comparable standard conditions and genuinely demanding opposition. Both companions must meaningfully participate. No manufactured victory against absent, colluding or materially weakened opponents. Technical invalidity remains subject to ordinary review, not automatic recognition.

The owner explicitly permits native handicap scaling where needed. Recommend strength-informed settings with sufficient difficulty to preserve genuine numerical adversity, agreed and frozen before play. The challenge is not a paid Warmup handicap purchase. Do not treat native handicap labels as proof of actual application; require reliable participant-bound source evidence. Avoid arranging three extremely weak opponents as an easy route to legendary Bond. Exact imbalance and handicap calibration, comparable rating treatment and meaningful participation methods require validation.

**Owner decisions (21 December 2026):** these supersede conflicting text above.

- **Handicaps for Gold.** Either side may spend Gold to load the scales: the two companions for themselves, the three opponents for themselves. Prices and the allowed handicap levels live in the Gold economy config and need owner approval. The handicap is fixed before play and counts only when the recording shows it applied to that participant; otherwise the Battle is held for review.
- **Rating-gap blocker.** The challenge cannot be issued against opponents whose average Power Rating is more than a configured gap below the companions' average. The gap is set in config with owner approval: 100 points at launch (owner, 24 December 2026). The Emperor (admin) can override the blocker for a single challenge, and the override is recorded.
- **Issue and sign-up.** The two companions issue the challenge in the War Room. It appears as an announcement in a floating window, the first thing players meet on entering the War Room, and stays until three opponents have signed up or the challenge lapses. Three human Retainers sign up to oppose it.
- **Sound.** Announcements of significant events carry an epic sound. It is built near launch, once the announcement framework is in place ([13](13-ui-ux.md)).

Once played, the challenge gives Bond 1 each way between the two companions and each Gallantry 2, or 3 with victory ([10 §9.4](10-relationships.md#94-player-driven-drama), [09 §11.5](09-reputation.md#115-player-driven-drama)). A genuine independently qualified victory establishes Blood Sworn in both directions for the two companions; defeat has no automatic Bond penalty. The qualified deed supplies the transition without mandatory Chronicle reflection. Recognize the extraordinary shared accomplishment in both Chronicles and through the legendary recognition family in §8. Supporting opponents remain eligible for ordinary independent effects.

### 7.4 Legendary persistence and regression

Legendary current standing can evolve independently by direction. Retain the historical deed and valid peak even if current standing later regresses. Ordinary strengthening must not create unlimited reserve at the terminal stage. Proposed initial downward boundaries: Archrival → Nemesis five qualifying weakening units; Blood Sworn → Shield Brother five; retain approved Internecine Strife → Blood Feud four. No inactivity-driven decay. The special Trial conclusion route is separate. Exact exceptional capacity, re-establishment and regression handling are outstanding calibration/implementation requirements, not permission to change existing rules indiscriminately.

## 8. Legendary endgame and recognition

The owner expressly expanded recognition for legendary Relationships. The following three families are the only new legendary recognition routes contemplated by this specification. They amend the prior frozen catalogue in [14 — Commendations, Distinctions & Honours](14-achievements-awards-honours.md); do not broaden other awards or relax the Main Event exclusivity of its eight warfare medals.

### 8.1 The Last Contest — The Unrivalled

Reciprocal current Archrival V qualifies The Last Contest. Both must consent to one decisive 1v1 Game and pay 150 Gold each.

The owner approved **The Unrivalled** as the victor's epithet. It recognizes victory over a legendary rival, not universal superiority or an undefeated Season. A lifetime earned entitlement subject to valid original qualification; subsequent ordinary defeat does not revoke it. Preserve voluntary equip rules and existing account identity. Record the specific defeated rival and qualifying Battle as provenance, even though the epithet itself is not personalized.

The Last Contest closes one qualifying historical chapter. Both legendary final contests allow one entitlement-bearing final contest per qualifying historical chapter and an optional concluding reflection. Preserve Relationships and durable history. Use deterministic chapter identity and consumption.

### 8.2 Battle to the Death — [Retainer name]-Slayer

A Retainer with current qualified Internecine Strife may issue a final Battle to the Death to the specific counterpart. Unilateral qualification is sufficient; mutual legendary Hostility is not required. The name and consequence concern fictional in-league Retainer personas only.

The owner approved the central concept: the victor earns a personalized **[defeated Retainer name]-Slayer** epithet; the defeated Retainer must adopt a different league display name while retaining League Points.

Approved product contract:
- Explicit informed mutual agreement to the name consequence before activation; no compulsory acceptance, loss of name for refusal, expiry or no-show, or real-world name/account change.
- One decisive 1v1 Game. The issuer alone pays 150 Gold.
- The loser retains the stable internal player/account identity, earned League Points, Gold after legitimate expenditure, Power Rating subject to ordinary result treatment, Statistics, Personality, Reputation, Relationships, earned portraits, honours and Chronicle. Do not create a replacement account or erase career history.
- Freeze the defeated Retainer's historical display name at the qualifying contest. Preserve historical name snapshots and a stable alias association. Retired persona names should not be reassigned to another Retainer. Preserve privacy and ordinary identity/content moderation.
- Grant the personalized epithet only after authoritative valid competition and applicable name-retirement settlement; permit voluntary equip. Store a stable source-bound entitlement, not an editable free-text title. Do not generate repeated slayer entitlements from the same historical chapter.
- No automatic Relationship erasure; final chapter remains remembered. Establish a precise historical chapter/consumption rule before enabling repeat legendary finals.
- If eligibility or result is disproved, suspend affected entitlement/name-retirement effects and provide an auditable, neutral remedy. Do not force cascading identity changes without a reviewed correction procedure and the affected Retainer's participation. Preserve valid original history and account continuity.

Bind explicit advance persona-retirement consent, stable account and aliases, and reviewed neutral remedies. Rename timing and recovery are implementation details. Refusal, expiry, no-show and technical uncertainty carry no name consequence.

### 8.3 Blood Sworn — legendary High Distinction

Each companion in a qualified Against the Odds victory earns The Blood Sworn lifetime High Distinction independently of subsequent current standing. Preserve the original qualifying Battle and correct entitlements if original qualification is disproved.

No additional ordinary challenge medals, generic War Room titles or medal witness exceptions. The new legendary recognition routes use their own qualified contest and Relationship evidence, not the eight warfare-medal endorsement path. Reuse the common recognition registry and profile/nameplate rules.

## 9. Trials of Honour — Trophy Races

Both Races are prestigious Gold-funded open challenges: 200 Gold for the initiator and 100 Gold for each additional participating Retainer. They do not require Relationship qualification. The initiator proposes terms and dates; other Retainers can join subject to capacity, verified agreement and funds. The existing trophy holder may be invited but is never obliged to defend possession in person or penalized for declining. No optional wagers or refund for victory.

Ordinary independently eligible Games continue to qualify for existing trophy possession without Race entry or expenditure. Winning a Race is distinct from claiming the trophy.

### 9.1 Fast Castle Race

The owner approved the same agreed civilization for all entrants. Recommended initial template: two to eight human Retainers, comparable standard Dark Age start and resources, approved standard-start map, normal applicable speed, native treaty covering the proposed 20 in-game-minute competition window. Exact supported lobby settings, comparable map/start scope, end-of-window recording procedure and timing semantics require authentic source validation.

Winner: fastest qualified Castle Age timing within the agreed window. This is a timing contest, not a native conquest result. Do not fabricate an official military winner, defeat or advancement from a research request. Retain honest qualified projected timing semantics where the existing recognition contract admits them (research duration, cancellation, opportunity and coverage). Incomplete or ambiguous timing cannot establish a winner; exact tie or no qualified finisher handling requires final calibration (recommended joint contest result or no winner rather than arbitrary tiebreak).

Existing Fast Castle Trophy rules remain authoritative: 17:00 or faster comparable qualified standard-start timing, Season maturity, fastest eligible performance, incumbent retained on exact tie. Existing maturity and no-incumbent tie candidates remain as specified in the honours document. A Race victory need not satisfy the trophy threshold or surpass the incumbent. Ordinary Games may transfer possession independently.

### 9.2 Wonder Race

The owner approved free civilization selection within the agreed supported pool. Recommended initial template: two to eight human Retainers, individual competition in native Wonder Race mode, comparable standard starts/resources and agreed supported settings.

Use independently qualified native victory and required ownership/victory-method evidence. Do not substitute fastest construction or ordinary official winner for verified Wonder victory.

Preserve the Wonder Trophy ordering: number of personal verified Wonder-victory Games first, then total Wonder points; at least one personal verified Wonder victory required. Existing point values:

| Independently qualified accomplishment | Wonder points |
|---|---:|
| Completed own Wonder | 0.5 |
| Personal Wonder victory | 2 |
| Qualified allied Wonder victory | 1 |
| Victory in an official sanctioned Wonder Race | 3 additional |

The three-point sanctioned win bonus is owner-approved. Components remain independently qualified, canonical Game deduplicated and correction-aware. Do not infer the base components from the bonus. Preserve incumbent/tie rules and Season archive from the honours specification. Sanctioned race eligibility disproved on correction removes the dependent bonus without erasing independently valid ordinary Wonder facts.

### 9.3 Race integrity

No new trophy, purchased trophy possession, arbitrary record replacement, or mandatory current-holder participation. Both Races are explicitly excluded from Power Rating, Gold winning streaks and The Unbroken. Eligible Statistics, Distinctions, trophies, earned identity and other independently qualified history remain possible under applicable context methods. Do not convert an economic race into a warfare result merely to reuse a scoring path.

## 10. Battle and cross-system eligibility

War Room warfare is genuine competitive gameplay, distinct from an Event Warmup or Main Event. It may be arranged around an Event evening or independently. One canonical Battle must not simultaneously be a War Room challenge and an ordinary scoring Event Battle. Preserve stable Game/Battle/Event or equivalent occasion identities, participant mapping, accepted conditions, canonical playing time, result revisions and source provenance.

| System | War Room warfare | Trophy Races |
|---|---|---|
| Statistics | Eligible | Eligible applicable evidence |
| Power Rating | Eligible under existing qualified method | Excluded |
| Winning streak | Eligible under existing qualified chronology | Excluded |
| The Unbroken | Eligible applicable non-FFA Games | Excluded |
| Personality / earned identity | Independently qualified | Independently qualified where applicable |
| Reputation / Relationships | Independently qualified | Independently qualified where applicable |
| Chronicle | Eligible history | Eligible history |
| Ordinary Distinctions / records / trophies | Independent qualification | Independent qualification |
| Eight warfare medals | Excluded — Main Event exclusive | Excluded |
| Legendary rewards | Only specific approved contracts | Not applicable |
| Season Points | No | No |
| Ordinary Gold rewards | No, including streak-breaking bounties | No |
| Legacy War Room Points / wagers | No | No |

Use existing Power Rating authority, not a second rating. Uneven-team and applied handicap treatment for Against the Odds requires a validated applicable rating method before enabling affected competitive effects. Do not assume ordinary equal-team calculation is appropriate. Preserve Battle-based Gold winning-streak chronology and Game-based Unbroken epithet: a series is one Battle, not three separate streak increments; independently eligible decided Games apply to The Unbroken under its own policy.

All real participants, including free supporters and opponents, are eligible for independent effects when their actual conduct and format qualify. An invitation, acceptance, fee, team assignment or result alone gives nothing. Once played, each chosen contest gives its fixed effect in [10 §9.4](10-relationships.md#94-player-driven-drama), at most one per occasion, pair, track and direction, inside the Event and Season caps; Trophy Races give none. Bind standalone War Room occasions into the existing Event-scoped contribution/reciprocity and Chronicle allowance model without multiplying allowances by Games, replays or overlapping challenges. The precise binding is an implementation dependency; it must not create an alternate progression engine or silently manufacture Event credits.

## 11. Correspondence, dates and Battle arrangement

Reuse Round Table correspondence conventions, canonical Battle creation, recording upload, result confirmation and Treasury mechanisms. Do not create another full Event journey or require routine Emperor approval.

### 11.1 Player journey

1. Select an authorized opportunity from the War Room hall or Trophy Race area; review historical significance, qualification, rules and fees.
2. Propose eligible participants, native format and settings, and several possible dates/times. Recommended maximum five initial proposals. Show exact payer amounts and remaining available Gold.
3. Issue sealed correspondence; reserve the issuer's agreed fee. The recipient reads the full terms and chooses an offered date to accept, requests alternate dates or declines. No decline penalty or narrative of cowardice.
4. For team/Race arrangements, required entrants mark their availability; confirm a mutually available date and roster. All affected participants explicitly consent to their own fees and material conditions. No captain spends another player's Gold.
5. Verify current required qualification, funds, identity, authorization, compatible format and terms; activate the challenge once all requirements are satisfied. Issue Battle Orders with agreed date/time, format, map, victory rule, civilization constraints, handicap if applicable, roster and fees.
6. Play the genuine agreed native AoE2 Game(s), submit original recordings through the existing Battle experience and establish authoritative result.
7. Resolve challenge outcome, accounting, independent competitive effects and recognition; record the factual undertaking and select appropriate Chronicle remembrance.

Date proposals are part of the challenge scroll, not a separate mandatory calendar application. Display local times while preserving authoritative time zone and playing window. Counterproposals or material changes require renewed consent; recheck current qualification for newly activated/materially changed contracts. For unchanged previously valid activated challenges preserve SOC-032. Rescheduling must preserve accepted identity, existing evidence and consent; no duplicate Battle or fee.

### 11.2 Lifecycle and expiry

States: Available, Invitation pending, Counterproposal, Accepted/activated, Arranged, In play, Awaiting evidence/result, Verified/resolved; terminal declined, expired, cancelled or invalidated with appropriate historical audit. Pending/disputed is not a competitive defeat.

Initial operational defaults proposed for testing: seven-day invitation response window, 30 days for single-Battle completion, 45 days for a series, mutually agreed extension up to 30 days, up to three pending outgoing invitations and two active challenges per Retainer. These are operational safeguards, not intended scarcity quotas; keep only limits needed for duplicate/conflict prevention and manageable scheduling. Do not apply a seasonal challenge quota or mandatory cooldown. Decline/withdrawn correspondence should not be repeatedly sent against a recipient's wishes; permit suppressing unwanted invitations.

A time limit passing does not prove a Battle was unplayed. Protect genuine in-flight uploads, offline play, known pending recordings, unresolved source/result/roster dependencies and legitimate delayed submission. Use existing occurrence and review authority before closure/refund. Do not silently cancel a Game already played or decide a series from its first Game. Two valid series wins end best-of-three; an abandoned partial series has no manufactured challenge winner. Preserve all genuine independent Game evidence.

## 12. Treasury and integrity

Use existing persistent Gold Treasury and versioned economy terms. The owner-set prices in §5 are initial V1 values intended to preserve Event focus; balance remains adjustable after testing. No new currency, wager escrow/purse engine or participant-to-participant Gold transfer.

Approved settlement rules:
- Reserve the initiating fee at invitation; reserve each other liable entrant's fee on explicit acceptance/join. Use available rather than gross balance; protect against double spending with Warmup purchases and concurrent challenges.
- Decline, unaccepted expiry or verified cancellation before genuine play releases applicable reservations. No punitive forfeiture for refusal or no-show.
- Spend agreed participation fees once genuine competition begins under authoritative evidence; not merely because scheduled time passes. No winning refund or withdrawal loophole after legitimate play. Technical restarts of the same authorized challenge cannot charge again. Incomplete/invalid/disputed evidence requires hold and review, not assumed completion or penalty.
- Close or settle idempotently; audit source/authority revision, original amounts, participant consent, reservation, release, spending and any signed correction. A correction disproving original activation authorization reverses challenge-dependent fees as applicable.
- Exact shortfall/reversal behavior, partial-series fee disposition, abort/restart and disputed/corrected fee settlement must be integrated with the existing Treasury rather than creating new debt or automatic penalties.

Retain one active contest identity per relevant pair/group/opportunity as appropriate; no simultaneous duplicate activation or multiple settlements from one canonical Battle. Several historical themes may coexist but one Battle has one principal challenge. Ordinary independent recognition remains available. Gold cost replaces artificial scarcity, but cannot alone prove honest competition; retain result integrity, meaningful participation, duplicate-source checks, anti-collusion and independent source methods.

## 13. Pending authority, historical corrections and audit

Preserve SOC-030–041 and applicable chronological/correction contracts without weakening them.

- A pending required current stage blocks new invitations and new activation, even if last verified historical standing was sufficient. Label pending honestly; unaffected independently verified opportunities remain available.
- A fully activated, originally valid challenge may continue through mere later uncertainty. Ordinary subsequent stage evolution does not retrospectively disprove its activation; new contracts require current authority.
- Definitive proof that original activation lacked qualification invalidates the dependent competition, blocks further dependent progression/rewards and corrects completed affected outcomes. Preserve genuine Games, valid official Battle results, independent League Points where originally applicable, independently earned recognition and historical facts.
- Deterministically correct affected challenge records, exceptional transitions, Race bonus, entitlements and fees, including closed-Season recognition/archives as applicable. Preserve original published snapshots and appropriate audit; notify affected Retainers neutrally. Apply SOC-038/039 traceable correction and direct notice where applicable, without exposing restricted private evidence or implying misconduct.
- Legacy standings/titles remain subject to existing correction obligations even though no new universal standing is introduced.
- Awarded physical prizes require auditable human organizer review; hold controllable undelivered fulfillment for review where applicable. No automatic reclamation, transfer, replacement or financial remedy.

Do not turn an unrelated result/source failure into a global halt. Retain independent processing and local retry. Synthetic tests validate behavior, not genuine source readiness.

## 14. Chronicle and Record of Deeds

The Record of Deeds is the factual personal record of authorized War Room activity: accepted/arranged contests, completed victories and defeats, series results, legitimate cancellation/incomplete outcomes and corrected status. Private sent/received/refused correspondence is not a public failure tally. No universal War Room ranking or composite score.

The Chronicle remains the independently approved selective literary history. Connect opportunities to relevant authorized actual history. Prioritize exceptional transitions, remarkable underdog victories, great Feuds/Trials, genuine reconciliation, Blood Sworn accomplishments, trophy succession and legendary finals. Do not publish every administrative action or imply feelings/motives from labels. Keep Battle versus Game terminology accurate. Preserve historical date of deed and actual later qualification/recognition date.

One standalone War Room challenge forms one equivalent Event allowance occasion without becoming a scoring Event. Chronicle questions follow the classes of [11 §10.1](11-chronicle.md) across the occasion: The Recognition (Q11), Judgment of Supremacy (Q09) and The Reckoning (Q12) are binding, and a legendary final contest offers both players The Last Word (Q10), a short reflection. A Game in a series cannot create another allowance. Preserve source binding, voluntary answers and private responses.

FFA elimination testimony is exclusively the existing FFA ceremony. Use Formal Contests, Grudge Matches, Feuds, Shared Endeavours, Trials of Honour, The Last Contest, Battle to the Death and Record of Deeds for this chamber.

## 15. War Room visual identity and complete player experience

**Owner-directed redesign, 11 December 2026.** The iconostasis is the interface, not a decorative roster. This revision supersedes the earlier one-column wings, selected-pair-only thread presentation and contextual action panel. Preserve the existing authorized functional framework. The [Retainer Identity & Living War Room creative companion](12a-retainer-war-room-creative.md) governs artistic execution consistent with this section.

### 15.1 Navigation transformation

Before opening, the Players tab is a warm brown, crafted wood and aged-gold Retainer Gallery, with all portraits large in one row and the chosen Retainer's profile below it in the same page. The selected Retainer's Personality and Reputation summaries appear in the personal profile. Relationships are entirely absent, including empty placeholders and concealed progression teasers. No hidden information is exposed.

**The temporary trophy box (owner, 25 December 2026).** "Trophies stays hidden until they are unlocked. Grand reveal should not block it." Before anybody holds a trophy, neither the page nor its data mentions one. The first holder of the Season brings a box to the Players tab, hanging above the middle of the portrait row: that trophy with its holder and record, and the other one as an outline marked "Unclaimed", with no holder, no name and no requirements. When the second is won, both show. If a correction leaves both without a holder, the box disappears again. At the Grand Opening the box goes and the War Room shows them (§15.2). Nothing else of the War Room appears early.

At authorized activation, that same navigation destination becomes **War Room**. Do not retain a competing Players tab. Preserve direct profile access, earned identity, the existing detailed profile, Personality, Reputation, honours, collections and private Chronicle access subject to their own permissions. The Grand Opening may reveal the central axis, portraits, trophies and authorized connections; support reduced motion and do not require a repeated ceremony.

### 15.2 Composition — the Imperial Iconostasis

- One continuous architectural monument with exactly three principal architectural sections: left Retainer wing, dominant central ceremonial axis, right Retainer wing. Each wing has **two portrait columns, filled in horizontal rows of two**, extending downward for larger rosters. Balance odd rosters without fictional members or artificial empty player frames.
- Preserve AoF's existing black stone/marble and imperial red identity. Aim for ambitious medieval imperial symmetry, architectural depth, shared cornices, carved mouldings, pilasters, arches and continuous alignments rather than isolated dashboard cards. Use secular imperial iconography. Composition, hierarchy and interaction come first; final colours, pigments, textures and ornamentation can be refined later.
- The Emperor is the architectural and ceremonial centrepiece at the upper centre, substantially larger than ordinary Retainers, with distinct imperial ornamentation. Preserve the same legitimate profile, Relationship and Challenge interactions as other participating Retainers; no change to eligibility.
- Immediately beneath the Emperor, display Fast Castle and Wonder trophy emblems, actual current holder portrait/name and qualified record (Castle timing; verified Wonder victories and applicable points). Selecting a trophy opens its details and approved Race opportunity. Unclaimed or Pending states are honest; trophy holders may also appear in ordinary Retainer positions.
- Beneath the trophies, reserve **Deeds of Renown** for rare independently qualified honours, significant deeds and authorized historical developments, linked to the Chronicle. No new grants, fabricated significance, public accusations or routine activity feed. A quiet or empty state is legitimate.
- Below the iconostasis, integrate the **Challenge Board** on the left and **Forged Relationships** on the right, with the central ceremonial hierarchy retained. Keep the header in black marble, including the incoming gauntlets (§15.6).
- Preserve stable identity placement, readable names, selected portraits, equipped epithets and authorized honour cues. Do not rank portrait positions by strength or hidden progression.

### 15.3 Relationship colours, network and seals

The hall is uncluttered at rest. The authorized relationship network becomes a voluntary conspiracy-board-like overlay when toggled: All displays connections across the league, not only the selected Retainer; independently toggle Bond, Rivalry and Hostility. Hover, keyboard focus or selection emphasizes that Retainer's connections while all other displayed threads become faint. Clicking the portrait also opens the full profile (§15.4). Preserve selection and toggle state upon closing.

Use simple curved threads with distinctly different colour, line style and progression-dependent flair for each track; preserve directionality, accessible labels and distinguish simultaneous tracks between the same pair. Route threads behind portrait windows, never across or obstructing portraits, names, seals or Challenge controls; do not intercept their interactions. The visible authorized milestone should be apparent from the thread without exposing hidden numbers. Do not imply reciprocity, current verification or maturity that is not supported.

**Replaced (owner, 27 December 2026):** portraits and windows carry no relationship colour; medallions and cords tell it ([13](13-ui-ux.md)). Formerly: the viewer's disclosed relationship with a Retainer determines the surrounding architectural colour of that Retainer's niche and profile frame: red for Rivalry, black for Hostility/enemy, blue for Bond, sandstone for neutral/unestablished. Preserve the portrait artwork and unique imperial ornamentation. Distinguish black Hostility from the ambient black stone; use non-colour cues and accessible contrast. Simultaneous relationships must remain represented, not concealed by a single primary colour. Exact mixed-track colour precedence is not frozen by this amendment.

Show authorized established relationship seals from stage III onward at the lower-right corner of the portrait. Represent simultaneous qualifying seals without masking one another. Selecting a seal opens the profile directly on the Relationship slide.

**Visibility boundary:** the network and register show the league-wide view of §3.2: every pair's current track and stage in each direction, including one-sided ones. The full history behind it stays with the pair ([Relationships](10-relationships.md)). Where a standing is not verified, keep the honest Pending state. Never use scores, secret legendary status, private testimony or pending evidence to influence placement, line appearance, ranking, counts, affordances or narrative.

### 15.4 Full Retainer profile and Relationship slide

Each Retainer has three distinct interaction surfaces: (1) portrait and name open the complete existing profile, (2) qualifying relationship seal opens its Relationship slide, (3) a separate Challenge button beneath the portrait opens the dedicated Challenge window. Own portrait opens the full personal profile, without a self-challenge action.

The profile opens as a generously sized floating window, retaining the personal portrait interior, existing Personality sliders, Reputation, honours and other approved profile information. Its surrounding frame inherits the authorized viewer-relative relationship colour; do not recolour portrait artwork. It should feel like an elaborate personal portrait rather than an account settings window.

After authorized opening, add a separate Relationship slide to the profile for every other Retainer, even without an established relationship. The top shows both portraits with applicable emblems between them: crossed swords for Rivalry, shield for Bond, skull for Hostility/enemy. Represent coexisting tracks and authorized directions faithfully. Below, show three rows of progression, one for each track, with the four public milestones, approved titles, artwork and descriptive meaning, attained and unattained states and honest current standing. Stage IV must appear to be the natural culmination. No fifth placeholder, silhouette, question mark, hidden threshold, teaser or numerical progress; a fifth stage appears only upon actual authorized discovery, with the narrower secrecy rules for Internecine Strife preserved. Below the progression rows, show relevant authorized shared history that actually contributed to the relationship, linked to its source or Chronicle where permitted; not a dump of all encounters. For other pairs, show the current stages of §3.2 without the contributing history.

### 15.5 Challenge window

The separate floating Challenge window is reached directly from the button under the portrait; no profile navigation required. Present only the approved challenge types that are open with this Retainer ([13](13-ui-ux.md)), format, conditions, payer and Gold cost, available balance where authorized, and existing consent/date negotiation and confirmation flow. Use **Throw the Gauntlet** for issuing a challenge. Show the shared factual challenge history at the bottom, also in the incoming-invitation response state. Use existing challenge rules and authoritative data; no new types, formats, prices, eligibility or payments. Do not expose hidden eligibility reasons or threshold proximity.

### 15.6 Incoming invitations — the thrown gauntlet

Place one individual gauntlet per pending incoming challenge invitation on the right of the black marble header, with the challenger's name beneath. Selecting it highlights the challenger in the iconostasis and opens the dedicated Challenge window in its approved invitation-response state. After response, remove the pending gauntlet according to authoritative invitation status and retain the record in the Challenge Board. Preserve date counterproposals and all existing consent/fee semantics. A subtle one-time gauntlet landing animation on receipt is an optional creative refinement; no persistent flashing, replay on every render or disregard for reduced motion.

### 15.7 Challenge Board and Forged Relationships

The left-hand Challenge Board gives access to upcoming and past challenges, using existing authorized records and actions. The right-hand **Forged Relationships** section gives social recognition to developed relationships across the league. Feature up to five distinct Retainer pairs; show every disclosed established track for each pair. Order by the highest publicly established milestone, breaking ties by the most recent authorized meaningful development; never rank using hidden scores, secret status or unauthorized history. A smaller/empty selection is legitimate.

Selecting a featured pair opens its authorized full progression presentation; **Explore all relationships** opens a floating register of established relationships with filters for Bond, Rivalry, Hostility, individual Retainer and the viewer's own relationships. Third parties see the current stages of §3.2, not the pair's private history. Do not duplicate the social evaluator or create a new leaderboard, score or reward.

### 15.8 Interaction, responsiveness and delivery

One floating window at a time; closing restores War Room position, selection, thread settings and focus without changing the composition. Preserve mobile legibility, keyboard/touch access, accessible list and pair-detail alternatives, contrast and reduced motion. Accommodate larger and odd rosters, multiple incoming gauntlets and leagues with no established relationships. Do not disclose unrevealed data through disabled controls or UI placeholders.

Reuse the existing authorized projections and approved components. Demonstrate the complete composition and interactions in isolated new, developing and mature Silver March league states, including simultaneous tracks, multiple invitations, dense network, quiet ceremonial space and independently Pending sources. Composition and functional usability precede final texture, ornament and artwork production. Presentation fixtures are not genuine qualification evidence. Exact rendering, breakpoints, mixed-colour treatment and assets remain bounded execution work; preserve owner experience acceptance and the separate deployment/activation gates.

## 16. Season continuity and balancing

Gold and revealed history persist across official Seasons. Lifetime recognition retains its own independent entitlement rules. Current Relationship standing and eligibility can evolve; valid historical peaks remain. Season trophy possession and The Unbroken follow their own Season-specific rules and archive historical recognition. No automatic closure or fresh revelation.

The owner expects few high-quality War Room Battles, particularly after the early opening. Example economy under prospective ordinary Event configuration: one lost Warmup plus genuine Main Event service yields 25 Gold before other bounties; winning both against equal opposition yields about 100 Gold before additional bonuses. After two to four Events, a developing player may afford one smaller challenge while a prosperous player must still make a deliberate choice about a 200-Gold Race. These are illustrative estimates, not guaranteed balances or active economy promises.

Maintain one common owner-facing AoF Balance & Customisation surface alongside the existing economy configuration and guide. Editable versioned prices, timing parameters, difficulty/handicap calibration, applicable source methods and legendary regression thresholds should not require routine application-code changes. Numerical settings cannot bypass consent, source proof, privacy, independent reciprocity or required judgments. Changes prospective by default; preserve previously accepted terms. Explicit owner authority is required for retrospective policy recalibration.

## 17. Integration dependencies

| System | Required bounded integration |
|---|---|
| Personality / Reputation | Authorized permanent revelation, profile summaries and format-specific evidence |
| Relationships | Frozen labels, stage-V exception paths, directional Trial conclusion, current qualification projection and correction-aware historical evaluation |
| Council | Declarations about a played stage IV contest, sealed by its two players |
| Chronicle | Four-act connections, dedicated Trial reflection, legendary remembrance, optional final reflections, source-linked question allocation/privacy |
| Distinctions & Honours | Existing trophies and sanctioned bonus, three legendary recognition families, nameplate and lifetime entitlement rules |
| Gold Economy / Treasury | Owner-set fees, multi-payer reservation/spend/release and audited correction, no wagers |
| Power Rating / competitive career | Eligible warfare, uneven-team/handicap validation, streak chronology and Unbroken eligibility; Race exclusions |
| Event / Battle / recording | Reused correspondence, consent, date negotiation, stable canonical Match/Game identity, occurrence/playing window and genuine source submission |
| Statistics | Comparable Castle timing, Wonder Race evidence, decisive/parity assessment and actual handicap binding |
| Identity / access | Permanent authorized reveal, least-privilege projections, stable player identity and historical name/alias lifecycle |
| UI | Players-to-War-Room transition, responsive two-column-wing imperial hall, trophy holders, authorized league network and relationship register, floating profiles/challenges and header gauntlets |

Reuse accepted components and shared authorities. No new broad replay simulator, social-history database, ranking engine, questionnaire engine or competing result authority. Unsupported required evidence remains Pending/unconfigured; enable independent routes only under appropriate qualification and release authorization.

## 18. Acceptance

### 18.1 Product and player experience

- WAR-A01: No War Room opening before Event II; Emperor authorization, readiness and permanent access; absentee and newcomer experiences work without fabricated maturity.
- WAR-A02: Before opening the Players tab and earned identity/Distinctions remain usable; after opening it morphs into the red imperial hall with central Emperor, two Retainer portrait columns per wing, actual current trophy holders and a reserved quiet/rare central ceremonial area below them. Profile access, including Personality and Reputation summaries, remains intact; no Relationship placeholders appear before opening. Demonstrate §15's relationship colours, seals, optional league-wide network with emphasis, full profile/Relationship slides, separate Gold-aware Challenge window and history, individual gauntlets, left Challenge Board and right Forged Relationships register. Verify that third parties see current stages in both directions but no numbers, evidence or private answers, and no fifth-tier teaser across every surface.
- WAR-A03: Each challenge has the correct current directional or reciprocal qualification, payer and fee. No hidden eligibility leakage, no new generic War Room Points, wagers, ordinary Event Gold or Season Points.
- WAR-A04: A weaker established rival can issue an Upset without winning previously; unilateral Grudge Match cannot be mislabeled mutual Feud. A legitimate reciprocal Feud has a factual personal record.
- WAR-A05: Two to four qualified companions can fight together; other Retainers can develop genuine independent history, including H3 reconciliation. No Bond merely for alliance, acceptance, victory or payment; a played Brothers in Arms gives 0.5 between each pair of companions.
- WAR-A06: Reciprocal Nemeses pay 100 each for Trial; decisive, close and inconclusive outcomes remain distinct; no legendary stage from scoreline alone. Both qualified reflections are independent and voluntary.
- WAR-A11: A Nemesis Challenge, a settling Grudge Match and a Shield Brother gate each need the stage IV units, consent and Q12, and every answer pair gives the result in [10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026). Declining costs nothing.
- WAR-A07: Genuine challenging 2v3 with verified agreed handicap where applicable can establish Blood Sworn and its recognition; ordinary equal-team Battles or weak/invalid opposition cannot substitute.
- WAR-A08: Last Contest and Battle to the Death remain evidence- and consent-gated; The Unrivalled and personalized Slayer entitlement trace to actual contests. Losing persona name changes only under agreed qualified conditions; stable account/career survives.
- WAR-A09: Races charge 200/100, use same agreed civilization for Fast Castle and free eligible selection for Wonder; existing trophy succession, independent ordinary eligibility and additional three Wonder points preserved. Neither Race changes rating, streak or Unbroken.
- WAR-A10: Date choice, counterproposal, multi-party availability, reschedule, genuine delayed upload and partial-series closure are coherent without routine Emperor intervention.

### 18.2 Source, security and correction acceptance

Demonstrate authentic positive and nearest-negative recording evidence for every enabled source-dependent route. Test participant/format/condition attribution, Castle research timing/cancellation, native Wonder result and ownership, numerical adversity and actual handicap, parity versus decisive performance, genuine opposition and independent contribution. Do not claim real-source readiness from synthetic fixtures.

Demonstrate current verified versus pending qualification, unaccepted versus activated contract, subsequent uncertainty versus disproved original activation, correction after completed Battle and closed Season, independent result/history preservation, reversal of dependent fee/recognition/bonus, neutral notices and physical prize human review. Exercise duplicate/concurrent consent, upload retries/POVs, cross-Event chronology, protected in-flight/late/offline play, conflicting playing windows and idempotent accounting. Verify pre-reveal observational equivalence, cross-player access, secret stage non-leakage, private testimony, accessible connection alternatives and historical alias identity continuity.

## 19. Final product policy versus outstanding decisions, calibration and implementation

**Settled owner policy:** Living War Room permanently opened by authorization no earlier than Event II, expected Event III–IV; official Events remain primary; frozen fifteen stage labels and ordinary independent progression; Gold as principal scarcity; ten explicitly priced ordinary/culminating challenges and Race payer structure; no additional wagers; reciprocal Nemesis and both pay for Trial; meaningful directional Trial conclusion and close exceptional escalation to Archrival; 2–4 bonded companions and emergent reconciliation opportunities; 2v3 Against the Odds, handicap scaling permitted and legendary Blood Sworn escalation; legendary recognition direction; final legendary rival/enemy contests, The Unrivalled and personalized Slayer with defeated persona renamed while League Points retained; same civilization Fast Castle Race, free civilization Wonder Race; economic Race exclusion from rating/streak/Unbroken; independently eligible War Room warfare contributes to the listed systems; no general War Room leaderboard or restoration of legacy points; proposed-date arrangements; black-stone/red iconostasis-inspired hall and direct interactions as specified in §15: central Emperor, two portrait columns per wing, trophies and Deeds of Renown beneath, authorized relationship network, relationship-coloured profile frames and progression slides, separate Challenge windows and header gauntlets, left Challenge Board and right Forged Relationships, warm wood Players gallery and personal profile interior, Players tab morph.

**Integrated decisions:** access, challenge formats, fees and reward exclusions, Trial and legendary transitions, final-contest entitlements and persona continuity are fixed in the relevant sections. Remaining implementation work includes stable historical chapter identity, genuine qualification for decisive/parity and uneven-team routes, and reviewed neutral correction.

**Initial calibration:** owner-set Gold prices subject to E2E balance; operational scheduling defaults; team-strength/handicap difficulty; legendary downward thresholds; Race capacity, treaty/window, comparable settings, ties and invalid endings; decisive/parity evidence sensitivity; UI arrangement and motion. No artificial activity quotas or guaranteed legendary outcomes.

**Implementation/source requirements:** authoritative standalone occasion and cap binding; genuine source admission and uneven-team/handicap rating treatment; canonical occurrence/recording and late-source protection; Treasury reservations, spend/release and correction policy; authorized reveal and restricted invitation projections; exceptional historical evaluator, structured reflection integration and recognition registry; stable historical alias and neutral remedy; responsive visual implementation and owner balance surface. No new runtime feature may be enabled merely because its product name or initial parameter is approved.

**Companion contracts:** use [Relationships](10-relationships.md), [Chronicle](11-chronicle.md), [Recognition](14-achievements-awards-honours.md), [Gold Economy](05-gold-economy.md), [Power Rating](06-power-rating.md), [Personality](08-personality.md) and [Reputation](09-reputation.md) for shared rules and acceptance.

## 20. Sources and detailed contracts

- [Core identity](00-core-identity.md), [Main Event, Main Battle & Imperial Verdict](04-main-event-reckoning.md), [Gold Economy](05-gold-economy.md), [Power Rating](06-power-rating.md), [Statistics](07-statistics.md).
- [Personality](08-personality.md), [Reputation](09-reputation.md), [Relationships](10-relationships.md), [Chronicle](11-chronicle.md), [Commendations, Distinctions & Honours](14-achievements-awards-honours.md).
- [SOC-001–057](../../architecture/social-relationship-decisions-001-057.md), particularly SOC-030–041, SOC-050–053 and SOC-057; [Relationship V1 approved baseline](../../architecture/relationship-v1-approved-baseline-2026-10-13.md).
- [Issue #220](https://github.com/Mathias-ao/League-of-Friends/issues/220) — earlier War Room vision and historical technical context; not blanket future policy.
- [Issue #232](https://github.com/Mathias-ao/League-of-Friends/issues/232) — fail-closed legacy reward restriction.
- [Gold economy configuration](../../../functions/config/economy-balance.json), [balance guide](../../design/economy-balance.md), [source index](../SOURCE-INDEX.md) S16, S17, S12 and S05.

Later explicit owner decisions supersede conflicting historical proposals. Preserve existing applicable canonical evidence, authorization, correction and runtime protections.

## 21. Final approved concept

The War Room is the living hall of the Empire. The Players gallery becomes a ceremonial red chamber, with the Emperor at its center, the Retainers arrayed around him and the current trophy holders beneath. The histories between those faces are revealed with care.

Gold earned through Events buys the opportunity to pursue the few contests that matter most. Nemeses can settle their Rivalry or become Archrivals. Shield Brothers can prevail Against the Odds and become Blood Sworn. Former adversaries can find genuine fellowship. The greatest conflicts and contests can leave enduring marks in the history of the Empire.

The War Room does not tell Retainers what to feel or require them to play. It gives them meaningful reasons to return to the battlefield, and allows their actual deeds to shape what comes next.
