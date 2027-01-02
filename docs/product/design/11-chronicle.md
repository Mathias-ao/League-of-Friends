# 11 — Age of Friends: The Living Chronicle
## Authoritative V1 Product Design Specification

**Status:** Owner-approved product design  
**Date:** 6 December 2026  
**Edition:** 1.2 — current edition, 21 December 2026 (Chronicle development pass: §§6, 8, 10, 13; drama weights: §§7.3, 8, 10)
**Scope:** Retainer admission and First Inscription, personal Chronicle book, historical composition, Event and pair history, player reflections, exceptional judgments, merit recognition, publication and cross-system integration  

This specification replaces the earlier Chronicle preservation draft and conflicting Chronicle product proposals. It consolidates the owner-approved Living Chronicle design, including the final decisions on the First Inscription, team-Battle coherence, structured merit testimony, Event-wide invitation limits without cooldowns (replaced on 21 December 2026 by the trigger catalogue and question classes of §§8 and 10), and High Treason. Existing accepted evidence, source authority, correction, access and runtime safeguards remain binding unless explicitly superseded below. Literary examples are illustrative, not claims about actual players or approved gameplay measurements. Numerical merit/source-method thresholds and technical integration require validation. Under the owner's 19 December 2026 vision update in [00](00-core-identity.md), the Chronicle stays veiled, and player-driven drama through league features becomes more prominent (§7.3).

**Authority:** current product design. Deployment, runtime activation and owner E2E acceptance are separate ([Design Library](../README.md#authority-and-maintenance)).

---

## 1. Purpose and creative identity

Statistics describe what a Retainer accomplished; Personality describes how they tend to wage war; Reputation describes what they become renowned for; Relationships describe what has developed between Retainers. The Chronicle tells the history through which they became those things.

The approved direction is the **Living Chronicle**: the factual discipline of historical annals, personal continuity and contrasting fortunes, with the grandeur of a heroic saga reserved for truly exceptional events.

Every eligible Battle may become history. Not every Battle deserves a story, and not every story requires a victory. A weaker player who repeatedly loses, resists, helps others and occasionally reverses their fortunes should have a manuscript as engaging as that of the strongest player.

The Chronicle is an illuminated personal manuscript, not a dashboard, activity feed, post-match questionnaire, score or competitive ranking. It should evoke a thoughtful imperial chronicler: accessible medieval character, restrained third-person narration, precise attribution, warmth and occasional dry humour about circumstances rather than ridicule of players. Avoid generic fantasy filler, invented emotions, moral verdicts and perpetual heroic exaggeration.

V1 uses deterministic reusable literary structures for ordinary entries. Larger entries are written once by a language model from the fact sheet, checked and stored ([11a §1.3](11a-chronicle-creative.md)); nothing is generated when a page loads. There is no bespoke writing for each Battle or a manually maintained narrative catalogue for each Event.

---

## 2. System boundaries and explicit supersessions

| System | Chronicle consumes | Chronicle contributes |
|---|---|---|
| Statistics | Qualified observations, coverage, comparisons | Historical presentation; no new measurements from opinions |
| Personality | Qualified measured tendencies (visible summaries) and earned traditions | Separate self-declared First Inscription, not measured progression |
| Reputation | Independently qualified career deeds and authorized standing | Attributed context; Q02 “particularly important” raises a recorded CH1 one grade ([09 §11.5](09-reputation.md#115-player-driven-drama)); no units of its own |
| Relationships | Directed deeds, prior encounters, authorized official states | Structured source-linked interpretations and exceptional victim judgments under existing evaluator rules |
| Commendations, Distinctions and honours | Qualified entitlements, milestones, records and dated succession | Optional independent merit corroboration, not an entitlement |
| Event / Round Table / Mercenary | Canonical identity, actual participation, choices, agreed service and outcomes | Coherent historical account; no new scoring, consent or Gold authority |
| Council | Sealed honours, grievances and replies ([15](15-council-chronicle-living-history-integration.md)) | Attributed entries in both private books; never asks again what a declaration already said |
| Reckoning | Accepted FFA elimination attribution and result revisions | Personal meaning distinct from official attribution; no duplicate adjudication |
| War Room | Authorized revelation and existing eligibility contracts | Q11, Q12, Q09 and Q10 around its contests ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)); the revenge offer; historical context |
| Hero News / Imperial Verdict | Event theme and official conclusions respectively | Complementary personal history; no competing official result |

### Superseded designs

- Replace the three-subsequently-eligible-Battle ordinary invitation cooldown in [10 — Relationships](10-relationships.md) §14.2 and earlier invitation selector/test assumptions. No time/Battle cooldown applies; §10 below governs Event-wide selection. Preserve exact authority, binding, correction and privacy protections.
- No one-per-Battle constraint: binding questions may share a Battle, and reflection and witness limits are per Event (§10.1).
- Extend strict Treachery with High Treason as a specialization, not a new independent scoring route. Preserve Relationship §15 mechanics.
- [08 — Personality](08-personality.md) remains gameplay-measured. The approved First Inscription introduces separate declared preferences, not initial measured values, earned traditions or progression.
- The eight Main Event warfare medals require individualized exceptional merit and independent endorsements under [14 — Commendations, Distinctions & Honours](14-achievements-awards-honours.md#13-chronicle-invitations-and-endorsements). Optional merits and personal interpretations remain available for other independently qualified history.
- Preserve SOC-060–088 (and applicable earlier SOC decisions), with only the explicit invitation selection and exceptional classification amendments above. SOC-089 public correction-history expansion remains deferred.

These are binding cross-system product amendments.

---

## 3. First Inscription and admission

**Owner decisions, 23–26 December 2026 — First Inscription V3.** This supersedes the former six-prompt catalogue and no-prior rule **for new V3 inscriptions only**. Completed V1/V2 inscriptions remain original, immutable historical records. [08](08-personality.md) governs the measured Personality and the bounded declared influence.

### 3.1 Journey

After Steam authentication, acceptance of a valid one-use Emperor's Favour and active league membership, present a one-time **First Inscription** before ordinary league exploration or new Season entry. The Retainer encounters a ceremonial personal manuscript, not a competitive knowledge quiz, skill test, class picker, archetype reveal or manual slider control. Keep the existing book/Season gate, sign-out, accessibility, interrupted-session resumption and saved-before-seal answers. Offer one review with change controls and an explicit, irreversible **Seal the Inscription**; only after sealing reveal the first illuminated Chronicle leaf. A later Season never repeats the ceremony.

The owner-approved experience is **ten short illustrated strategic decisions**, designed for casual AoE2:DE players in approximately 2–3 minutes. Eight declarations concern the four Personality dimensions, two each; the last two add motivation and a sense of fellowship but have **no numerical effects**.

| Chapter | Questions | Declared theme |
|---|---|---|
| I — The Founding | Q1–Q2 | Prosperous ↔ Militarist |
| II — The Frontier | Q3–Q4 | Cautious ↔ Daring |
| III — The Trial | Q5–Q6 | Traditionalist ↔ Innovator |
| IV — The Domain | Q7–Q8 | Settler ↔ Expansionist |
| V — The Oath | Q9–Q10 | Personal motivations and fellowship only |

Every question has **four illustrated choices** plus an unobtrusive text-only **uncertain / depends** option, always valid, never a manufactured midpoint. Every choice is plausible and dignified; a cautious answer is not cowardice, an adventurous answer is not proof of skill. Four choice cards use the light battle-map/parchment artwork contract in [11a §2.2](11a-chronicle-creative.md#22-first-inscription-and-personal-leaf).

### 3.2 Initial questionnaire catalogue

The question ID and ordered A–D answer IDs are stable within V3, for example Q4A, Q4B, Q4C, Q4D; U is a valid uncertainty answer, for example Q4U. Headline, scenario and choice semantics are fixed by the owner; editing their strategic meaning or score order requires the owner. Non-semantic copy polish is delegated, with tests preserving mapping.

**Q1 · Before the First Sword Is Drawn**

*The Town Centre is busy, your scout has ridden out, and there is work enough for every villager. What deserves your attention first?*

A. **Grow the economy** — Establish prosperity before a large muster.
B. **Build a strong economy, then muster** — Economic preparation ahead of troops.
C. **Raise troops while expanding** — Grow the army and the realm together.
D. **Prepare an early attack** — Military initiative comes first.
U. **It depends on the map.** (unsettled)

**Q2 · The Price of an Army**

*You have reached Castle Age, but your resources will not stretch to everything. Where do they go first?*

A. **Build another Town Centre** — Invest first in long-term growth.
B. **Improve the economy and keep a modest guard** — Strengthen prosperity while guarded.
C. **Maintain growth while training a larger army** — Increase military commitment alongside growth.
D. **Turn resources into troops and pressure** — Commit the treasury to the army.
U. **The situation decides.** (unsettled)

**Q3 · Beyond the Safety of Your Walls**

*You can strengthen home or establish a military foothold nearer the enemy. Where do your builders go?*

A. **Behind my existing defences** — Sheltered home strategic works.
B. **To the edge of secure ground** — Cautious outward placement.
C. **To a defended forward position** — A guarded foothold away from home.
D. **Close to the enemy, where pressure matters** — Far-forward strategic commitment.
U. **The battlefield decides.** (unsettled)

**Q4 · The Enemy's Defences Lie Exposed**

*Your scouts discover an unprotected route into the enemy's economy. Your forces are ready, but you cannot be certain what awaits beyond. What do you do?*

A. **Strike immediately** — *Opportunity favours the bold.* (most daring)
B. **Scout further, then commit** — *A good attack begins with information.*
C. **Build up my forces first** — *Better to attack when prepared.*
D. **Secure my own position** — *An exposed enemy may be setting a trap.* (most cautious)
U. **It depends on the battlefield.** (unsettled)

**Q5 · The Army You Trust**

*A new campaign begins, and your civilization offers several ways to fight. Which army feels most natural?*

A. **The army I know best** — Familiar proven forces.
B. **A familiar core with one supporting unit** — Modest adaptation.
C. **A varied force suited to the situation** — Varied, adaptable composition.
D. **Something different each time** — Experimentation with new compositions.
U. **No settled preference.** (unsettled)

**Q6 · When Your Battle Plan Falls Apart**

*Your opponent has prepared an answer to your preferred troops. What comes next?*

A. **Keep my core and find a better way to use it** — Refine the familiar.
B. **Add the counter I know** — Adjust a trusted foundation.
C. **Rebuild around a different composition** — Change military families.
D. **Change the whole approach** — Experiment with a new plan.
U. **It depends on what I see.** (unsettled)

**Q7 · Where Shall Your People Settle?**

*There are resources beside your town and further across the map. Where will the next settlement rise?*

A. **Strengthen one compact heartland** — Concentrated development.
B. **Expand outwards, step by step** — Contiguous growth.
C. **Establish a second distant foothold** — Remote economic settlement.
D. **Claim several distant positions** — Widely distributed settlements.
U. **The map decides.** (unsettled)

**Q8 · Gold Beyond the Hills**

*A rich vein of gold lies beyond the hills, but your miners will be far from home. How do you secure it?*

A. **Work safer gold nearer home** — Consolidated economic position.
B. **Push my borders out gradually** — Secure extension.
C. **Escort villagers to the distant vein** — Remote economic foothold.
D. **Build a lasting mining settlement there** — Long-term distant investment.
U. **It depends on the battlefield.** (unsettled)

**Q9 · When an Ally Calls for Aid**

*In a team battle, an ally signals that their base is under pressure. What would you offer?*

A. **Send troops to defend them** — Profess protective help.
B. **Send resources so they can recover** — Profess economic support.
C. **Strike elsewhere to draw the enemy away** — Profess help through counterpressure.
D. **Coordinate our armies before committing** — Profess deliberate combined action.
U. **I cannot say; it depends.** (valid for primarily solo players)

**Q10 · Why Do You Raise Your Banner?**

*Win or lose, what brings you back for another Game?*

A. **A worthy challenge** — Competition and worthy opposition.
B. **An evening with friends** — Fellowship.
C. **Seeing a plan come together** — Strategic execution.
D. **The surprise of every match** — Discovery and novelty.
U. **A little of everything.** (unsettled)

The first four thematic pairs map **only** to their respective declared axis. Within Q1–Q3 and Q5–Q8, A→D means progressively left→right on that axis; in **Q4 the order is reversed** (A most Daring, D most Cautious). Q9–Q10 contribute to the passage only: they are never proof of effective help, rescue, actual friendship or Reputation. Question choice meanings are independent of AoE2 rating, winning and objective tactical correctness.

### 3.3 Declared versus measured identity

A completed V3 declaration stores its exact versioned answers and a deterministically composed, attributed, dated prose passage. This is **what the player claimed about themselves at sealing**, not what AoF measured or a narrator's verdict. Existing members who seal later are not falsely said to have spoken at original admission. The opening passage is written and stored once with a version/source digest; rendering never rewrites it. No user-adjustable personality slider, archetype, personal rank, initial tradition, honour, Gold, Season Points or new relationship is awarded.

The Imperial Chronicler distils the ten replies into **approximately 90–140 literary words**, usually 3–5 flowing sentences plus an optional final line. Authored, versioned phrase fragments and deterministic composition are required for V3's introductory passage, not runtime free-form AI. Every settled axis should be represented; at least one of the personal answers should enrich the passage. Avoid a mechanical enumeration of all ten answers. If two answers conflict, the opening may preserve that tension rather than flatten it into one stereotype. Uncertainty means no professed position, not balance. Do not invent future successes, deeds, motives or traits, and use the Retainer's safely rendered name. Make the actual passage worth reading and permanent.

**Specimen, illustrative combination (not a fixed outcome):**

> Before the Emperor's seal, Aldric spoke of a realm built to endure. Prosperity would precede conquest, and familiar armies would carry the first banners. Yet when the enemy left the road unguarded, Aldric professed a willingness to hazard the field rather than wait behind his walls. He imagined his people settled far beyond their first hearth, and counted the company of friends among the true prizes of war. So the Chronicler recorded his intentions, while the deeds that might honour—or challenge—them remained unwritten.

The book preserves that First Leaf **exactly**, even if future measurements and prose composition change. The declaration supplies a small, temporary **prior to an eligible public Personality projection** under [08 §10](08-personality.md#10-longitudinal-personality-progression); it does not change the gameplay-derived measurement, qualifying evidence or earned identity. Numerical mappings and any provisional numerical output remain server-side and unseen during the ceremony.

### 3.4 What later Battles can—and cannot—test

As sufficient independently qualified comparable Battles accumulate, the **owner-private Personal Leaf** may offer a *dated* follow-up reflecting consistency, difference or change between the original declared disposition and later measured play. This is not a quest, an instruction to play artificially, an accusation of dishonesty or a league-public verdict. The original wording remains immutable. See [08 §10.5](08-personality.md#105-first-inscription-v3-small-declared-prior-and-later-comparison) for the comparison gate. Never append a reflection merely because one Battle differs; use source chronology, correction-aware stable qualification, context and measurement consistency. No new notification or repeat per-Battle announcement is needed.

**Measurement limitation:** Cautious ↔ Daring currently measures *forward strategic building placements*, **not** whether a player spotted an unguarded route, chose to attack immediately, showed courage or caused a successful raid. A later note may contrast Q4's professed daring with a sustained home-ground strategic posture, but may **not** claim whether a specific opportunity was seized. Likewise Q9's professed aid cannot be promoted to factual rescue without independent qualifying evidence, and Q10's motivation cannot be inferred from replay activity. No moral or psychological judgments. Use the existing Chronicle's silent truth guard [§4.2](#42-claim-discipline).

Example of a permissible bounded historical contrast, when strictly supported: *"Aldric spoke readily of venture; across later campaigns, his strategic works more often rose on guarded home ground."* The comparison must be omitted where qualification, context or consistency does not support it. Genuine sustained changes can receive later commentary, never a rewrite of the original inscription.

### 3.5 Migration, access and activation

- **New V3 only:** a completed V1/V2 inscription and passage stay byte-for-byte unchanged and count as completed. Do not re-question a Retainer or infer a new V3 numerical prior from old responses. A started V2 draft resumes and seals with its saved V2 catalogue and composer; never silently mix versioned IDs, drop draft answers or backdate sealing.
- **Server authority:** reuse owner-private inscription service and immutable completion, validated stable IDs, active linked membership, revision fencing, retries, draft recovery, server-only collections and book/Season gate. No client writing server-only records or exposing declared-to-numeric mappings.
- **Visibility:** before each applicable genuine Personality evidence gate, authenticated league viewers get only a neutral **Developing** state, not numeric sliders, inferred direction, provisional midpoint, prior or hidden declared answer. After qualifying, an authorized summary may be visible before the Grand Opening as in 08. The original passage, answers and declaration-versus-play comparison remain owner-private. Relationships and other Chronicle protections stay independently veiled. Apply the same rule to every owner/public reader, stored page, cache, API and notification.
- **Existing rollout:** V2, its runtime flags and live staging are not evidence of V3 implementation or activation. The owner retains control of activation, approval records and any hosted data operation. Implementer works in a separate branch/PR under [AGENTS.md](../../AGENTS.md); privacy, measured Personality values, versioned configuration, corrections and source admission make the behaviour change **high-risk** and subject to independent review.

### 3.6 V3 acceptance

1. Exactly ten named, readable prompts, four illustrated choices plus honest uncertainty per prompt; casual players without competitive terminology can finish ordinarily in 2–3 minutes, including accessible desktop/mobile and keyboard focus.
2. Versioned draft-resume, saved edits, explicit seal, retry, stale revision, idempotent completion, book lock and normal Season entry; completed V2 and unfinished V2 preserved.
3. No archetype or numeric result at sealing; deterministic, dated, attributed literary First Leaf with several qualitatively distinct combinations, mixed intentions, all-uncertain responses, safe long names and no invented deeds.
4. Zero premature Personality disclosure; an eligible V3 initial prior up to 10% fading to zero by ten comparable canonical Battles; missing/uncertain declarations neither create sample evidence nor midpoint. Legacy gets zero influence, corrections rebuild the bounded projection without mutating measured history.
5. Owner-private comparison appears only after qualifying consistent evidence; clear aligned, opposed, mixed, variable, context-limited and corrected-source tests; no fabricated immediate attack, courage, motive or aid.
6. Existing admission/auth, Chronicle privacy, source truth, non-Personality progression, Season controls and revelation boundaries unchanged. Test exact same visibility through all current read models/callables and caches; emulator tests for protected collections.
7. Only genuine owner-run EU staging end-to-end testing establishes owner acceptance. Local/synthetic/CI tests alone do not enable flags, change approvals or constitute a hosted release.

---

## 4. Shared evidence and historical measurement principles

### 4.1 Canonical evidence

The normal independent historical unit is one authenticated owner × counterpart × canonical Battle entry. A Battle may contain several Games; each may contain several recorded incidents. Duplicate POVs, uploads and revisions do not multiply entries or independent encounters.

Use the current accepted Event/Match/plan/Game chronology, original source revisions, Retainer and slot mappings, authority, mode, association, coverage and existing admission gates. Never use upload or response arrival order as gameplay chronology. Retain the first shared eligible Battle even where no personal interaction is established. Every eligible shared Battle has a restrained factual ledger entry, including quiet Battles; repeated co-presence alone does not warrant expanded narrative or Relationship effects.

### 4.2 Claim discipline

| Claim class | Permitted language |
|---|---|
| Observed fact | What the admitted source actually establishes |
| Bounded inference | Qualified inferred pressure, engagement, commitment or spatial context, with honest language |
| Confirmed outcome | Current accepted result, attribution, verified execution or entitlement within its exact scope |
| Attributed testimony | What the identified author recalls, recognizes or judges; not omniscient fact |
| Historical comparison | Earlier independently qualified facts, applicable scope and genuine chronological order |

Recorded requests are not completed production, building construction, executed combat, damage or successful rescue. Tribute orders are not delivery; movement near an ally is not assistance. Declared stance is not effective alliance; reciprocal declarations alone are not trust. Common-target participation does not prove a conspiracy, coordinated success or material help. A verified winner does not prove victory method. Accepted elimination attribution does not necessarily establish a literal killing blow. Suppress declaration-knowledge-interrupted details from prose under the existing source policy.

**Silent truth guard (owner decision, 21 December 2026).** The evidence decides which verb the Chronicler may use; the prose never states its own limits (no lines such as “the orders are certain; what reached the field is not”). A claim the evidence cannot carry is left out, never hedged in the text.

| Evidence | Verbs allowed | Example |
|---|---|---|
| A command or order | sent, turned, ordered, set out, laid foundations | “Cedric turned his horsemen toward Baldwin's woodlines.” |
| Proof by later use | raised, held, trained from, kept | “From the walls he had raised, he trained his first knights.” |
| An official result | prevailed, fell, carried the day, yielded | “Baldwin yielded in the twenty-third minute.” |
| Attributed testimony | said, judged, called it | “Baldwin judged it a betrayal.” |

Missing evidence is not zero, innocence, guilt or evidence of the opposite tendency. Unknown alignments, effects or responsibility remain unknown. Do not use prose or testimony to fill missing objective proof.

### 4.3 Historical time scopes

- **Before the Battle:** independent earlier qualified history only.
- **Within the Battle:** applicable source-current facts, alignment, incidents and accepted outcomes.
- **Current authorized standing:** official current state for epigraph/current context only; historical milestones may be separately annotated at their actual historical dates after authorized revelation.

Never project present standing, rating or interpretation backwards. Preserve historical declarations and real testimony dates. A late binding judgment applies to its original incident only through the authoritative evaluator, not by falsifying its submission date.

---

## 5. Narrative composition

### 5.1 Editorial significance

| Category | Normal treatment |
|---|---|
| Ordinary | One restrained factual sentence |
| Noteworthy | One to three sentences about an actual notable circumstance |
| Historical development | Two to four sentences, usually one historical callback |
| Turning point | Distinctive but restrained treatment of a truly exceptional event; sufficient space for essential facts and judgment |

These categories govern editorial presentation, not scores, awards or progression. Ordinary entries should dominate naturally; no quotas or random selection.

Filter claims for authorization **before** selection. Prioritize exceptional incidents, genuine reversal/contradiction, first meaningful interaction/development, substantive directed competition/pressure/assistance, deliberate choice and ordinary facts, in that general order. After revelation, authorized meaningful credited movement, first reciprocity and stage crossings may contribute. Do not use hidden scores, thresholds or progression to select pre-revelation prose, length or decoration.

Use one principal narrative family and normally one supporting detail or callback; retain all distinct essential facts within the same entry. Attributed reflection is attached separately to its own incident. Capped genuine conduct remains narratable without implying credited progression. Do not repeat several facets of the same deed as separate earned recognitions.

### 5.2 Initial narrative families

Each family requires the applicable current source/authority and opportunity gates; examples are not new evidence admission methods. “Prior” means independent earlier canonical Battle, not another Game/POV.

| ID | Family and minimum narrative predicate | Nearest misleading alternative to exclude |
|---|---|---|
| N01 | First shared Battle; first meaningful direct interaction only when separately established | Co-presence = direct relationship |
| N02 | Completed deliberate challenge/choice of opponent | Unplayed, cancelled or refused invitation |
| N03 | Qualified stronger opposition, streak context or verified voluntary disadvantage, correctly scoped at the time | Assumed skill, applied handicap or helplessness |
| N04 | Substantial attributable active resistance, even in defeat | Duration, passive survival or being targeted |
| N05 | Directed contest and independently established counterplay | Assigning both sides the same actor evidence |
| N06 | Renewed deliberately chosen contest after earlier completed choice | Mere roster coincidence |
| N07 | Unequal fortunes / accepted qualifying repeated competitive results | Team outcomes treated as personal duels |
| N08 | Actual reversal, first relevant victory or broken qualifying streak | Unsupported comeback within a Game |
| N09 | Substantive directed economic pressure | Inferred kills, destruction or automatic Hostility |
| N10 | Renewed pressure with independent prior vulnerability/context | Ordinary repeated raid automatically exceptional |
| N11 | Distinctive concentration against a specific Retainer with relevant alternatives and coverage | Roster size alone, normal flank or routine 1v1 focus |
| N12 | Accepted attributable Reckoning elimination | Self-asserted or unverified king killing |
| N13 | Attributable directed protective intervention with actual beneficiary and earlier threat/need | Shared team, nearby forces or presumed rescue |
| N14 | Completed voluntary mutually agreed Mercenary service after the helper's genuine formal Warmup | Unfulfilled offer, payment alone or cancelled service |
| N15 | Former competition followed by genuinely directed help | Changing team assignment alone |
| N16 | Earlier cooperation followed by independently distinctive antagonism | Ordinary former-ally opposition automatically a breach |
| N17 | Directed help after earlier antagonism | Automatic forgiveness, reconciliation or reverse weakening |
| N18 | Strict rupture, hostile aftermath, king loss, responsibility and binding victim judgment | Stance change or ordinary elimination labeled Treachery |

N18 includes the High Treason specialization. Factual source-qualified stance declarations, reciprocal declarations, common-target participation, material requests, ordinary withdrawal and subsequent attributable opposition remain available as bounded supporting templates under existing source rules. No unsupported effect or intent.

Contextual modifiers include qualified underdog victory, winning streak, historical military commitment/variation, forward placement, relevant independently qualified Distinction, first assistance or reciprocity, and authorized historical milestone. None establishes a new mechanical contribution. Defer spectacular escapes, actual conversion, completed destruction or rescue unless independently proven.

### 5.3 Shared Battle and Event thread

Each pair entry draws on shared canonical Battle context: actual Event title, Battle phase, format, admitted participants, alignment per relevant Game/incident, and accepted result. Reuse this common framing without creating duplicate mechanical records or a new authoritative Event chronicle.

| Circumstance | Treatment |
|---|---|
| Fixed 4v4 or other team format | Identify actual fellow combatants and opposing hosts; attribute victory/defeat to the side |
| Direct interaction in team play | Describe only attributable actor→counterpart conduct |
| Multiple Games | Synthesize one pair-Battle account; respect changed alignments and outcomes, do not flatten them |
| No significant directed deed | Concise shared team-Battle history |
| Dynamic diplomacy | Describe only qualified effective alignment at relevant historical moment; distinguish from requests |
| FFA / Regicide | Appropriate contest/king-survival framing without assuming cooperation or responsibility |

For the planned Lombardi 4v4, if eight admitted Retainers actually fought beneath two banners, that shared phrase, Event title and accepted outcome unify the individual leaves. Example for a teammate: “At Lombardi, Edmund fought beneath the same banner as Aldric. When substantial pressure was directed towards Aldric's settlements, Edmund committed aid to their defence. Their banner ultimately prevailed.” Example for an opposing Retainer without direct interaction: “William fought beneath the opposing banner at Lombardi, where Aldric's side prevailed.” Both are hypothetical.

Reusable format grammar (1v1 contest; 2v2 companies; 3v3 hosts; 4v4 two banners; FFA field of competing Retainers; Mercenary service; Regicide contest for survival of kings) must follow actual admitted facts, not planned format alone. An existing optional owner-authored Event introduction/title can provide atmosphere; do not require new per-Event maintenance. Hero News may manually tell the larger thematic story, separate from the automated Chronicle and Imperial Verdict. News does not become mechanical evidence or authorize stronger historical claims.

---

## 6. Historical memory and literary variation

Derive compact historical context from the existing authority and read model: first shared Battle, first qualified interaction by family/direction, prior accepted competitive results/streaks, completed chosen contests, actual directed competition/assistance/antagonism, exceptional incidents, authorized milestones and previously used narrative families. Do not introduce a second history ledger.

Repetition language requires relevant earlier independent Battles. Mutual quarrel requires prior independently reciprocity-eligible hostile actions from both directions; do not infer mutual hostility from one victim. Career renown-style callbacks require at least two prior distinct Battles of the relevant visible deeds; do not select actor framing arbitrarily in symmetric contests. Before revelation refer to visible history only.

**The narrator (owner decision, 21 December 2026).** The player should feel the Chronicler was watching *them*. Every entry starts from a **fact sheet** of facts the player may already see: the occasion (Event title, Battle phase, format, map, date), the people (names, civilisations, sides, the Emperor if present), the shape of the Game (length, the hour each side reached Castle Age, the first raid, the largest engagement, who resigned), the qualified deed and its narrative family, their history (times met, wins on each side, streaks, last meeting, first occurrences), the callbacks and openings this book has already used, and attributed Council and Chronicle testimony, kept separate.

- **Memory:** refer back to the player's own history (“their fifth meeting”, “for the first time since Lombardi”). A callback needs a real earlier entry. First occurrences (a first win, a first alliance, a first betrayal) are always marked.
- **Variety from content, not synonyms:** each entry chooses a lead (occasion, outcome, choice, history or turning moment), one telling detail from the fact sheet, at most one callback and one closing.
- **Repetition guard, per book:** no opening used in the last 10 entries, no sentence pattern in the last 20, never the same callback twice in a row. Dry wit appears at most about once in 10 entries, never in betrayal, judgment or solemn recognition ([11a §1.2](11a-chronicle-creative.md)).
- **Proportion:** ordinary, one sentence with one telling detail, and a quiet evening of Warmups is one line for the Event, not one per Game; noteworthy, one to three sentences; development, two to four with a callback; turning point, as long as the facts need.

How the prose is written is in [11a §1.3](11a-chronicle-creative.md). Text is stable for unchanged facts, authority and prose version, and is rewritten when a correction changes its facts. Safe factual fallback when richer composition lacks evidence; the guard never suppresses a genuine new fact.

Illustrative longitudinal arc (not a required distribution): first opposition → chosen stronger opponent → third eligible loss and possible reflection → active resistance → first same-side encounter → actual directed help → first relevant victory → voluntary service in another's aid → serious antagonism contrasting earlier cooperation → strict rupture and attributed judgment → later directed help → renewed contest. Many ordinary entries between these occasions. Later reconciliation does not erase historical betrayal. No guaranteed relationship stage follows merely from the passage of time.

---

## 7. Event history integration

### 7.1 Round Table and Mercenary service

Consume completed deliberate choices, accepted actual results, contemporaneously qualified rating comparisons, winning streaks, verified applied disadvantage and service completion. Never infer a played contest from a challenge offer, acceptance, cancellation or refusal. Purchasing a handicap alone does not establish actual applied disadvantage or a deed.

Retain the approved Mercenary contract: genuine own formal Warmup first, voluntary mutual consent, frozen terms, authoritative assisted Battle, reservation/caps, and completion. Preserve existing Gold and participation protections; prior legitimate Council records remain valid accounting inputs. Narrative, gratitude and decline of reflection do not change payment or rewards.

Repeated deliberate contests, third qualifying defeat, unexpected service by a recurring opponent and unusually meaningful assistance are valuable contexts. Ordinary warmups and routine team assistance do not trigger questions merely by occurring.

### 7.2 Main Events, FFA and Reckoning

Use accepted FFA elimination attribution and official outcomes once, including relevant repeated personal eliminations, reversals, qualifying sole victory and actual Emperor participation. Preserve directional attribution and independent qualification; do not call a coalition victory a sole victory, or a sole victory necessarily unaided.

Use qualified effective cooperation, distinct targeted pressure, temporary alignment, former cooperation followed by antagonism and strict betrayal where actually established. A common target is not an alliance or Bond by itself. Accepted Reckoning attribution may support strict king-loss responsibility only through the existing strict resolver.

Reckoning remains the authority for official FFA elimination testimony, result, bounty and associated scoring. Do not ask again who eliminated a player or who deserves Gold. A Chronicle reflection is optional personal interpretation of a linked incident, not another Reckoning or a way to amend official results. Preserve applicable existing Reckoning testimony cutoffs; Chronicle late judgment rules do not extend them.

### 7.3 Player-driven drama

**Owner direction (19 December 2026):** the roles players play and the conflicts they declare through league features should become more prominent entries and narration. A role is the player's own choice: the league never asks for, records or tracks one, and never labels a player with it. It recognises a role only through the deeds and drama the player creates in league features (owner, 20 December 2026). The features are challenges, Mercenary service, FFA eliminations, Council speech, Chronicle judgments and War Room challenges.

The Chronicle still narrates only what was genuinely played or declared, with the declaration attributed to its author. It never presents a declaration as an established fact, and it never invents motives. Its rare invitation limits are unchanged.

**Owner decisions (21 December 2026):**
- The Chronicle narrates completed challenges, Mercenary service and Reckoning eliminations in V1 ([#400](https://github.com/Mathias-ao/League-of-Friends/pull/400)). Without it the drama is weighed but never told.
- **Prominence.** A completed drama act (a played chosen contest or a sealed voice, [10 §9.4](10-relationships.md#94-player-driven-drama)) raises its entry one category in §5.1, to Historical development at most. A locked-in betrayal and the legendary contests of [12 §§7–8](12-war-room.md#7-exceptional-relationship-transitions) are Turning points.
- A Nemesis Challenge, a settling Grudge Match and a Brothers in Arms that reaches Q12 are narrated with their Q12 outcome once both answers are in.

---

## 8. Player reflection catalogue

**Owner decision (21 December 2026, Chronicle development pass):** twelve questions in three classes. Q11 and Q12 came with the drama weights decision of the same day as the stage gates of [10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026). That decision also lets answers move a recorded episode one grade ([10 §9.4](10-relationships.md#94-player-driven-drama)). Each trigger is a measurable significance bar. Rarity comes from the triggers, not from a cap per Event (§10.1). One shared structured invitation service; High Treason specializes the Treachery judgment rather than duplicating it. First Inscription is separate from historical reflections.

All questions require actual current source-linked context, correct respondent and relevant incident. A trigger is a fact the recording, an official result or the Council has already established, and it uses only facts the respondent may already see (§13). Use natural non-leading copy; describe what is established and invite the author's perspective. Include uncertain, defer and decline options; compatible choices where approved. Preserve the existing source-supported automatic interpretation independently of response. M, D and effective alliance are as in [14a](14a-opening-mastery.md) and [14b](14b-attainment-requirements.md).

| ID / literary title | Class | Respondent | Trigger and significance bar | Answers and effect |
|---|---|---|---|---|
| Q01 — The Measure of an Opponent | Reflection | The defeated player | Third consecutive 1v1 Battle defeat against the same opponent. Once per unbroken streak; team defeats do not count | Greater command / greater skill, but I may yet surpass them / equals / uncertain. “Greater command” opens the protected Rivalry III regression gate (§9.1). It also lowers the opponent's recorded R2 one grade. “May yet surpass” acknowledges the skill and declares a rivalry: it raises the opponent's recorded R2 one grade, counts as the respondent's own Rivalry under R2 and opens a revenge offer (below), without opening the gate. The others are history only |
| Q02 — A Deed of Fellowship | Reflection | The player helped | A significant assist (below) while the player was under attack, or help from someone the player opposed in 3 or more earlier Battles. Mercenary service never triggers it: that help is paid, and its payment and one Chivalry unit ([09](09-reputation.md)) are all it earns | Particularly important / welcome and unexpected / ordinary / uncertain. “Particularly important” raises the helper's recorded assist (B1) and protection (CH1) one grade; “ordinary” lowers the assist one grade. No Bond units of its own |
| Q03 — The Nature of the Contest | Reflection | The player on the receiving end | An opponent made at least 5 raid episodes and aimed 75% or more of them at this player when others were available (N11), or distinctive hostility after earlier fellowship (N16). Not asked if the player sealed a Council grievance about the same incident | Worthy contest / personal antagonism / both / ordinary / uncertain. Worthy contest raises the opponent's recorded R2 one grade, plus the respondent's Rivalry 0.5. Personal antagonism raises the recorded H1 one grade, plus Hostility 0.5 under H2, not added to a grievance's +1 for the same incident. “Ordinary” lowers the episode one grade |
| Q04 — The Broken Alliance | Binding | The victim | Every strict Treachery prerequisite of §11.2 apart from the judgment. Or a grievous [Stolen Victory](10-relationships.md#152-the-stolen-victory), asked right after the Grand Reveal. A sealed grievance about the incident is acknowledged in the wording | Fair game / betrayal / withhold judgment; after a Stolen Victory also “I would have done the same”. Betrayal: the stage table of §11.3. Fair game and “the same”: no exceptional effect. Unanswered: pending, no effect |
| Q05 — The Weight of Opposition | Witness | An ally or opponent who faced the deed, in the mix of [14 §13.1](14-achievements-awards-honours.md#131-team-format-requirements) | A candidate for Royal Executioner’s Star, The Iron Tempest or Sovereign’s Summit ([14 §§11.4, 11.6, 11.7](14-achievements-awards-honours.md)) | Exceptional / noteworthy / ordinary / uncertain. “Exceptional” is an endorsement toward the medal; nothing else changes |
| Q06 — The Strength of Resistance | Witness | An ally or opponent who faced the deed | A candidate for Holy Cross ([14 §11.8](14-achievements-awards-honours.md)) | As Q05 |
| Q07 — The Fallen Crown | Binding | The Emperor, as victim | Q04's trigger, with the participating Emperor as victim | Fair game / High Treason / withhold judgment. As Q04, with the High Treason designation |
| Q08 — The Turning of the Heart | Binding | The player whose feelings would change | A Bond III+ advance blocked by active Hostility III+, or the reverse ([15 §4.4](15-council-chronicle-living-history-integration.md)), or qualified help received from someone the player holds Hostility toward (H3) | It softened / it did not / uncertain. “Softened” raises the recorded help one grade and permits the weakening or the crossing; “did not” lowers the help one grade and keeps the standing; silence keeps the evidence waiting |
| Q09 — The Judgment of Supremacy | Binding | Both players | A valid Trial of Supremacy concluded ([12 §6](12-war-room.md)) | The defeated player: acknowledge / do not acknowledge. The victor: a short reflection. The defeated direction needs the explicit acknowledgment |
| Q10 — The Last Word | Reflection | Both players | A legendary final contest concluded ([12 §8](12-war-room.md): The Last Contest, Battle to the Death) | A short structured reflection; history only |
| Q11 — The Recognition | Binding | The author of the direction | The direction holds the units and reciprocity for stage III, or for Hostility the one-sided grievance gate ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)) | “Do you now count Cedric your rival?” (or “…hold a grudge against Duncan?”, “…count Edmund a true companion?”): yes / not yet. Yes: stage III. Not yet: stays II with units banked, asked again after the next qualifying incident |
| Q12 — The Reckoning | Binding | Both players | A completed Nemesis Challenge or settling Grudge Match, or a won Brothers in Arms, between a pair holding the stage IV units, or a significant recorded event ([10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026)) | Rivalry: acknowledge the other's superiority / call it an easy victory / acknowledge each other's worth / neither. Hostility: “Is the grudge settled?” yes / no. Bond: “Would you stand beside them again, whatever comes?” yes / no. The outcome tables of 10 §10.3 set the stages |

**Significant assist (Q02).** The worker's current defensive-assist count includes any teammate who fights once in a Battle at an ally's base, which is ordinary team play. Q02 needs all four:

1. **A real threat (a serious attack):** an enemy attack on the player's base zone that the player did not provoke there, lasting at least 60 s, with at least 20 enemy combat objects selected into it.
2. **The helper came:** the helper's force was sent from outside that base zone after the attack began; units already stationed there do not count.
3. **Real weight:** the helper committed at least 15 combat objects, or at least a third of the defending force, and kept fighting for at least 30 s of the attack.
4. **Not routine:** the same helper and player raise Q02 at most once per Event, and joint defence of a shared choke point counts for neither.

The outcome does not matter: a failed rescue still counts (09 CH1). These are candidate config values, to be checked against the genuine recording corpus, and need a stricter worker detector. The Defensive Assists Distinction ([14b](14b-attainment-requirements.md)) uses the same definition. The worker measures it (`deedEvidence`, 24 December 2026): an attack needs at least one real attack order against the base or its defenders. In the genuine 3v3, 9 of 48 attacks last 60 s with at least 20 combat objects, and 7 if only objects given an attack order count. The earlier "4 of 43 raids" read unit lists incorrectly.

**Revenge offer.** When a player loses a close Game to a rival, either as the third loss in a row (Q01) or by having a winning streak against them broken, the War Room offers that player a revenge challenge against the rival: The Upset where its eligibility holds ([12 §6.1](12-war-room.md)), announced through the significant-event window ([13](13-ui-ux.md)). A “may yet surpass” answer to Q01 also opens it. It is an offer only: the usual eligibility and Gold apply, and declining costs nothing. A Game is close when it lasted at least 30 minutes, both sides reached Castle Age within 2 minutes of each other and each raided the other at least twice (candidate config values).

**Council and Chronicle together.** Under the three-source rule ([15](15-council-chronicle-living-history-integration.md)), a recorded rupture plus the victim's Council grievance locks in a betrayal: Bond weakening under B4, Hostility +1, and Turn on Ally at Practiced. A Strict Treachery's exceptional stage effect still needs Q04 or Q07. The Council confirms; the Chronicle settles.

Merit wording must not suggest a medal will be granted or require endorsement of an accusation. Ask a single meaningful question, not several unrelated prompts bundled into a form. Sample prompts: “Thrice now has victory eluded you against Cedric. Do you reckon yourself his equal still, or has he shown the greater command of the field?” “How would you have the assistance he offered you that day remembered?” “The last time Duncan's name was written beside yours, it was beside a fallen king. Has today softened how you hold him?”

**How other systems respond.** An answer is attributed testimony in the evidence layer. Each system reads it through the shared evidence reader and applies its own rule; no system reacts to another system's result.

| System | Takes from answers | Never takes |
|---|---|---|
| Relationships | One-grade moves on recorded episodes (Q01–Q03, Q08), Q01 gate, Q03 Rivalry or Hostility, Q04/Q07 stage table, Q08 crossings and weakening, Q09 acknowledgment, Q11 and Q12 stage gates | Bond from gratitude alone; reverse Hostility; reciprocity without the respondent's own conduct |
| Reputation | Context for an already qualified deed; Q02 “particularly important” raises CH1 one grade ([09 §11.5](09-reputation.md#115-player-driven-drama)) | Units from an answer alone; Cruelty from any answer |
| Recognition | Q05/Q06 endorsements toward warfare medals; Q04 or Q07 for Turn on Ally at Elite | Any award from testimony without the deed |
| War Room | Stages that answers helped set, which open Grudge Match, Feud and Trial of Supremacy; the revenge offer | Eligibility from an answer that is still pending |
| Personality, Season Points, Gold, Power Rating | Nothing | Everything |

---

## 9. Cross-system interpretation and honour recognition

### 9.1 Relationship effects

Preserve the independent directed tracks, source-supported default progression, overlap rules, reciprocity, regression, caps and single historical evaluator of 10.

- Q01: one independently qualified explicit skill-superiority acknowledgment is sufficient for the applicable pair gate protecting stage III Rivalry; no reciprocal answer required. Opening the gate is not weakening of the respondent's Rivalry, and later rating changes do not relock it. Actual regression requires separately qualifying weakening.
- Q02: corroborates an independently qualified assistance interpretation only, moving its grade one step ([10 §9.4](10-relationships.md#94-player-driven-drama)). No standalone gratitude units, reverse Bond, reverse Hostility weakening or automatic reciprocity. An “ordinary” answer lowers the helper's recorded deed one grade but never erases it.
- Q03 worthy contest: raises the opponent's recorded R2 one grade and gives the author Rivalry 0.5. Personal antagonism: raises the recorded H1 one grade and gives the author Hostility 0.5 (H2), not additive to a stronger same-incident effect in that direction. Ordinary: lowers the episode one grade. Both may qualify independently; neither cancels the other track.
- Chronicle-based ordinary reciprocity requires explicit relevant Relationship meaning plus independently qualifying own conduct by the respondent in the SAME linked Battle. Testimony, victim status, received aid and attributed elimination alone do not supply reciprocity.
- Serious independently qualifying antagonism may weaken the actor's established Bond under B4; being betrayed does not automatically weaken the victim's Bond. Directed help may independently reconcile the helper's Hostility under H3; receiving help does not.
- Q04/Q07: only the binding actual victim judgment combined with full strict proof activates the exceptional effect in §11. Fair game has no exceptional effect; independently qualified ordinary competition remains possible.
- Uncertain, silence, decline and free-text notes carry no automatic progression or penalty. Two authors may remember the same incident differently. Neither overrides the other.

### 9.2 Reputation and Personality

Gallantry may share evidence of formidable opposition or determined resistance; Cruelty may share independently qualified pressure context; Chivalry may share protective intervention or completed service. Reflections enrich the historical interpretation of these actual deeds and give no units of their own; only Q02 “particularly important” moves a recorded CH1 one grade ([09 §11.5](09-reputation.md#115-player-driven-drama)). They are never proof of a moral intention. Maintain the independent permanent career tracks and admission rules of [09 — Reputation](09-reputation.md). The First Inscription is the only declared-identity input; ordinary reflections do not change measured Personality.

<a id="93-achievements-awards-and-honours"></a>

### 9.3 Commendations, Distinctions and honours

Remember valid recognition and succession under the [sixteen-honour catalogue and three legendary recognition families](14-achievements-awards-honours.md). For the eight Main Event warfare medals, require a qualified Statistics deed, player-specific exceptional merit, eligible independent witnesses, source-linked questions and sufficient binding endorsements before independent entitlement. Four medals take their endorsements from the Council instead ([15 §4.6](15-council-chronicle-living-history-integration.md#46-telling-the-deed-council-attestation-for-four-warfare-medals)); the other four use Q05 and Q06. Keep other independently qualified recognition free of this compulsory process. Testimony does not prove objective effect or generate its own entitlement. Preserve the difference between qualification, award date and historical occurrence.

---

## 10. Invitation selection, submission and correction

### 10.1 Final rarity policy

**Owner decision (21 December 2026):** the fixed per-Event caps are replaced. A question is asked only when a catalogue trigger (§8) meets its significance bar: a quiet Event asks nothing, and a dramatic one asks what it needs. The scope is respondent × complete canonical Event, including formal Warmups, Mercenary Battles, Main Event and Reckoning. A standalone War Room challenge forms one equivalent occasion, including a multi-Game series, without becoming an ordinary scoring Event.

| Rule | Approved policy |
|---|---|
| Binding (Q04, Q07, Q08, Q09, Q11, Q12) | Always asked, no limit: history cannot be settled without them |
| Witness (Q05, Q06) | At most one per witness per Event. If a player could witness two medals, the stronger candidate is asked first, and the other medal looks for its other witnesses |
| Reflection (Q01, Q02, Q03, Q10) | At most one per player per Event, chosen by priority (§10.2) |
| Pair rest | The same reflection about the same pair is not asked again within the next two Events. A genuinely new incident of a higher class still is. Binding questions never rest |
| First Inscription | Separate one-time mandatory admission; not counted |
| Declined/expired/withdrawn/retried invitations | Do not issue a replacement for the same incident |
| Qualification | Deterministic, narrow, evidence-linked; no probability, random suppression or hidden-stage proximity |

In a typical Event a player meets no question; in a dramatic one (for example a betrayal, a medal candidate and a third loss in a row) a player could meet three, because of what happened rather than a quota.

Evaluate candidates consistently as authoritative evidence becomes available. Deduplicate overlapping representations of one incident and reuse a structured response where its explicit meaning actually satisfies multiple independent contracts. No duplicate question for a Treachery/High Treason label, merit and Relationship interpretation of the same deed, or Reckoning facts already obtained. Distinct relevant meanings must not be inferred from unrelated answers.

Offer the Judgment of Supremacy (Q09) to both Retainers after a valid Trial, and The Last Word (Q10) to both after a legendary final contest. Answers stay private. The qualified decisive victor's transition derives from the result, while the defeated direction requires its explicit binding acknowledgment and settlement.

### 10.2 Priority and timing

Selection priority, binding before witness before reflection:

1. High Treason and strict Treachery binding victim judgments, then the other binding questions (Q08, Q09, Q11, Q12).
2. Required warfare-medal witnesses.
3. Major historical development, distinctive personal conflict or historical contradiction.
4. Other narrowly qualified meaningful reflection, including superior skill.

Within a class, the higher significance bar wins, then the earlier incident in canonical order and identity, never upload order. Reflections are offered after the Event's results settle, never during Warmups. Binding and witness questions are offered as soon as their evidence is complete. There is no target fill rate and no random suppression of otherwise identical qualification. Separate factual capture from invitation admission. A reflection not chosen stays as a factual incident; no answer is invented for it.

Implementations must explicitly demonstrate deterministic handling of late recordings, pending qualifications and corrected/reopened Events: preserve immutable bindings, offer available binding cases before reflection, and do not silently discard late evidence. Exact closure/settlement timing and deterministic within-priority tie details are technical design/calibration responsibilities, not permission to change this policy. A late qualifying incident cannot displace an already issued invitation.

### 10.3 Interaction and transaction safeguards

Use a quiet feather/reflection affordance at the incident and the existing optional authorized plum dispatch for an offered/deferred invitation. Present contextual factual wording, structured choices, then separate review and explicit binding confirmation. Explain attribution, applicable publication/consent and genuine-error correction before save. Do not advertise mechanical outcomes or pressure the player to optimize scores.

Permit “Not now”, “Leave unwritten” and uncertainty. Optional raw notes remain private and non-scoring; no inference from free text. Multiple compatible choices resolve independently; contradictory betrayed/fair-game choices are prohibited. No compulsory historical questionnaire or interruption during play. Unanswered strict offers remain pending indefinitely and private; decline/silence is not a fair-game judgment.

Retain exact source, incident, respondent, counterpart, authority/policy revision and the binding to the incident's own Season (§12.1), authenticated owner transaction protections, immutable submission and stable invitation identity. Prevent duplicate issuance/submission on retry, concurrent requests, stale state, source supersession, account/Season changes or reconnect. No second invitation for the same incident. Bind correction to original author and original incident. If a correction removes the incident's evidence, the answer's effect is withdrawn and rebuilt, and the answer stays in the book with a short dated note.

Genuine original error or material original misunderstanding requires impartial uninvolved authorized review and original-author resubmission; later changed opinion is insufficient. Apply late qualified or corrected judgments at the original incident position with real submission/audit dates. Reevaluate pending choices when new evidence arrives. Preserve all independent automatic progression and official Event decisions.

---

## 11. Betrayal, Treachery and High Treason

### 11.1 Four historical distinctions

| Circumstance | Chronicle and mechanical treatment |
|---|---|
| Ordinary diplomatic change | Factual qualified history; no automatic hostility or question |
| Significant breach of fellowship / experienced betrayal | Q03 where independent distinctive context qualifies; attributed personal experience, R2/H2 and B4 only under their own respective conditions |
| Strict Treachery | Complete strict proof and actual victim's binding judgment; exceptional Hostility transition |
| High Treason | Strict Treachery against the historically recognized participating Emperor; distinctive designation and same exceptional transition |

A player may experience betrayal without king loss. The Chronicle may capture that perspective through Q03, but it is not formal Treachery, except a grievous Stolen Victory (§11.2). Ordinary former-ally opposition, alliances ending, and attacking or defeating the Emperor legitimately are not High Treason.

### 11.2 Strict prerequisites

Preserve full EX1: independently established effective mutual alliance, ordered attributable unilateral rupture, separately qualifying hostile aftermath, confirmed victim king loss, attributable responsibility, applicable association/mode/mapping/provenance/order, and the actual victim's explicit binding judgment of betrayal. Accepted Reckoning testimony supports responsibility only under the strict resolver. No ordinary inference or accusation fills missing strict evidence.

**The Stolen Victory (owner, 24 December 2026)** is the second road: an ally cast out just before a Wonder, relic or King of the Hill victory. [10 §15.2](10-relationships.md#152-the-stolen-victory) owns its proof, its order of deeds and its numbers.
- **When:** privately, once the Grand Reveal has played. It never interrupts the Reveal, and “Not now” keeps it in the book.
- **Wording:** facts first, no accusation, no mention of effects: “For forty-two minutes your banner stood beside Cedric's. Three minutes before his Wonder triumphed, he cast it down. How shall this be remembered?”
- **Answers:** “A betrayal.” / “Fair game.” / “I would have done the same.” / “Leave it unwritten.”
- **Said once:** a grievance sealed before the answer is named in the wording. The Council never asks a player to repeat the judgment, and the two together count as one incident.
- **The other side:** the accused is not questioned. They have their reply in the Council ([15 §5](15-council-chronicle-living-history-integration.md#5-council-interaction-permanence-and-public-proceedings)).

For **High Treason**, establish in addition that the actual victim was the recognized Emperor at the historical Battle time and genuinely participated. Use the same proof rigor: turning on an effective ally and responsibility for loss of the Imperial king. Do not introduce an arbitrary destruction count, Cruelty stage or administrative discretion. The Emperor answers as actual victim, not as administrator judging unrelated Retainers. Offer Q07 instead of Q04 for that incident.

Example: “Was this the accepted course of the contest, or an act of High Treason against the Crown?” Fair game, explicit High Treason, or withhold judgment. Fair game gives no exceptional effect. No answer is pending, not guilt or acquittal. No automatic judgment from the Emperor's role.

### 11.3 Mechanical continuity

| Victim→former ally Hostility immediately before qualifying incident | Result |
|---|---|
| 0, I or II | III — Enmity |
| III | IV — Blood Feud |
| IV | V — Internecine Strife |
| V | V |

High Treason inherits this exact strict Treachery stage effect once, at the incident's historical position. Each distinct incident claims 2 units of ordinary strengthening capacity against the affected directional Hostility Event allowance of 3, under Relationship initial calibration; this is capacity consumption, not added score. Allocate exceptional claims first in qualified chronological order, then ordinary within remaining capacity, no debt; replay at actual historical positions. The guaranteed stage transition is not lost when remaining ordinary capacity is zero. Preserve separate later qualified weakening and valid historical peaks. Internecine Strife is unilateral, secret, incident-triggered from current IV; no ordinary threshold or automatic mutual Feud. A later valid regression may reduce current stage without erasing the valid historical incident. Source correction may invalidate original incident or peak.

No automatic reverse Hostility, Bond effect, Reputation, reciprocity, extra multiplier, Season Points/Gold punishment, award or epithet. Do not incentivize pursuit. Potential War Room significance is reserved for its separately approved design; no special challenge, stake or reward granted here.

### 11.4 Historical treatment

Use an appropriately restrained source-linked turning point and distinct authorized motif (Broken Alliance / Fallen Crown). Before revelation, narrate only authorized facts and publication-permitted attributed judgment, not hidden stage, peak or eligibility. Do not imply irreversible hatred, disgrace, intention or mutual feelings. Once authorized, the historically dated annotation may record the exceptional designation and attribution: “Having broken his alliance with the Emperor, Edmund was established as responsible for the loss of the Imperial king. The Emperor subsequently judged the incident an act of High Treason.”

A later independently qualified protective deed may contrast with earlier treason; never infer pardon or forgiveness. Qualification is independent of successful rendering.

---

## 12. Manuscript and player experience

### 12.1 Personal book and navigation

One authenticated owner-bound book. Own Player profile opens the Personal Leaf; another Retainer's profile opens their bookmark within the authenticated owner's book, never their private book. The Personal Leaf contains name, authorized portrait/identity, original First Inscription, authoritative earned Distinction collection, valid dated honour history and private record/PB ledger where approved. Display at most three explicitly selected showcased record codes; permit selection/removal, no automatic promotion of arbitrary records. Preserve actual Distinction, upgrade, revocation and trophy transfer semantics. Correct invalid values/entitlements, preserve valid dated succession.

Bookmarks represent people, not current standing. Derive rail from authorized current league directory independent of Relationship state; deterministic muted colours with collision resolution, self dark archive ribbon. Individual leaf: counterpart name, epigraph, continuous oldest-to-newest Battle narrative, Event/date grouping where useful, marginal imagery and linked attributed reflections. No dashboard strips or score bars in book. A quiet unwritten leaf means no available written account, not zero hidden progression. Indicate actual partial coverage where applicable without revealing hidden exclusions.

**One Chronicle across Seasons (owner, 2 January 2027).** The Chronicle never starts over. A new Season opens a new chapter in the same book, and when two players meet again their shared leaf continues under that chapter.
- **The chapter opening** names the Season and stands before its first entry on a leaf. A leaf without an entry in that Season shows none. Event and date groupings stay inside it. It never mentions a hidden standing.
- **Everything carries over:** earlier entries, sealed words, answers, unanswered binding questions, Relationships and consecutive defeats (Q01). Limits that count per Season start anew.
- **Between Seasons** the book stays open. Anything from the last Season can still be read, answered and completed within its own time limit, also by a player who has not entered the next Season.

### 12.2 Visual identity

Parchment, restrained medieval ornament, readable one-column manuscript, decorated initials/medallions and braided marginal spine where appropriate. Reusable motifs for first account, contest, challenge, resistance, pressure, aid, service, Reckoning, reversal, reflection, rupture and Imperial crown. No ornamental claim beyond authorized facts; flames cannot imply destruction without proof.

Before revelation, epigraph and motifs derive from visible history alone. After revelation, official authorized current standing may supply deterministic prose epigraph, subtle low-saturation marginal accents; mixed histories remain neutral, dormancy expressed without invented feelings. Do not print secret Internecine Strife as an epigraph label or recolour names/bookmarks/headings to signal hidden progression. Prose remains primary, and authorized state is not projected backwards.

Desktop: manuscript modal/panel, stable bookmark navigation and comfortable reading column. Mobile: horizontal bookmark strip or accessible person selector, no required horizontal page-turn gesture, single readable column. Keyboard navigation, focus management, semantic controls, contrast, reduced motion and responsive scrolling are mandatory.

### 12.3 New ink and dispatches

First opening treats already existing history as old ink; later unseen stable entry IDs may receive subtle ink reveal. Seen identity is owner/pair scoped, not prose version or regenerated text. Corrections do not manufacture new-entry celebration; reduced motion disables ink/scroll animation. Use existing dispatches only: optional plum for offered/deferred authorized reflection, gold for genuinely new valid honour, existing authorized relationship notifications after official qualifying standing as applicable. Preserve established masthead priority/maximum two flags plus More, source corrections retract without celebration. No new notification centre, hidden stage teaser or extra rewards.

---

## 13. The veil, publication and security

Authorization filters precede selection, significance, variants, epigraph, motifs, dispatches and API/cache projection. Two histories with identical authorized visible facts but different concealed progression must produce identical pre-revelation observable output (including question selection, length, prominence, bookmark order and notification behavior), apart from the Q11 and Q12 exception below. Internal scores, shadows, hidden stages/peaks, eligibility and threshold proximity must not leak indirectly.

Retain separate applicable authorization for earned identity/Distinctions, Personality and Reputation summaries, and Relationship revelation. Personality and Reputation profile summaries are visible to every authenticated Retainer before and after the Grand Opening; their detailed evidence stays protected. After the opening, current Relationship stages are visible to the league and the full directional history only to the concerned pair ([12 §3.2](12-war-room.md#32-access-and-veil)). Chronicle books stay owner-private, with narrower protection for secret legendary Hostility and testimony.

| Reflection state | Publication |
|---|---|
| Offered/unanswered/declined | Private; no publicly inferred meaning |
| Submitted but pending qualification | Private to author and authorized reviewers |
| Resolved qualified judgment | Explicitly attributed league-visible only under applicable consent, source-specific privacy and revelation authority |
| Resolved not-qualified judgment | Same applicable authorization; exact “Not Qualified — No Relationship Effect” label for Relationship judgments, neutral supported explanation; no restricted evidence |
| Raw private notes, audit, internal exclusion details | Private/authorized review only |

**Before the Grand Opening (owner decision, 21 December 2026):** questions are still asked and answers recorded, so history is complete at the opening. Their effects are computed but stored veiled; the Chronicle text, the stages and the medal results appear at the Grand Opening, in the historical order of the incidents. Two players with the same visible history get the same questions, whatever their hidden standings, with one exception.

**Q11 and Q12 exception (owner decision, 21 December 2026):** Q11 The Recognition and Q12 The Reckoning depend on hidden standings and are still asked before the Grand Opening. Each question is private to the player answering it. It never names a stage, units, a threshold or how close one is, and never says whether the counterpart was asked or what they answered. No one else sees that it was asked, and its result stays hidden until the Grand Opening. A player may infer that their own Relationship has deepened; the owner accepts this.

Resolve compatible choices individually without exposing pending siblings. Publication permission alone does not reveal hidden progression; no public accusation mechanism. Retain SOC-060–088 and defer SOC-089 public correction-history expansion. High Distinction testimony uses appropriate consent and independent privacy policy; never publish raw notes or imply an award grant.

Preserve owner-bound authenticated getPlayerChronicle (no arbitrary target book identity) and restricted getSocialHistory reviewer authority. Sanitize private DTOs: no audit/shadow marks, internal scores, evidence identifiers, hidden exclusions or other-player private notes. Account changes, source revisions, authority changes and consent invalidation fence stale responses and cached drafts. No expanded public data access or runtime activation.

---

## 14. Implementation dependency requirements

Reuse existing source authority, the approved single historical evaluator and Chronicle read-model foundations (AOF_PLAYER_CHRONICLE_V1/V2, AOF_SOCIAL_INCIDENTS_V1 / AOF_SOCIAL_HISTORY_V1 as applicable). Conceptual requirements are not a mandate for a new database, parser, service or architectural migration.

| Dependency | Required outcome |
|---|---|
| Event, Battle, Game, rating and results | Current qualified canonical identity/order, actual teams, accepted results and historical comparisons |
| Round Table / Mercenary | Reuse completed genuine choices/service and approved terms/caps, actual handicap proof |
| Reckoning | Reuse accepted attribution and exact result/incident revisions; strict resolver for king-loss proof |
| Statistics / source methods | Admitted directed competition, resistance, pressure, assistance and context with coverage; broader unsupported methods remain Pending |
| Relationships | Existing evaluator for interpretation, capacity, reciprocity, exceptional transitions and correction; revised invitation policy |
| Personality | Separate declaration and measured state; authorized mature comparison |
| Honours | Independent entitlement and mandatory source-bound witnesses for the eight Main Event warfare medals. Other qualified merit reflection stays optional. |
| Council | Sealed declarations with the recorded incident that opened each ([15 §4.3](15-council-chronicle-living-history-integration.md)) |
| Revelation / War Room | Existing authorized projection and validated historical context, no invented eligibility |
| Chronicle | Stable owner/pair/Battle identity, versioned factual claims, source-bound reflection, deterministic composition, owner-scoped seen state |

Conceptually maintain stable pair-Battle ID independent of prose version, Event/date/order, authority revision, source-current claims, visible historical context, narrative family/significance, variant version, motif and associated judgments/coverage. Reuse prior storage/projections where possible. Exact schema and integration architecture belong to Organiser.

Source correction, withdrawal, mapping or chronology changes must rebuild affected historical context and downstream callbacks, results/streaks, qualifying judgments, exceptional transitions and award references. Recompose only affected history and legitimate dependents. Preserve stable IDs/seen state where identity remains the same; correct pair identities when mapping changes. Duplicate source/POV cannot duplicate scene or credit. Preserve valid evidence when an unrelated claim is Pending. Keep private audit and real dates; stale invitation response cannot attach to a different source incident. No deployment, data backfill, public grant or feature activation from this document.

---

## 15. Calibration and acceptance

### 15.1 Final product policy versus calibration

The owner approves the narrative concept, V3 ten-decision First Inscription and separate declaration, twelve question types in three classes with measured triggers (21 December 2026), deterministic narrow qualification, two-Event pair rest for reflections, optional merit corroboration, strict High Treason specialization, manuscript structure, source truth, publication and cross-system boundaries. These are not open alternatives.

Outstanding calibration/implementation: exact rare merit thresholds and qualified positive/nearest-negative methods; broader effective alliance, vulnerability, alternative target and defensive/assistance proof; exact selector/source-binding and Event settlement integration under §10; current source/read-model readiness, genuine replay validation, narrative wording/variant balance, motifs/epigraphs, accessible onboarding/reading UX, and authorized cross-player revelation scope under the other approved designs. No invented measurements or new scoring values. Owner E2E testing evaluates experiential fit; do not tune toward an arbitrary question frequency quota or change independent Relationship/Reputation/award thresholds merely to create stories.

### 15.2 Historical and literary acceptance

- CHR-A01: five eligible quiet pair Battles produce five restrained stable entries. Multiple Games/POVs of a Battle produce one pair entry. Distinguish first overlap from first actual interaction.
- CHR-A02: same 4v4 produces coherent shared Event context on all relevant leaves; actual allies/enemies and team outcomes are clear; no fabricated individual duel, assistance or reciprocal progression. Multi-Game alignment changes remain accurate.
- CHR-A03: genuine prior independent family/direction supports repetition or reversal; correction and chronology changes rebuild only affected context. Missing evidence is not zero. Never project current state into earlier facts.
- CHR-A04: truthful request/inference/confirmed outcome wording; no invented damage, rescue, tribute delivery, intent, alliance or king kill.
- CHR-A05: a lower-rated frequent loser can have meaningful resistance and assistance stories. Ordinary entries remain concise and distinct important incidents remain visible; deterministic variants/fallback and stable IDs. Review genuine 20- and 50-Battle histories for repetition, coherent chronology, understandable prose and meaningful contrasts.
- CHR-A06: Event theme/title and shared Battle context work without generation at page load or manually maintained per-Event templates. Hero News, Reckoning and Imperial Verdict remain distinct.

### 15.3 Invitation, judgment and integration acceptance

- CHR-Q01: one sealed versioned First Inscription per Retainer (V3 or preserved legacy), resumable draft, valid uncertainty, private deterministic opening passage, book/Season gates and preserved earlier history; V3's bounded prior changes eligible Personality presentation only, never gameplay measurement or earned progression.
- CHR-Q02: identical qualifying circumstances produce deterministic candidates without random suppression; routine 1v1/team/FFA defence and Mercenary service do not trigger. Across Warmups, Mercenary and Main Event, at most one reflection per player, one witness question per witness, and unlimited binding questions; the same reflection about the same pair rests two Events.
- CHR-Q03: binding cases outrank witness and reflection candidates, including when a Main Event follows Warmups. Every distinct strict incident is asked. Reflections wait until results settle. Late evidence, correction, duplicate retries and decline cannot issue a replacement question for the same incident.
- CHR-Q04: actual respondent, canonical incident and revision fences; explicit review then binding confirmation, compatible choices, mutual exclusion for contradictory verdicts, uncertainty/defer/decline/silence no penalty. Stale source, account/Season change, concurrent submission and authorized correction tested.
- CHR-Q05: Q01–Q03 and Q08 move a recorded episode one grade within 0.5–3 and create none; Q01 opens gate without weakness; Q02 no reverse Bond or automatic reconciliation; Q03 H2 is non-additive, only qualified own conduct + relevant meaning supplies reciprocity, both interpretations independent. Disagreement and silence preserve ordinary facts/progression.
- CHR-Q06: Verify objective deed and exceptional merit, eligible witnesses, supported-format endorsements, required beneficiary acknowledgment and one correction-aware entitlement. Cover refusal, pending evidence, insufficient or duplicate endorsements and the nearest ordinary negative. Other recognition remains independently qualified.
- CHR-Q07: Reckoning facts not solicited twice. Completed chosen contest/service and accepted elimination used without inventing gold, rewards or reverse effects.
- CHR-Q08: full strict objective prerequisites and actual victim binding judgment; fair-game/no-response/ordinary rupture/ordinary emperor defeat/missing alignment or attribution produce no exception. High Treason requires historical Emperor victim and one effect per incident; no administrative override.
- CHR-Q10: Q11 is asked only when units and reciprocity (or the one-sided Enmity gate) for III are held; “not yet” keeps the units and asks again after the next qualifying incident. Q12 follows a completed stage IV contest or a significant recorded event, and every answer pair gives the result in [10 §10.3](10-relationships.md#103-stage-gates-owner-decision-21-december-2026). Before the Grand Opening both are private and name no stage, unit or counterpart answer.
- CHR-Q09: strict unilateral III/IV/V transitions and capacity, no mutual Feud or automatic reverse effects; later qualified reconciliation preserves valid incident/peak; invalid source correction retracts them. Late qualified judgment at original incident position, true audit date retained.

### 15.4 Privacy and presentation acceptance

- CHR-V01: metamorphic test, same authorized visible facts with different hidden states yield identical pre-revelation content, selection, length, ornaments, questions, bookmark order, notifications and cache/API-visible fields. Q11 and Q12 are the only exception, and only the player asked sees them (§13).
- CHR-V02: owner-only book paths, appropriate public/consent/revelation authorization, resolved attribution and exact not-qualified label, raw notes/pending sibling isolation, no private reviewer/audit leak or hidden current/peak state.
- CHR-V03: authorized revelation adds applicable current epigraph/historical annotations without falsely rewriting past facts; no hidden stage hint, correction celebration or retroactive claim of testimony.
- CHR-U01: directory/bookmark stability, self-leaf collection with actual entitlement semantics and up to three explicit showcased records; unwritten/partial history honest; no auto-award or auto-promote.
- CHR-U02: continuous readable chronology, first opening old ink, later unseen stable entries only, correction no new-entry effect; keyboard/focus, mobile navigation, accessibility and reduced motion.
- CHR-U03: existing dispatch limits/priority, optional reflection experience and binding disclosure; no routine questionnaire, no mid-play interruption or second notification centre.

Evidence acceptance requires genuine admitted recordings and actual Event interactions with positive and nearest-negative examples, duplicates, partial/withdrawn/corrected sources, valid authorization and owner E2E. Controlled fixtures establish specific invariants, not proof of authentic source-method completeness. Explicitly report each unsupported feature or Pending method rather than claiming readiness from this design.

---

## 16. Deferred features and implementation clarifications

Defer story generation at page load, bespoke per-Event manual Chronicle writing, replay-engine simulation, unsupported effect/receipt claims, extra routine question families, expanded award catalogue, new High Treason penalties/rewards, new War Room eligibility mechanics and SOC-089 public correction history. Keep any future extension separately authorized.

Implementation planning may stage work around reliable book/canonical context, shared deterministic narratives, source-linked reflections, exceptional integration and authorized revelation, reusing existing components. This is a dependency suggestion, not a prescribed release sequence. No parallel scoring engine, separate question database, new manual approval system, deployment or implementation assignment is authorized.

---

## 17. Sources and detailed contracts

- [08 — Personality & Earned Identity](08-personality.md), [09 — Reputation](09-reputation.md), [10 — Relationships & Shared History](10-relationships.md), [12 — War Room](12-war-room.md) — independent design boundaries; express supersessions in §2 govern conflicting Chronicle-specific policy.
- [Player Chronicle Book V1](../../architecture/player-chronicle-book-v1.md) — owner book, read projections, narrative/history and privacy foundations.
- [Relationship V1 approved baseline](../../architecture/relationship-v1-approved-baseline-2026-10-13.md), [SOC-001–057](../../architecture/social-relationship-decisions-001-057.md).
- [Integrated semantic decisions](https://github.com/Mathias-ao/League-of-Friends/blob/1886ba3a93fc87c66d268a9dcfc75ca15a74b968/docs/project/AOF-V1-INTEGRATED-SEMANTIC-DECISIONS-2026-10-28.md), [recognition numbers and identities](../../design/recognition.md), [#218](https://github.com/Mathias-ao/League-of-Friends/issues/218), [#193](https://github.com/Mathias-ao/League-of-Friends/pull/193), [#217](https://github.com/Mathias-ao/League-of-Friends/pull/217) — frozen honours selections and historical test-only evidence; optional testimony amendment above supersedes compulsory draft assumption.
- [#195](https://github.com/Mathias-ao/League-of-Friends/issues/195), [#215](https://github.com/Mathias-ao/League-of-Friends/pull/215), [#236](https://github.com/Mathias-ao/League-of-Friends/issues/236), [#278](https://github.com/Mathias-ao/League-of-Friends/pull/278) — experiential interpretation, quiet ledger, dispatches, authority and correction protections; old cooldown superseded.
- [#299](https://github.com/Mathias-ao/League-of-Friends/pull/299), [#300](https://github.com/Mathias-ao/League-of-Friends/pull/300), [#301](https://github.com/Mathias-ao/League-of-Friends/pull/301) — Event economy/Reckoning/FFA and completed voluntary mutual-consent Mercenary service.
- [Design Library source index](../SOURCE-INDEX.md), particularly S08, S09, S12–S15. Historical snapshots do not establish current deployment or implementation readiness.

---

## 17a. Council V2 trial (17 December 2026)

Named grievances and replies are attributed in both private Event books, and the words survive a correction. Current rules are in [15](15-council-chronicle-living-history-integration.md) and §8; the [trial record](../../council-v2.md) is history.

## 18. Final approved concept

A Retainer first describes who they believe themselves to be. Their Battles establish what they actually do. The Chronicle remembers their encounters, determined resistance, fellowship, reversals, earned recognition and rare betrayals, using attributed personal interpretation where it genuinely matters. Team Battles belong to one coherent Event while retaining independent histories. The majority of Battles write their own history without asking anything. When the veil is lifted, authorized accumulated history can become tangible in the War Room.

The Living Chronicle is the historical connective tissue of AoF, not a second authority over its systems. Its strength is a credible human story drawn from genuine play, precise evidence and rare meaningful testimony.
