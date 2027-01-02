# 10 — Age of Friends: Relationships & Shared History
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product design  
**Date:** 5 December 2026  
**Edition:** 1.1 — current edition, 21 December 2026
**Scope:** Rivalry, Hostility, Bond, directional progression, Event and recording evidence, exceptional history, Chronicle interpretation, revelation and War Room qualification  

This specification replaces the earlier Relationship preservation draft and conflicting product proposals. It consolidates the approved foundations and the December Relationship design exercise, including the owner's final direction on selective progression and unilateral, incident-triggered Internecine Strife. Numerical parameters are initial V1 calibration, subject to genuine gameplay validation. Candidate source-method anchors are not approved evidence methods or proof of implementation readiness. Existing source authority, correction, privacy, chronology and runtime protections remain binding.

Relationships remain beneath the veil until authorized revelation (§17.2). Under the owner's 19 December 2026 vision update in [00](00-core-identity.md), player-driven drama through league features carries more weight; the owner set its values and the stage gates on 21 December 2026 (§§9.4, 10.3).

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

Relationships describe the meaningful gameplay history between individual Retainers in Age of Empires II: Definitive Edition.

Rivalry answers who has become a significant opponent; Hostility records distinctive directed antagonism; Bond records demonstrated fellowship. These describe league history, not presumed real-world feelings, moral character or motives.

The system should make future encounters more meaningful through genuine competitive history, mutual resistance, cooperation, reconciliation and exceptional turning points. Its principal measure of success is whether recreational players recognise why a particular relationship has developed.

A weaker Retainer must be able to establish meaningful Rivalry without winning. Unsuccessful substantive assistance can be meaningful. Ordinary economic raiding, exploiting tactical weaknesses, eliminating opponents and playing assigned team roles are legitimate gameplay, not automatic evidence of personal antagonism.

**A Battle provides an opportunity for development, not an entitlement to progression.** Unestablished relationships are valid outcomes even after many Seasons and repeated encounters. Do not prescribe a distribution, quotas, attendance bonuses or guaranteed stage attainment. Rivalry should generally be the most accessible track, Hostility relatively rare, and Bond dependent on demonstrated help. Stage III should be meaningful and attainable; stage IV should be a distinction rather than an expectation.

Play the game. Build your history. Let Age of Friends remember.

---

## 2. System boundaries

| System | Purpose |
|---|---|
| Personality | Recurring strategic and behavioural tendencies |
| Earned identity | Established military and economic traditions |
| Reputation | Permanent career renown from qualifying deeds |
| Relationships | Meaningful directed history between Retainers |
| Chronicle | Historical preservation and interpretation |
| Council | Attributed honours and grievances after a Battle |
| Recognition and honours | Independently earned recognition |
| Statistics | Measured and inferred gameplay evidence |
| Power Rating | Competitive strength |
| Gold | Economic rewards and purchasing power |
| Season Points | Campaign competition |
| War Room | Separately designed opportunities arising from shared history |

Reuse common incident evidence, not awarded points, labels or scores from other systems. Relationships do not automatically generate Reputation, Gold, Season Points, War Room Points, Power Rating changes, Personality progression or honours. No combined score, overall social leaderboard or competitive advantage is introduced.

### How the systems feed Relationships and Reputation

Each fact has one source. Every system reads the shared evidence and applies its own rule; none reacts to another system's score.

| From | Hands over | Relationships | Reputation | Elsewhere |
|---|---|---|---|---|
| Round Table ([03](03-warmup-round-table.md)) | Played challenges, accepted handicaps, Mercenary service | Rivalry, Bond | Gallantry, Chivalry | Chronicle entries |
| Statistics ([07](07-statistics.md)) | Raids, counterplay, assists, alliances, streaks, close Games | Base grade of every recorded deed | Same | Opens Council voices and Chronicle questions; recognition |
| Reckoning ([04](04-main-event-reckoning.md)) | Accepted FFA eliminations | Rivalry 1 | Raises a connected deed one grade | Opens a grievance |
| Council ([15](15-council-chronicle-living-history-integration.md)) | Honours and grievances | One-grade moves and the author's own feeling | One-grade raises, two universal honours; never Cruelty | Turn on Ally, House an Allied King ([14b](14b-attainment-requirements.md)); four warfare medals |
| Chronicle ([11](11-chronicle.md)) | Answers to Q01–Q12 | One-grade moves, stage gates, Treachery | Q02 raises CH1 one grade | Warfare medal endorsements; King Slayer |
| War Room ([12](12-war-room.md)) | Played contests | Units, the stage IV and V gates | Gallantry | Legendary recognition |
| Personality ([08](08-personality.md)) | Nothing | — | — | Takes nothing back |

### Superseded designs

- Blended or zero-sum Enemy/Friend/Rivalry scores, combined numeric pair stages and automatic mirroring.
- Calendar decay, inactivity penalties and arbitrary minimum Battle/Event counts unrelated to qualified evidence.
- Automatic Relationship credit from ordinary results, team assignment, shared targets, attendance or command volume.
- Ordinary numerical progression to Internecine Strife, and any mandatory mutual legendary standing for that exceptional designation.
- Earlier synthetic shadow/pilot thresholds and blanket Treachery cap bypasses as production defaults.

Retain SOC-001–088, REL-V1-EVID-01–06 and REL-V1-CAL-01–17, as amended by the approved inference-first policy and subsequent explicit owner decisions. SOC-089 remains deferred. Historical documents remain the authority for detailed safeguards not expressly superseded here.

---

## 3. Final Relationship tracks and stages

Three independent directional tracks constitute V1. Each unordered pair has six independently evaluated directions (A→B and B→A for each track).

| Stage | Rivalry | Hostility | Bond |
|---|---|---|---|
| 0 | Unestablished | Unestablished | Unestablished |
| I | Friction | Grudge | Goodwill |
| II | Competing | Bad Blood | Fellowship |
| III | Rivalry | Enmity | Fealty |
| IV | Nemesis | Blood Feud | Shield Brother |
| V | Archrival | Internecine Strife (secret) | Blood Sworn |

Rivalry recognises directed competition, deliberate challenge, resistance and counterplay. Hostility recognises significant person-specific antagonistic conduct or qualified personal experience; ordinary warfare alone is insufficient. Bond recognises directed protection, assistance, support and voluntary service.

The tracks may coexist, strengthen and weaken independently. Rivalry and Bond may be strong simultaneously; prior Bond may coexist with emerging Hostility. No track creates an automatic opposing effect on another. The one cross-track transition is mutual acknowledgment after a Nemesis Challenge, which raises Bond to Fealty III both ways from both players' own answers (§10.3).

Early stages may be unilateral. Every ordinary advancement to stage III requires its historical reciprocity gate and Q11; every ordinary advancement to stage IV requires an escalation and Q12 (§10.3). Equal current directional stages are not required. Strict Treachery is an exceptional Hostility transition, not reciprocal evidence.

---

## 4. Shared evidence and measurement principles

### 4.1 Canonical evidence

**Earlier Games count (owner decision, 2 January 2027).** When a Relationship method is enabled, include earlier qualifying Games across Seasons in their original order. Apply the same evidence, eligibility, privacy and correction rules at each incident. Never infer missing facts or answers, expand the audience for earlier speech or give an old answer a new meaning. Keep existing answers when a method is disabled and rebuild only supported effects when it returns. Do not restart Council windows or send a backlog of old reflections. Preserve unresolved binding questions for the first time their evidence and visibility rules allow them.

Use existing accepted original recording and Statistics sources, authoritative Event interactions, historical Power Rating and result context, and qualified source-linked Chronicle judgments.

One recording represents one Game. One league Battle is exactly one authoritative Match across all its Games; one Event may contain several Battles. Preserve stable Game/Battle/Event identity, Retainer mapping, applicable mode/alignment, lineage, source and authority revisions, and qualified historical chronology. Duplicate POVs, uploads, retries, correlated detectors and corrections do not create new deeds.

All genuine eligible Event Battles, including non-scoring and helper Warmups, may qualify independently of Season Points. Exclude ineligible participants, invalid mappings and unsupported sources under existing authority rules.

### 4.2 Evidence semantics

| Evidence class | Meaning |
|---|---|
| Observed | Original recorded command, request, measurement or authoritative Event interaction |
| Bounded inference | Reviewed, calibrated source-backed interpretation of meaningful conduct |
| Confirmed outcome | Independently established result or completed service |
| Personal testimony | Attributed source-linked experience or qualified Reckoning statement |
| Pending / Unconfigured | Required authority, coverage, ordering, context or approved method unavailable |

Ordinary qualification is inference-first. An isolated command, detector label, shared result, proximity or command frequency is insufficient. Relevant behaviour, attribution and context must combine under a reviewed family method with adequate coverage and negative controls. Correlated observations of one command set are not independent corroboration.

Meaningful attempted conduct can qualify without proof of a successful outcome. Do not turn recorded requests into confirmed completed production, surviving army strength, delivered resources, damage, completed construction, rescued units or motives. Strict accomplishments and exceptional proof remain strictly qualified.

### 4.3 Shared incident representation

Reuse the existing Pair Social Evidence, Episode Context and SHARED_1 contract and their stable incident/claim/contribution identities. Map narrower detectors into three shared source families: directed raids/pressure, contest/counterplay, and defensive assistance/reinforcement. Preserve original refs, actor, counterpart/beneficiary, time interval, applicable opportunity, independent context and revisions.

A source incident may independently qualify several effects, including Reputation and Relationship effects. Multiple correlated observations, outcomes or context facets enrich one directional track effect rather than multiplying it. A technical engagement containing multiple players is not all-to-all interaction.

### 4.4 Context and missing evidence

Use applicable civilization opportunities, map geometry, format, role, alignment, duration and prior history. Use the existing relative-strength classification and accepted historical streaks; do not introduce new ratings. Freeze required context at the relevant historical encounter or episode entry, never using later outcomes to manufacture earlier vulnerability.

A lower rating is not battlefield helplessness. A large army request is not an army on the field. A flank opponent is not evidence of personal targeting merely because they are nearby.

Pending evidence is not zero or opposite conduct. Complete qualified evidence failing a predicate is Not Qualified. Defer only dependent outcomes when chronology is incomplete. Preserve independent confirmed history.

### 4.5 Corrections

An update to AoF never changes what a Game earned ([08 §4.5](08-personality.md#45-updates-to-aof-owner-24-december-2026)).

Use current canonical authority and the existing deterministic historical evaluator. Source withdrawal, replacement, result correction, remapping, chronology change and valid judgment correction rebuild affected claims, allocations, reciprocity, transitions, peaks, Chronicle and dependent eligibility. Do not append duplicates or preserve invalid entitlements. Retain private audit of superseded evidence. Missing required proof never becomes an inferred strict fact.

---

## 5. Qualifying families

| ID | Meaning | Effect |
|---|---|---|
| R1 | Deliberate contest (Round Table; The Upset and Formal Duel) | Rivalry strengthening |
| R2 | Directed competition and counterplay | Rivalry strengthening |
| R3 | Attributed FFA elimination | Rivalry strengthening |
| R4 | Competitive de-escalation | Rivalry weakening |
| H1 | Distinctive directed antagonism | Hostility strengthening; a played Grudge Match or Feud strengthens by §9.4 |
| H2 | Source-qualified experienced antagonism | Bounded author-directed Hostility interpretation |
| H3 | Reconciliation | Hostility weakening |
| B1 | Protective intervention | Bond strengthening |
| B2 | Material assistance | Bond strengthening |
| B3 | Completed Mercenary service | Bond strengthening; a played Brothers in Arms or Against the Odds strengthens by §9.4 |
| B4 | Serious antagonism against an established Bond | Bond weakening |
| EX1 | Strict Treachery | Exceptional Hostility transition |

These are product meanings, not a requirement for twelve new detectors or a replacement of stable technical family identifiers. Admit source-specific methods separately.

---

## 6. Rivalry qualification

### 6.1 R1 — Deliberate contest

The Round Table supplies meaningful voluntary choices that assigned opponents cannot establish.

| Completed qualified choice | Direction | Units |
|---|---|---:|
| Deliberately initiated ordinary contest | Initiator→counterpart | 1 |
| Voluntary acceptance and completion | Acceptor→initiator | 1 |
| Context-qualified initiative | Initiator→counterpart | 2 |

A context-qualified initiative is a completed deliberate challenge against stronger opposition under the existing applicable rating classification, against a counterpart on a qualifying winning streak, or a genuine renewal of a completed deliberate challenge from an earlier Event. Modifiers do not stack. For initial calibration, one prior completed deliberate challenge in an earlier Event suffices for renewal; three consecutive accepted applicable wins is the initial streak anchor, subject to existing streak semantics and historical availability.

Require a genuine completed eligible Battle, actor-specific agreement and appropriate historical context. Initiation, agreement, completion and result are one experience, not four awards. A refusal, cancellation, administrative withdrawal, unfulfilled invitation or mere assignment earns nothing. A missing rating or streak cannot support elevation. Winning is not required.

### 6.2 R2 — Directed competition and counterplay

Qualify substantive individually attributable competition against a specific opponent, including meaningful offensive pressure, contest for important positions, active defensive resistance or independently supported counterplay. Use directed engagement, pressure response, return pressure, relevant original actions and applicable territorial/competitive context. A losing defender can qualify without counterattack or confirmed kills.

Ordinary grade is 1. Limited but meaningful competition may qualify at 0.5; particularly substantial exchanges, independently supported demanding opposition or sustained active counterplay may qualify at 2; rare strongly corroborated combinations of independent demanding circumstances may qualify at 3. Genuine exchange generally outranks one-sided domination. Ordinary one-sided substantive competition may still qualify without manufactured reciprocity.

Counter-unit requests, target commands, reactive movement, shared engagement membership and resource competition alone are contextual candidates, not qualifying conduct. A meaningful attributed contest may arise in an assigned Battle; the assignment itself is not a deed. Neither repeated defeats nor a long Game alone proves meaningful competition.

### 6.3 R3 — Attributed elimination

Accepted FFA Reckoning elimination attribution earns 1 eliminator→victim Rivalry (§9.4). It creates no automatic reverse effect, Hostility, Treachery or reciprocity. Deduplicate against the same recording-derived elimination episode and retain the stronger qualified contribution.

### 6.4 R4 — Competitive de-escalation

Qualify only independently supported rivalry-specific de-escalation: meaningful directed assistance with separately evidenced de-escalation of the particular competitive situation (normally 0.5), or rare source-linked reflection recognising subsiding competition with relevant qualifying conduct (0.5 or 1). Do not automatically weaken Rivalry from cooperation, Hostility cooling, repeated defeat, non-contact, refused invitations or inactivity.

An explicit qualified acknowledgment of superior skill opens the protected stage-III regression gate as specified in section 13; it does not itself award weakening.

---

## 7. Hostility qualification

### 7.1 H1 — Distinctive directed antagonism

Cruelty Reputation recognises an actor's punishing warfare over their career. Hostility concerns the distinctive history of directed antagonism towards a specific Retainer. Neither award implies the other.

Require BOTH:
1. Substantive attributable antagonistic conduct (e.g. economic pressure, invasive strategic commitment linked to substantive pressure, harassment, other significant directed hostile conduct).
2. At least one strongly supported distinguishing circumstance beyond ordinary competitive warfare against that opponent.

| Distinguishing context | Positive qualification direction | Nearest negative |
|---|---|---|
| Invasive persistence | Especially sustained or genuinely renewed substantive invasion of a specific home economy, with context distinguishing it from a routine campaign | Normal opening rush or repeated routine raids |
| Continuing vulnerability | Renewed invasive pressure after independently established continuing disadvantage at episode entry | Lower-rated opponent or eventual defeat alone |
| Disproportionate focus | Sustained concentration against one counterpart despite meaningful relevant alternative opponents | Nearest opposing flank, compulsory target, distant theoretical opponent |
| Historical personal conflict | New independently distinctive antagonistic conduct continuing a qualified history | Prior Hostility or repeated ordinary duels alone |
| Relationship breach | Serious antagonism in the context of an established Bond or verified effective cooperation | Ordinary opposition to a former ally or alliance withdrawal alone |

These facets are not additive deeds. The historical-context route must never become a self-reinforcing loop: existing Hostility cannot make an otherwise ordinary action qualify. No automatic Hostility from routine aggression, economic raids, victories, FFA elimination, Round Table challenge choices, Gold, Reputation or defensive success. War Room Grudge Match and Feud contests have their own effect (§9.4).

Ordinary qualified H1 earns 1; unusually substantial directed conduct or additional independent distinguishing circumstances may earn 2; exceptionally well-corroborated ordinary incidents may earn 3. Do not demand strict execution proof for ordinary inference. Do not treat high command volume, multiple detector labels or tactical success as higher significance by themselves.

### 7.2 Candidate context measurements

Reuse Reputation's reviewed vulnerability methods, directed pressure episodes, attribution coverage, map presence/Enemy Progress, pressure/return-pressure links and compatible pre-entry proxies. Initial candidate review anchors for the concentration route:

| Measurement | Candidate anchor (not an admitted source method) |
|---|---|
| Distinct qualifying directed pressure episodes | At least 5 |
| Share of attributable directed pressure toward the counterpart | At least 75% |
| Attribution coverage | At least 80% |
| Relevant meaningful alternative opponents | At least 1 independently supported |

Prefer attributable episode duration or commitment to raw command counts. Evaluate meaningful alternatives in applicable spatial, alignment, temporal and tactical context; nominal roster size is insufficient. Unknown alternatives or inadequate attribution leave that route unavailable. Other independently qualified routes remain possible.

Continuing vulnerability must be supported independently before the relevant renewed conduct. Use named bounded proxies, sustained preceding pressure or independently supported multiple threats, not final results or current rating alone. A forward BUILD request may support invasive commitment; it is not completed construction or a special Forward Castle accomplishment.

### 7.3 H2 — Experienced antagonism

A rare optional Chronicle judgment may qualify 0.5 author→counterpart Hostility when the source already establishes meaningful distinctive antagonistic context experienced by the author. A victim may thereby establish unilateral experienced Hostility without claiming that the victim performed hostile military action.

This is the total significance of the experience-based effect from the incident, not an additive bonus on a stronger qualified effect in that direction. Never fabricate reciprocity, the counterpart's intentions or new objective conduct. See section 14.

### 7.4 H3 — Reconciliation

Meaningful assistance directed by a Retainer toward a counterpart can independently weaken the helper's existing directed Hostility and strengthen the helper's Bond. Use beneficiary-specific assistance, relevant need and established prior Hostility; qualify each effect separately. Completed voluntary service may qualify reconciliation under this predicate, not as a standalone automatic Event score.

Minor, ordinary or significant reconciliation earns 0.5, 1 or 2 weakening units respectively, according to independently supported materiality and context. A qualified reflection can clarify an actual conciliatory deed, not replace it. Receipt of help never weakens the recipient's Hostility automatically. Do not require a separate apology or reconciliation button.

---

## 8. Bond qualification

### 8.1 B1 — Protective intervention

Require independently attributable helper conduct, an identified actual beneficiary, preceding threat or meaningful need and substantive directed assistance. Use existing defensive-assistance and reinforcement families and applicable pressure context.

Ordinary qualifying assistance earns 1; limited but meaningful assistance may earn 0.5; substantial protection during sustained pressure or multiple threats may earn 2; rare strongly corroborated combinations of demanding circumstances and substantial intervention may earn 3. Success is not required.

Formal alliance is not a universal product requirement; qualify non-allied assistance where independently supported. Do not invent effective alliance. Several beneficiaries may qualify separately only where actual recipient-specific assistance is established. Shared teams, common targets, ordinary self-defence, nearby armies, victories and receiving help do not qualify reverse or automatic Bond.

### 8.2 B2 — Material assistance

Meaningful material commitment or assistance toward an identified beneficiary is a valid product concept (0.5/1/2/3 using the same significance framework). Require reviewed evidence of actor, recipient, relevant need and substantive assistance. Resource requests, tribute, repair commands and expenditure may corroborate context but do not alone prove receipt, successful repair, benefit or sacrifice. Unsupported standalone routes remain unavailable. V1 does not depend on comprehensive delivery or opportunity-cost reconstruction.

### 8.3 B3 — Completed Mercenary service

After the helper's genuine formal Warmup, a voluntary mutually agreed Mercenary Battle genuinely completed for an eligible beneficiary earns 1 helper→beneficiary Bond.

Consume existing service eligibility, consent, frozen terms, canonical completion and correction authority. Retain the existing participation caps and mutual-consent process; do not add Council approval, extra payment conditions or another interaction. No automatic reverse credit. Gold, result and Warmup upgrade have no influence on significance.

### 8.4 B4 — Serious antagonism

Independently qualified serious antagonism against a Retainer with an established directed Bond may weaken that actor's Bond (1 or 2; exceptionally serious independently qualified breach may earn 3). The context may include current allies or opponents. An ongoing effective cooperative relationship can increase significance.

Ordinary competition, changing alliance declarations, being betrayed without own qualifying antagonistic conduct, absence of cooperation (unless a recorded lone stand and a sealed Abandonment grievance establish it, §9.4), different team assignment and inactivity do not automatically weaken Bond. No automatic reverse weakening or cross-track transfer.

---

## 9. Significance and Event integration

### 9.1 Initial significance grades

| Grade | Units |
|---|---:|
| Minor | 0.5 |
| Ordinary | 1 |
| Significant | 2 |
| Exceptional ordinary | 3 |

Use the family-specific grades above; ordinary substantive recording-derived conduct normally earns 1. Use 2 for especially meaningful context-supported conduct and 3 sparingly. A grade is total significance, not an additive stack of facets. Exceptional ordinary contributions remain ordinary progression under caps and reciprocity, not strict stage jumps.

Rivalry weakening is limited to 0.5 or 1; Hostility weakening to 0.5/1/2; Bond weakening to 1/2/3 under its serious-antagonism predicate. Do not add a Battle-wide bonus or civilization, outcome, payment or Reputation multiplier.

### 9.2 One history, not separate Event progression

The Round Table supplies choices; the battlefield supplies conduct and context; Reckoning supplies qualified attribution; Chronicle supplies rare interpretation. Map them into the same source-linked incident ledger and historical evaluator.

At most one credited chosen contest per Event, pair, track and direction; the strongest counts (§9.4). A chosen contest and the recorded conduct inside it are two deeds: the choice and the play. Both count, within the Event allowance. Two sources describing the same conduct, such as testimony and a recording of one elimination, are one deed: use the stronger. Distinct independent recording-derived episodes remain eligible under ordinary allowances. Keep all source history and allocate eligible progression chronologically. A played chosen contest may supply one stage III reciprocity credit (§10.3); service and elimination testimony cannot. Standalone Event-derived Hostility strengthening comes only from a played Grudge Match or Feud (§9.4).

Preserve current Event/Gold/Power Rating/Statistics authority and all completion and correction rules established by PRs #299–301 and subsequent accepted work.

### 9.3 Initial Event allowances

| Track | Strengthening | Weakening |
|---|---:|---:|
| Rivalry | 3 | 1 |
| Hostility | 3 | 3 |
| Bond | 3 | 3 |

Scope each allowance independently to Event × unordered pair × track × direction. Separate strengthening and weakening capacity. Preserve qualified capped deeds and independent reciprocity where eligible, without deferred credit or unlimited rematch farming. Do not introduce daily caps.

### 9.4 Player-driven drama

**Owner direction (19 December 2026):** players may play the roles they want through league features. Deliberate choices made through those features should weigh more in Rivalry, Hostility and Bond than before. A role is the player's own choice: the league never asks for, records or tracks one, and never labels a player with it. It recognises a role only through the deeds and drama the player creates in league features (owner, 20 December 2026).

**Owner decisions (21 December 2026):** the owner approved the drama model below. It supersedes conflicting values elsewhere in this specification and in [15 §4](15-council-chronicle-living-history-integration.md#4-council-numerical-calibration--revised-v1-test-baseline-new-not-activated). Its Reputation side is in [09 §11.5](09-reputation.md#115-player-driven-drama). All numbers are candidate values in `functions/config/`, tested against the sequences in §19 before they go live.

**The recording is the witness; the players are the voices.** Nobody can declare a rivalry, a feud or a bond they never played.

| Layer | What it is | What it does |
|---|---|---|
| 1. Recording detects | Conduct in a genuine recording (§§6–8) | Sets the base effect at its family grade, 0.5 / 1 / 2 / 3. Never drops to zero once qualified |
| 2. Chosen contests count | A recorded Game the players deliberately chose: Round Table challenges, accepted handicaps, Mercenary service, FFA eliminations with testimony, War Room contests | Its own effect, because the choice is the deed and the Game is its record |
| 3. Players weigh | An involved player's Council declaration or Chronicle answer about a recorded episode | Moves that episode's grade one step up or down, and adds the author's own feeling in the author's direction |
| 4. Universal recognition | Honourable Conduct and Man of the Hour ([15 §4.1](15-council-chronicle-living-history-integration.md#41-universal-honourable-conduct--recipient-chivalry)) | A small capped Reputation effect; never a Relationship |

Three rules bind the layers:
1. **Only recording opens a voice.** A pair-specific declaration or question appears only when recorded conduct between that pair in that Battle opens it (table below).
2. **One step per source.** The Council and the Chronicle may each move an episode one grade, so at most two steps, within 0.5–3. A raise and a lowering from the same player cancel out.
3. **Feelings are not conduct.** A voice's own effect is the author's feeling in the author's direction. It never creates the recipient's conduct, a reverse effect, a reciprocity credit or Cruelty.

**What opens what.** Each row is recorded conduct by B toward A in one Battle. It opens A's voice about B; nothing opens without it.

| Recorded by B toward A | A may declare in the Council | A may be asked in the Chronicle ([11 §8](11-chronicle.md)) |
|---|---|---|
| Directed competition or counterplay (R2) | Worthy Adversary | Q03, when its trigger holds |
| A hostile episode: serious attack ([11 §8](11-chronicle.md)), directed pressure (H1), elimination, or Enemy set after an effective alliance | Grievance | Q03, when its trigger holds |
| Rupture of an effective alliance, hostile aftermath and A's king lost | Grievance, which locks in the betrayal | Q04 (Q07 if A was the Emperor) |
| A [Stolen Victory](#152-the-stolen-victory) (24 December 2026) | Grievance, which locks in the betrayal | Q04, when it is grievous |
| A defensive assist or reinforcement (B1) | Faithful Companion | Q02, when it is a significant assist |
| Help after A holds Hostility toward B (H3) | Olive Branch | Q08 |
| B's third 1v1 win in a row over A | Worthy Adversary | Q01 |
| A shelter order: B housed A’s King in Regicide ([14b](14b-attainment-requirements.md)) | Royal Sanctuary | Nothing |
| A stood alone in a team Game while teammate B was free to help ([15 §4.3](15-council-chronicle-living-history-integration.md#43-grievances-as-first-person-hostility-evidence--the-major-revision)) | Abandonment grievance, after A is asked how they remember it | Nothing |
| A played stage IV contest between them (§10.3) | Grievance, Honourable Conduct, Worthy Adversary | Q12 |
| Only a shared Main Battle | Honourable Conduct, Man of the Hour | Nothing |

**Chosen contests, once played.** At most one credited chosen contest per Event, pair, track and direction; the strongest counts. A refusal, a cancellation or a Trophy Race gives nothing.

| Contest | Effect |
|---|---|
| Round Table challenge (§6.1) | Issuer Rivalry 1; acceptor Rivalry 1 |
| Challenge against stronger opposition, a streak or a renewal (§6.1) | Issuer Rivalry 2 |
| Mercenary service (§8.3) | Helper Bond 1, kept low because the help is paid |
| FFA elimination with accepted testimony (§6.3) | Eliminator Rivalry 1 |
| The Upset | Issuer and acceptor Rivalry 1 each |
| Formal Duel | Rivalry 1 each way |
| Grudge Match | Issuer Hostility 1; acceptor Rivalry 0.5 |
| Feud | Hostility 1 each way |
| Brothers in Arms | Bond 0.5 between each pair of companions |
| Against the Odds | Bond 1 each way between the Shield Brothers |
| Trial of Supremacy, The Last Contest, Battle to the Death | Their exceptional rules ([12 §§7–8](12-war-room.md#7-exceptional-relationship-transitions)) |

**Player voices: A speaks about B.** "Uncertain", "Not now", "Leave unwritten" and silence change nothing.

| Voice | Moves B's recorded episode one grade | A's own effect toward B |
|---|---|---|
| Worthy Adversary | Raises B's counterplay (R2) | Rivalry 1 |
| Faithful Companion | Raises B's assist (B1) | Bond 1; at most 4 for a direction's lifetime from gratitude |
| Grievance | Raises B's antagonism (H1) | Hostility 1 |
| Royal Sanctuary | Nothing; it confirms the sheltering | Bond 1, within the same lifetime 4 |
| Abandonment grievance | B's Bond toward A weakens 1 (B4) | Hostility 1 |
| Grievance after a recorded rupture | Locks in the betrayal: B's Bond toward A weakens (B4) | Hostility 1; Treachery itself waits for Q04 |
| Olive Branch | Raises B's conciliatory help (H3, B1) | A's Hostility toward B weakens 1 |
| Q01 "may yet surpass" / "greater command" | Raises / lowers B's recorded Rivalry toward A | "May yet surpass": Rivalry under R2. "Greater command" opens the regression gate (§13) |
| Q02 "particularly important" / "ordinary" | Raises / lowers B's assist (B1) | Nothing; Faithful Companion carries gratitude |
| Q03 "personal antagonism" / "worthy contest" / "ordinary" | Raises H1 / raises R2 / lowers it | Hostility 0.5 (H2) / Rivalry 0.5 / nothing |
| Q08 "it softened" / "it did not" | Raises / lowers B's help | "Softened" permits A's weakening or crossing ([15 §1](15-council-chronicle-living-history-integration.md#1-governing-owner-decisions-17-december-2026) item 6) |
| Q04, Q07 betrayal | Settles Treachery (§15) | Exceptional transition |
| Q04 "fair game" / "I would have done the same" | Nothing | Nothing; history only |

**Drama-origin units** are a chosen contest's effect, a voice's own effect toward the recipient, and the extra from a grade raised by a voice (grade 1 raised to 2 counts 1). They are stored and shown apart from recorded units, so a correction rebuilds each on its own.

**Safeguards.** The Event allowance in §9.3 binds all of it.

| Limit | Rule |
|---|---|
| The gate | Pair-specific declarations and questions open only from recorded conduct in that Battle |
| One step per source | Council and Chronicle move an episode one grade each, at most two, within 0.5–3 |
| One contest per Event | At most one credited chosen contest per pair, track and direction per Event |
| Season cap per pair | At most 4 drama-origin units per pair, track and direction per Season |
| Corrections rebuild | A withdrawn or corrected Game withdraws its drama units; a valid declaration stays in history as speech |

The model keeps direction and attribution, the single historical evaluator and the deduplication of one incident. Stage gates are in §10.3.

**Worked example (fictional Silver March cast, [11a](11a-chronicle-creative.md)).** Baldwin challenges the stronger Cedric in Event 1 and renews the challenge in Event 2; each Event's recording shows ordinary counterplay by Baldwin (R2, grade 1), and after Event 1 Cedric names Baldwin a Worthy Adversary. Event 1: R2 raised to 2, plus challenge 2, capped at 3. Event 2: R2 1 plus renewal 2, reaching the Season drama cap; total 6. Event 3: R2 1; total 7, enough units for stage III, which then waits for reciprocity and Q11. Two friends who only challenge each other and show no counterplay open no pair voice, gain Rivalry 1 a challenge, or 2 for renewing one, up to the Season cap of 4, and stay at Competing II until they genuinely contest each other.

---

## 10. Ordinary progression and historical reciprocity

The numbers in use today are in [reputation-relationships.json](../../../functions/config/reputation-relationships.json) ([guide](../../design/reputation-relationships.md)). This specification is the approved design.

### 10.1 Upward boundaries (initial calibration)

These are additional credited strengthening units required from the previous completed stage, after counterbalancing unfinished weakening.

| Transition | Rivalry | Hostility | Bond |
|---|---:|---:|---:|
| 0 → I | 1 | 1 | 1 |
| I → II | 2 | 2 | 2 |
| II → III | 4 | 5 | 4 |
| III → IV | 10 | 12 | 10 |
| Total from 0 to IV | 17 | 20 | 17 |

No ordinary IV→V transition. These totals assume no weakening or exceptional jumps and sufficient reciprocity. Do not use a single net lifetime score to determine stages. A sufficiently significant early deed may cross multiple early boundaries; no arbitrary additional minimum Battle/Event count or special stage-III episode is required.

### 10.2 Historical independent reciprocity

| Ordinary destination stage | Rivalry | Hostility | Bond |
|---|---:|---:|---:|
| I / II | 0 | 0 | 0 |
| III | 3 | 2 | 3 |
| IV | Escalation gate (§10.3) | Escalation gate (§10.3) | Escalation gate (§10.3) |

Counts are the minimum qualified historical Event reciprocity credits in EACH direction. At most one credit per Event × pair × track × direction, anchored to the earliest reliably ordered qualifying deed. Independent credits can originate in different Events and satisfy multiple gates. Higher ordinary stages cannot bypass lower gates. A direction can advance while the counterpart's numerical stage is lower, if both independent historical credit requirements are met.

Eligible: own independently attributable substantive competitive action or active resistance for Rivalry; own independently qualifying distinctive antagonistic action for Hostility; own independently qualifying directed assistance for Bond. Reciprocity must satisfy its own predicate, independent of allocated units. Capped or Treachery-displaced qualifying ordinary deeds may still establish credits.

Ineligible alone, except the one stage III credit from a played chosen contest (§10.3): Event challenge/acceptance/completed service, Council declarations, Reckoning attribution, victim status, received assistance, testimony, team assignment, shared outcome or copied actor evidence. Chronicle-based reciprocity requires explicit relevant Relationship meaning and independently qualifying own conduct by the respondent in the SAME linked Battle. No exceptional Treachery credit or mirror is created.

**One-sided Enmity (owner decision, 22 December 2026).** For Hostility III only, 4 grievances sealed in 4 distinct Main Events may replace the reciprocity credits, with the 8 units and Q11 ([15 §3.4](15-council-chronicle-living-history-integration.md#34-one-sided-enmity-iii)). The other direction does not change, and it gives no route to IV.

Preserve valid historical credits through ordinary regression and dormancy. Re-anchor/remove on source correction. Delayed reciprocity unlocks a pending eligible ordinary transition at the later reliable historical moment, not retroactively before the gate was met.

### 10.3 Stage gates (owner decision, 21 December 2026)

Points carry a direction toward a stage; the players' own acts open it.

| Stage | Points | The gate |
|---|---|---|
| I–II | Units only (§10.1) | None |
| III | Units and reciprocity (§§10.1–10.2); drama-origin units count in full; one reciprocity credit may come from the counterpart's played chosen contest, such as a Formal Duel, open from Rivalry II | **Q11 The Recognition** ([11 §8](11-chronicle.md)): "Do you now count Cedric your rival?", "…hold a grudge against Duncan?", "…count Edmund a true companion?". Yes: III. Not yet: stays II with units banked, asked again after the next qualifying incident |
| IV | The III→IV units; drama-origin units at most half | **An escalation:** the track's War Room challenge or a significant recorded event, then both players' answers to **Q12 The Reckoning**. This two-sided gate replaces the stage IV reciprocity credits of §10.2 |
| V | Exceptional only | Kept (§15; [12 §§7–8](12-war-room.md#7-exceptional-relationship-transitions)) |

Council declarations never supply reciprocity credits. Strict Treachery keeps its own exceptional path (§15).

**Rivalry IV: the Nemesis Challenge.**
1. When A's Rivalry toward B holds the IV units, A may pay for a Nemesis Challenge ([12 §6.1](12-war-room.md#61-rivalry--the-upset-and-formal-duel)).
2. B meets it in the significant-event window. Accepting escalates both directions to Nemesis IV, whatever stage and units B holds (confirmed by the owner, 1 January 2027), and consents to the league announcement (§17.2). Declining costs nothing and is never labelled.
3. After the match, Q12 asks both players:

| Answers | Result |
|---|---|
| Neither acknowledges the other's superiority | Both stay Nemesis IV: an active, heated rivalry |
| The loser acknowledges the winner's superiority | The rivalry cools: both directions return to Rivalry III |
| The winner calls it an easy victory; the loser does not acknowledge | The winner's direction cools to III; the loser's stays IV |
| Both acknowledge each other's worth | A friendly rivalry: Rivalry III both ways, and Bond rises to Fealty III both ways (§3). A direction that holds Hostility III or above keeps its Bond until Q08 opens the crossing ([15 §3.3](15-council-chronicle-living-history-integration.md#33-new-cross-track-gate--owner-policy-not-a-threshold-change)) |
| Either seals a Council grievance about the match | Hostility may develop under the normal grievance rules; the recorded match opens it |

**Hostility IV: settling the grudge.**
1. Both hold Enmity III toward each other (the mutual Feud condition, §17.1) and the IV units.
2. Either pays for a Grudge Match to settle it ([12 §6.2](12-war-room.md#62-hostility--grudge-match-and-feud)); the other accepts in the significant-event window, and the league is told as above.
3. After the match, Q12 asks both "Is the grudge settled?":

| Answers | Result |
|---|---|
| Neither settled | Blood Feud IV both ways |
| Both settled | Both cool to Bad Blood II; the history stays |
| One settled | The settled side cools to II; the other becomes Blood Feud IV alone |
| Either honours the other afterwards (Honourable Conduct, Worthy Adversary) | That side counts as settled, and gains Rivalry 1 |

**Bond IV: Shield Brothers.**
1. Both hold Fealty III toward each other and the IV units.
2. They play a Brothers in Arms challenge together, paying its fees ([12 §6.3](12-war-room.md#63-bond--brothers-in-arms)).
3. **They must win it (owner, 2 January 2027).** After a loss no Q12 is asked, both directions stay at Fealty III with their units, and the pair may try again.
4. After the victory, Q12 asks each "Would you stand beside them again, whatever comes?":

| Answers | Result |
|---|---|
| Both yes | Shield Brother IV both ways, and Against the Odds opens to them |
| One yes | That direction reaches IV; the other stays III |
| Neither | Both stay III |
| Either seals a grievance about the match, opened by recorded data (for example Abandonment) | Bond weakens under B4, and Hostility may begin |

**Through a significant recorded event (kept; owner, 2 January 2027).** Without a challenge, a significant recorded event between the pair opens the same Q12, privately and with no league announcement. It always needs the players' own word, in the Council or the Chronicle as below and then in Q12. Each player answers for their own direction only. A direction whose player has not answered stays where it is, and the question waits:
- **Rivalry:** a close Game ([11 §8](11-chronicle.md)) that ends a winning streak of 3 or more. One direction with the IV units opens Q12 for both players. Here only a direction that holds its own IV units can rise to IV; the other keeps its stage and units. A direction already at IV follows the table, so it can cool to III.
- **Hostility:** a betrayal locked in by a recorded rupture and the victim's grievance.
- **Bond:** a significant assist ([11 §8](11-chronicle.md)) that the beneficiary called "particularly important" in Q02.

The War Room opens at the Grand Opening, so before it this is the only route to IV. Its answers are recorded veiled, like all others. Cooling is a gate result, not weakening: it keeps valid peaks, history and reciprocity, and clears unfinished strengthening toward the stage left.

---

## 11. Historical evaluator and regression

### 11.1 Shared transition semantics

Preserve the single approved historical evaluator and SOC-007–008, 020–029, 042–057. Qualify, deduplicate, allocate Event capacity, independently resolve reciprocity, and replay at actual historical positions. Do not use upload/arrival order.

Maintain current stage, unfinished strengthening/weakening, qualified reciprocity, valid peaks, stage crossings, dormancy, exceptional incidents and source-linked revisions independently by direction and track.

New ordinary strengthening offsets unfinished weakening first; new ordinary weakening offsets unfinished strengthening first. Remaining eligible units progress toward the respective boundary. Completed transitions are not undone merely by netting. Preserve surplus after valid crossings, including while a higher gate prevents advancement, and allow multiple valid crossings within an Event. Do not revive capped contributions, fabricate points for exceptional transitions or erase valid historical peaks during ordinary regression.

At the highest ordinarily attainable stage (IV for all tracks; also applicable while exceptional Hostility V is current), do not accumulate unlimited NEW ordinary strengthening reserve. Qualifying strengthening may offset unfinished weakening and retain independent historical evidence/reciprocity. Preserve legitimate surplus already earned, including surplus from a completed boundary crossing. Excess new units without a reachable ordinary upward boundary create no reserve or future credit. The precise terminal receipt/state handling must respect existing allocation and audit contracts; verify that this safeguard does not erase legitimate surplus. Stage-zero weakening cannot manufacture negative standing or debt.

### 11.2 Downward boundaries (initial calibration)

| Transition | Rivalry | Hostility | Bond |
|---|---:|---:|---:|
| I → 0 | 2 | 1 | 2 |
| II → I | 3 | 2 | 3 |
| III → II | 4 (protected gate) | 2 | 4 |
| IV → III | 5 | 3 | 5 |
| V → IV | — | 4 | — |

Use the same Hostility regression framework for ordinary and exceptional standing. No mandatory extra reconciliation penalty for exceptional origin. Chronologically later qualified weakening can occur in the same Event as Treachery under its separate allowance. Earlier help cannot retroactively cool a later exceptional incident.

Example: stage-III Hostility with 1 unfinished strengthening receives 2 qualified weakening units; one offsets strengthening and one advances toward the 2-unit downward boundary. Another qualifying weakening unit completes III→II. Later strengthening must satisfy the upward requirement anew.

### 11.3 Corrections and ordering

Preserve valid historical stage crossings and peaks even if later reversed. Corrections can invalidate an original crossing or peak. Narrowly defer unresolved order-dependent allocation, context, stage and eligibility decisions; retain independent verified evidence and outcomes. Do not invent ties or use historical display fallback as current authorization.

---

## 12. Dormancy

Dormancy is an event-driven status for nonzero Rivalry/Hostility standings, not a stage reduction or deletion. Initial anchor: two separate eligible Events with adequately covered meaningful opposed opportunity but qualified non-contact in the relevant direction/track. Non-contact must be source-qualified; missing evidence, inactive players, mere team assignment and absence of qualifying progression do not prove it.

Reactivate on renewed independently qualified track-relevant engagement (competition for Rivalry; qualifying antagonistic engagement for Hostility). Ordinary competition does not automatically reactivate Hostility. Bond has no ordinary dormancy or weakening due to absent cooperation.

No calendar-driven decay, inactivity scheduler, half-life or loss of valid reciprocity/history. Dormancy alone does not invalidate established stage or War Room access. Exact opportunity, non-contact and reactivation predicates require source-method qualification.

---

## 13. Protected Rivalry regression

Once a direction has established stage III Rivalry, ordinary weakening may accumulate but cannot regress it below III until the existing acknowledged skill-hierarchy gate is independently qualified. Regression IV→III remains possible under ordinary rules.

One Retainer's explicit, attributable, source-linked acknowledgment of the other's superior skill is sufficient to open the applicable pair gate; no matching acknowledgment is required. Results, rating differences, repeated defeats and inferred concessions are insufficient. Opening the gate is not weakening, and does not fabricate movement in either direction.

Preserve valid recognition historically unless corrected; later rating changes do not automatically relock it. Acknowledging a superior opponent and continuing a meaningful Rivalry are compatible. Correction of invalid original establishment is not ordinary regression and remains possible.

---

## 14. Experienced Relationships and Chronicle reflection

### 14.1 Bounded interpretation

Use the existing rare optional Chronicle service, not a routine post-Battle survey. Permit qualified experience to genuinely clarify the author's directed Rivalry, Hostility or both. Preserve the default automatic source-supported interpretation when no response is provided. No subjective zero-sum conversion.

| Structured meaning | Permitted effect |
|---|---|
| Worthy contest | Raises the opponent's recorded R2 one grade; author's Rivalry 0.5 |
| Personal antagonism | Raises the opponent's recorded H1 one grade; H2 0.5 author→counterpart Hostility |
| Both | Both of the above |
| Ordinary | Lowers the recorded episode one grade |
| Uncertain / decline / silence | No additional effect or penalty |

This table is Q03. The full set of answers and effects is in §9.4 and [11 §8](11-chronicle.md).

The H2 victim perspective may qualify early unilateral progression without own hostile conduct; it cannot supply ordinary reciprocity. Separate perspectives may disagree. Never override the other author's perspective, manufacture an execution fact, erase source-supported conduct because of a subjective choice (a lowered episode keeps at least 0.5), or infer the actor's intentions. Free text is non-scoring. Preserve the rare source-qualified assistance and skill acknowledgment opportunities and strict Treachery judgment.

### 14.2 Rarity, source binding and correction

Question limits are those of [11 §10.1](11-chronicle.md): binding questions without limit, one witness question and one reflection per player per Event or standalone War Room occasion, and a two-Event rest for the same reflection about the same pair. Preserve exact incident/source revisions, authority, privacy, immutable binding, compatible structured choices and no replacement prompt on retry or source supersession.

Preserve SOC-060–088 and existing hosted invitation transaction protections. Unanswered/declined/private pending judgments do not penalize or block automatic ordinary progression. Genuine original error or material original misunderstanding requires an impartial uninvolved authorized review, reopening the original author's submission; changed opinion alone is insufficient. Apply late qualified or corrected judgments at the original linked incident position, retaining true audit dates. Reevaluate pending choices when evidence arrives. Never treat a free-text assertion as proof.

### 14.3 Chronicle editorial treatment

Concise factual Battle history is the default. Prioritize actual credited meaningful movement, first qualified reciprocity, stage crossings, rare qualified public judgments, exceptional incidents and reconciliation. Preserve source evidence even when capped; do not invent credited movement or repeatedly highlight routine activity. One source-linked incident may support several independently qualified effects without becoming several repetitive passages.

Use restrained historical language distinguishing observed fact, inference and attributed experience. Never claim a rescue, completed structure, emotional state, intention or wrongdoing not established by its source. Strict Treachery and Internecine Strife are major source-linked historical entries.

---

## 15. Exceptional Treachery and Internecine Strife

### 15.1 Strict Treachery

Preserve the existing strict proof contract: effective mutual alliance, ordered attributable unilateral rupture, separately qualified hostile aftermath, confirmed victim king loss, attributable responsibility and qualified association/mode/mapping/provenance, plus the actual victim's binding explicit judgment of betrayal. Mere former-ally elimination is insufficient. Accepted Reckoning evidence may support responsibility only under the strict resolver. Ordinary inference cannot fill missing strict proof.

An unanswered Treachery invitation remains pending indefinitely and private. Fair-game judgment does not trigger the exception. Ordinary independently qualified conduct remains unaffected. No reverse Hostility, automatic Bond effect, Reputation or reciprocity follows from the exceptional classification alone.

### 15.2 The Stolen Victory

**Owner decision, 24 December 2026.** An ally who breaks the alliance just before a Wonder, relic or King of the Hill victory robs the other of a shared win. This is a second road to strict Treachery. It replaces only the hostile aftermath and the lost king of §15.1; everything else there still applies, above all the victim's own judgment.

**What must be established** (B breaks with A):
1. An effective alliance ([14b §2](14b-attainment-requirements.md)). A truce that nobody acted on is not one, and ending it is no betrayal.
2. B ended it first: B's recorded order to leave Ally came while A still held Ally toward B, and the alliance was not restored.
3. A remained standing by their own Reckoning testimony, or resigned only after the break.
4. The confirmed result is a special victory ([04](04-main-event-reckoning.md#special-victories-how-the-field-was-won)). B is an official winner and A is not.

**Who struck first.** A late change of stance proves little: it may answer an ally who was about to do the same. The league judges only the order of recorded deeds, never a motive. What A does after B's break is a reaction and never counts against A.

| Recorded before B's break | Meaning | A's grievance | Q04 |
|---|---|---|---|
| Nothing hostile by A | B broke faith first | Yes | Yes, when grievous |
| A sent at least 10 combat units into B's base zone in the 5 minutes before, while no enemy attacked there | B had a reason to fear A | Yes | No |
| A left Ally first, or attacked B | A broke faith first | Not for this incident. If B lost the shared win by it, B is the victim | No |
| It cannot be read | Unknown | Yes | Waits |

**How grave it is:**

| | Alliance | Break before the victory | Effect |
|---|---|---|---|
| **Stolen Victory** | Effective, so at least 10 minutes | At most 20 minutes | Opens A's grievance in a Main Event ([15 §4.3](15-council-chronicle-living-history-integration.md#43-grievances-as-first-person-hostility-evidence--the-major-revision)): Hostility 1, and B's Bond toward A weakens under B4 |
| **Grievous** | At least 20 minutes | At most 5 minutes, and no recorded reason to fear A | Also Q04 at once ([11 §8](11-chronicle.md)), in Warmups too. “Betrayal” settles Treachery with the transition of §15.3 |

An earlier break is ordinary diplomacy and keeps its ordinary rules. Every ally cast out has their own incident, voice and question. If the victim was the Emperor, Q04 is still asked: High Treason keeps its own bar, the fallen Imperial king. B keeps the ordinary rewards of the official result. The incident itself gives and takes no Reputation, points or Gold. If the result, the testimony or the recording is corrected, the incident is rebuilt or withdrawn. All numbers are candidate values in `functions/config/`, reviewed after two Events.

### 15.3 Exceptional transition

| Victim→responsible former ally Hostility immediately before incident | Standing immediately after qualification |
|---|---|
| 0, I or II | III — Enmity |
| III | IV — Blood Feud |
| IV | V — Internecine Strife |
| V | V |

Apply the guaranteed stage effect at the actual historical incident position when all prerequisites qualify. Retain distinct incidents, valid peaks, and normal later weakening. No invented ordinary progression units.

### 15.4 Capacity consumption (initial calibration)

Each distinct qualified Treachery claims 2 ordinary strengthening capacity units from the affected directional Hostility Event allowance of 3. This claim is not a score award. Preserve SOC-012–019: allocate exceptional claims first in qualified historical order, then ordinary strengthening in qualified order from remaining capacity; replay credited effects at actual historical moments. Consumption is cap-bounded with no debt or future carry-forward. Preserve all requested claims and evidence, including displaced units, for audit; correction rebuilds original allocations. Even an incident with no remaining capacity retains its guaranteed exceptional stage effect. Separate later weakening allowance remains available.

Example: 2 ordinary units requested and one Treachery claim of 2 in the same scope allocate 1 ordinary and 2 exceptional consumption; displaced 1 is not carried forward.

### 15.5 Secret legendary Hostility

Internecine Strife is a secret fifth directional Hostility stage triggered only by a major independently qualified exceptional incident when the affected direction is already stage IV. Strict Treachery is the only initial V1 trigger. Other exceptional contracts require separate approval.

No ordinary points threshold, legendary reciprocity minimum or mutual legendary standing is required. It may be unilateral. It is not automatically a mutual Feud. A major source-linked Chronicle entry records the turning point, subject to authorized revelation; qualification does not depend on successful prose rendering.

No advertised progress bar, checklist, additional economic reward or competitive advantage encourages pursuit. Later ordinary reconciliation can regress V→IV under the initial 4-unit threshold; the valid incident and peak remain in history. A new qualifying exceptional incident at current IV can restore V; ordinary strengthening cannot do so.

---

## 16. Context and format qualification

| Context | V1 treatment |
|---|---|
| Standard land 1v1 | Principal contest and pressure qualification target; ordinary raiding is not automatically Hostility |
| Open/closed land maps | Reuse reviewed spatial and opportunity methods; calibrate differences |
| Fixed teams | Require pair attribution and relevant flank/pocket/beneficiary context |
| Locked FFA | Require attributable opponents, meaningful alternatives where needed and qualified elimination authority |
| FFA Diplomacy | Require applicable dynamic alignment and strict proof where relevant; do not assume alliance from shared targets |
| Water/hybrid/Nomad | [One rule for every map](02-events.md#supported-game-settings): the Game counts; a deed that cannot be measured there is left out or Pending, never read as absent |
| Custom scenarios | Excluded ([02](02-events.md#supported-game-settings)). Other supported settings do not exclude deeds |
| Handicap Battles | Preserve historical rating/handicap context; do not assume actual application without appropriate authority |
| Completed Round Table/Mercenary interactions | Use existing eligible canonical service and contest authority independent of unsupported recording-derived routes |

Do not normalize via player personality, raw military quantity or APM. A weaker defender, slower civilization, shorter Battle or unsuccessful helper may still have meaningful conduct. Missing relevant opportunity does not count against players. No comprehensive replay simulator is required.

---

## 17. Player presentation and revelation

### 17.1 Two presentation layers

After authorized revelation, show a simple qualitative pair description plus both independently verified directional stages for each track. Equal stages are not necessary for mutual involvement. Preserve one-sided, mutual but uneven and mutual interpretations. Never calculate a shared numeric pair stage.

Illustrative descriptions: one-sided contest, storied rivalry, rivals in arms, trusted companions, enduring grievance, fellowship strained by conflict. Descriptions must be deterministic and grounded in verified standing/history. Use Feud only when both current Hostility directions reach III or above and the applicable independent stage-III reciprocal history is established. A unilateral exceptional escalation cannot establish it.

Show valid historical peak distinctly from current stage where appropriate. Dormancy is a status. Pending current verification shows only a labelled last verified historical standing if available; never a false verified zero. Internal units, qualification counters and optimization targets are not normal player-facing elements.

### 17.2 The veil

Relationships develop beneath the veil until authorized revelation. Nothing announces a hidden stage before then, in the Imperial Verdict or elsewhere (owner decision, 22 December 2026). After it, every authenticated Retainer sees every pair's current stages in both directions, one-sided ones included, but never numbers, evidence or private answers ([12 §3.2](12-war-room.md#32-access-and-veil)). Preserve private Chronicle leaves and bookmarks identifying people rather than hidden standing. Do not leak stages, qualifying thresholds, reciprocity, hidden advancement or unrevealed War Room eligibility via API projections, labels, prompts, tooltips, notifications or narrative.

**League announcement (owner decision, 21 December 2026).** When a Nemesis Challenge or a settling Grudge Match is accepted (§10.3), the league receives a message such as "The rivalry between Baldwin and Cedric has escalated to a Nemesis Challenge." Accepting is both players' consent. The message names the pair and the contest only, never stages, scores or evidence. The significant-event route to IV sends no message.

**Stage-gate questions.** Q11 and Q12 may be asked privately before the Grand Opening, as the narrow exception in [11 §13](11-chronicle.md#13-the-veil-publication-and-security) (owner decision, 21 December 2026).

Preserve the approved resolved judgment publication contract, including explicit attribution and exact **Not Qualified — No Relationship Effect** label with neutral source-supported explanation. Pending/unanswered choices and raw notes remain private; resolved choices are independently projected without exposing pending siblings or private audit. Publication eligibility does not itself bypass authorized revelation or authorize publication of hidden relationship progression. Apply existing source-specific privacy/consent policies; SOC-089 public correction history remains deferred.

---

### Legendary transitions and scope

Stage V is exclusively exceptional. Qualified decisive Trial superiority concludes the victor's direction to Competing II. The defeated Retainer's direction concludes only on explicit acknowledgment and settlement. Clear stale unfinished strengthening for each concluded direction and retain valid peaks and reciprocity. Extraordinary parity requires independently qualified evidence and both reaffirmations for reciprocal Archrival. Qualified Against the Odds victory establishes reciprocal Blood Sworn without mandatory reflection. High Treason specializes strict Treachery and uses the same exceptional qualification and Hostility transition once. The existing historical evaluator owns these effects.

After permanent authorized revelation, current stages are visible to the league (§17.2) and the full directional history only to the concerned pair, with narrower restrictions for secret legendary Hostility and testimony. Brothers in Arms requires all pairs of formally qualifying companions. Supporting allies and opponents may participate freely and qualify for their independent gameplay effects. See [12 — War Room](12-war-room.md) for challenge authority.

## 18. War Room qualification interface

Consume a trusted, read-only qualification projection from the existing evaluator, not a separate scorer.

Supply: independently verified current directional stages, applicable dormancy, independent historical reciprocity gates, the stage IV units and escalation condition (§10.3), valid peaks and transitions, strict exceptional incidents and legendary standing, verification/authority revision and authorized revelation/access scope.

Preserve established stage-III Rivalry or Hostility as the basis for adversarial War Room qualification, except the Formal Duel, which opens at Rivalry II ([12 §6.1](12-war-room.md#61-rivalry--the-upset-and-formal-duel)). Directional exceptional severity is not a mutual Feud. A peak alone does not establish a current qualifying stage. Bond may inform separately approved opportunities; no automatic privilege is created here.

Detailed War Room entry persistence, challenge-specific directional/mutual eligibility, stakes, honour contests, Gold, awards and revelation timing belong to its own approved design. Do not silently change existing access authority.

Preserve SOC-030–041: pending current qualification blocks new dependent actions, while previously valid fully activated challenges may continue under mere uncertainty. Definitive corrections disproving eligibility at original activation invalidate dependent active/completed challenge outcomes and points, with audited rankings/title corrections, closed-Season handling and neutral notices. Preserve valid Battles, independent League Points and factual Chronicle history. Physical-prize remedies require human review; no automatic reclamation, transfer or settlement. Unaffected verified eligibility remains independent.

---

## 19. Representative gameplay sequences

Examples assume qualified chronological evidence and the initial calibration; they are not source-method acceptance fixtures.

| Scenario | Expected Relationship result |
|---|---|
| Weaker A repeatedly challenges B and loses; four Events credit A→B 2,2,2,1 and B→A 1,2,2,2 with at least three independent qualifying reciprocity Events in each direction | Both reach Rivalry III once each answers yes to Q11; no win required for A |
| A repeatedly chooses B; seven units A→B but no sufficient reciprocal actor conduct; B has 1.5 units | A remains II with 4 unfinished strengthening; B I with 0.5; no fabricated mutual stage |
| Established rivals repeatedly protect each other | Bond may develop alongside Rivalry; no automatic competitive weakening |
| Ruthless cavalry player raids many opponents under ordinary tactical circumstances | Cruelty may develop independently; no automatic Hostility |
| A persistently directs independently distinctive invasive pressure at B, who competes but does not reciprocate antagonism | A may reach Hostility II with surplus; B's grievance, opened by A's recorded pressure, raises that episode one grade and earns B→A Hostility 1 without reciprocity (§9.4) |
| A voluntarily completes eligible Mercenary service for B after own formal Warmup | A→B Bond +1; separate qualified reconciliation may weaken A→B Hostility; no reverse award or Gold modifier |
| B→A Hostility 0; strictly qualified Treachery by A; later B independently undertakes two 2-unit reconciliatory interventions, no opposing unfinished progress | B→A jumps III, later regresses II then I; valid peak III and incident remain |
| B→A already IV when A commits another strictly qualified Treachery | B→A Internecine Strife, even if A→B is unestablished; no mutual Feud implied |
| Twenty eligible shared Battles with only routine or non-attributable interactions | A track may remain unestablished; no forced progress |
| Same Battle holds a Round Table challenge and recorded counterplay | Both count, as two deeds, up to the Event allowance of 3; two sources for the same conduct count once |
| Years of valid ordinary conduct at IV | Do not accumulate an unlimited new strengthening reserve; preserve historical deeds and legitimate prior surplus |

---

## 20. Statistics and implementation dependency requirements

Reuse existing source families, shared social contract and sole historical evaluator. Do not introduce separate Event progression, additional rating, replay simulation, routine surveys, morality classification, new Gold rules or another social-history database.

| Area | Required treatment |
|---|---|
| Existing Event evidence | Read canonical completed choice, historical context, Mercenary service and accepted Reckoning attribution with corrections |
| Contest and pressure | Qualify existing directed raid, engagement, resistance and counterplay methods on genuine evidence |
| Hostility context | Review persistence, specific target, vulnerability, historical conflict, alternatives and relationship breach predicates; adopt only bounded supported methods |
| Assistance | Review beneficiary-specific defence/reinforcement and need; support unsuccessful meaningful commitments |
| Spatial and commitment context | Reuse Map Presence, Enemy Progress and verified cost/request context; no alternate geometry or invented live army state |
| Reciprocity and evaluator | Preserve independent credit anchors, caps, partial chronology, surplus, exceptional capacity and deterministic corrections |
| Chronicle | Reuse existing invitation, source-linked interpretation, privacy and editorial paths |
| War Room | Consume verified qualification and revision authority without duplicate scoring |
| Strict exceptions | Keep full Treachery and other proof-bound requirements; unqualified features remain unavailable |

Initial priority is authoritative Event evidence, directed competition/resistance, meaningful protective assistance and independently distinctive invasive pressure. Broaden concentration/vulnerability and other format methods where genuine evidence supports them. Unsupported material-delivery, repair, sacrifice and strict accomplishment routes remain pending/unconfigured, not inferred facts.

The implementation Organiser must resolve versioned policy/configuration admission, source-family predicates, coverage/alternative controls, historical migration/replay behavior, exact terminal surplus handling and compatible projections. The approved product catalogue does not establish that a detector is qualified or that current staging implements the behavior.

---

## 21. Calibration and acceptance

### 21.1 Initial progression calibration

Sections 6–15 define the initial V1 grades, caps, incremental thresholds, reciprocal Event-credit counts, regression, dormancy and exceptional-consumption parameters. They are starting values for owner E2E, not evidence of achieved balance. The streak, persistence/concentration and opposed non-contact anchors require applicable source/format review. No target distribution or guaranteed advancement by attendance.

### 21.2 Evidence acceptance

Use authentic reviewed examples and nearest negative/adversarial controls per admitted family. Verify actor/counterpart attribution, applicable mode and opportunity, sufficient coverage, pre-entry context, distinctness, reliable order, missing-evidence states and correction reproducibility. Correlated observations are not independent corroboration. Ordinary inference does not require successful execution; strict proof cannot be replaced by inference.

### 21.3 Progression acceptance

- Weaker players can establish Rivalry through meaningful resistance and challenges without victory.
- Routine play, ordinary raiding, team assignment and co-targeting do not generate universal Relationships.
- Repeated opponents can remain unestablished; Hostility is distinctive and relatively rare; history cannot bootstrap ordinary aggression into Hostility.
- Actual directed assistance can qualify Bond even when unsuccessful; receiving it does not mirror effects.
- One stage III reciprocity credit may come from the counterpart's played chosen contest; service and testimony supply none. Stage IV needs an escalation and Q12 (§10.3).
- A voice opens only from recorded conduct, moves it at most one grade, and adds only the author's own effect; drama-origin units stop at 4 per pair, track, direction and Season.
- Asymmetric stages, delayed reciprocity, same-Event caps, separate weakening, legitimate surplus, multiple crossings, stage-III Rivalry protection and terminal reserve guard remain correct.
- Treachery priority consumption, chronological later reconciliation, exceptional unilateral III/IV/V transitions and no ordinary legendary advancement are preserved.
- Dormancy does not erase history; valid peaks persist; source corrections remove invalid dependent outcomes.
- Pending eligibility, private judgments and the veil remain protected; no new competitive or financial entitlement appears.

### 21.4 Experience acceptance

Owner E2E should assess whether specific standings match recollection of genuine Battles, not whether all tracks fill evenly. Investigate bias from skill, civilization, map, role, duration or opponent availability. Stage III should be relevant to ordinary participation where meaningful history exists; IV should remain distinguished. Adjust qualification before merely raising thresholds if routine conduct is causing saturation. Test mature relationships for realistic reconciliation without unbounded strengthening reserves.

Genuine gameplay and calibrated negative controls are required before activation; no requirement to perfect theoretical balancing before E2E.

---

## 22. Deferred features and implementation clarifications

Independent Deed Review is deferred beyond V1. Paid reports, neutral adjudication and false-report penalties are out of scope. An unrecorded incident cannot be recovered through a Council declaration.

Explicitly deferred: comprehensive replay-engine observation/simulation, unsupported strict accomplishments or resource delivery, new exceptional triggers beyond Treachery, SOC-089 public correction-history expansion, extra routine player interactions, combined numeric pair stages, universal distribution quotas, additional War Room mechanics and rewards.

Clarify before implementation freeze: exact source-specific qualification methods and authentic corpus review; context/proxy coverage and thresholds; precise episode independence and Event/recording overlap binding; non-contact/reactivation evidence; terminal receipt and surplus handling; versioned historical migration and correction acceptance; final authorized presentation copy and integration with the approved Chronicle and War Room designs.

These are implementation and calibration requirements, not permission to reopen settled gameplay principles or expand surrounding systems.

---

## 23. Sources and detailed contracts

- [Design Library source index](../SOURCE-INDEX.md), especially S08, S12, S13, S14.
- [Relationship V1 approved baseline](../../architecture/relationship-v1-approved-baseline-2026-10-13.md) — SOC-058–088, REL-V1-EVID-01–06, REL-V1-CAL-01–17.
- [Social and Relationship decisions SOC-001–057](../../architecture/social-relationship-decisions-001-057.md).
- [Ordinary inference amendment](../../architecture/social-v1-inference-amendment.md).
- [Shared Social V1 contract](../../../contracts/social-v1/README.md).
- [Three Military Social Families](../../architecture/fixed-alignment-military-social-families-v1.md).
- [Contextual Social Deeds V1](../../architecture/contextual-social-deeds-v1.md).
- [Experienced Rivalry versus Hostility — issue #195](https://github.com/Mathias-ao/League-of-Friends/issues/195).
- [Event economy and Reckoning #299](https://github.com/Mathias-ao/League-of-Friends/pull/299), [Mercenary journey #300](https://github.com/Mathias-ao/League-of-Friends/pull/300), [mutual-consent correction #301](https://github.com/Mathias-ao/League-of-Friends/pull/301).
- [Personality & Earned Identity](08-personality.md) and [Reputation & Earned Renown](09-reputation.md).

---

## 23a. Council V2 trial (17 December 2026)

The trial matrix is history. §§9.4 and 10.3 replace its values. Its one-sided Enmity gate is adopted (§10.2); the rule that opposing active Bond and Hostility block new III+ promotions in the same direction stays (Q08). [Trial record](../../council-v2.md).

## 24. Final approved concept

Relationships are independent directional histories, selectively developing through meaningful competition, distinctive antagonism and demonstrated fellowship. They can coexist, reconcile, regress and endure through inactivity. Deliberate Event choices, battlefield evidence, Reckoning and rare Chronicle reflections enrich one historical evaluator.

Stage III requires reciprocal history, or for Hostility a long record of grievances, and the player's own recognition; stage IV requires an escalation and both players' answers; exceptional Treachery may produce unilateral severity. Internecine Strife is a hidden incident-triggered legendary turning point, not an ordinary numerical destination or mutuality requirement.

The player experience should be simple: genuine participation creates meaningful history, the Chronicle remembers it, and authorized revelation enables the War Room to draw on it. The system should feel personally recognisable without reading minds, requiring perfect simulation, forcing every relationship to progress or encouraging optimization of hidden scores.
