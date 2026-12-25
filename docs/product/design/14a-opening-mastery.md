# 14a — The Progression of Mastery: openings and the Three Schools
**Status:** Owner-approved product requirements, 9 December 2026. The numbers in §§2–4 were approved as recognition config version 1 on 20 December 2026 ([14b](14b-attainment-requirements.md)); source qualification outstanding.  
**Authority:** Companion functional contract to [14 Recognition, Edition 1.4](14-achievements-awards-honours.md), with [07 Statistics](07-statistics.md) and [Recognition and Ceremonial Identity](14-recognition-ceremonial-identity.md). This document is the single home for opening/School predicates. No implementation, grants, artwork commission or deployment authorized.

## 1. Binding design

Retain eight principal opening archetypes: Drush, Scout Rush, Archer Rush, Tower Rush, Fast Castle (aggression), Boom (economy), Naval Rush (Water Opening Distinction), Fish Boom (Hybrid Opening advanced variation). Boom is the sole new progressive family: **38 progressive families / 152 rank positions**. All previous specialized families, including Perfect Dark Age, Monk–Siege, Town Center Count, Forward Castle and Persian Douche, remain independent and unchanged. Three additional single-stage lifetime School Distinctions are secret, not ranked families, High Distinctions or a fifth rank. No changes to the 64 Commendations, 26 records, two trophies, other epithets, High Distinctions or legendary War Room recognition.

Initiate recognizes meaningful basic execution; Practiced sound execution; Expert difficult advanced play; Elite exceptional strategic completeness, not professional mechanical perfection. Calibration references: Initiate 800–1000, Practiced 1000–1200, Expert 1250–1400, Elite approximately 1500 (1450–1550), Schools between Expert and Elite (~1400–1450). These are approximate execution difficulty targets, not verified Elo conversions, AoF Power Rating thresholds, population percentiles, quotas, eligibility restrictions or automatic awards. Fifth tier deferred. Preserve direct highest-rank qualification, lifetime retention and correction. A specialist of any rating can qualify. No victory, prescribed population click, exact villager allocation, compulsory build script or professional micro. Do not equate requests to executed outcomes.

Each progressive opening rank and each School must independently qualify from a single canonical Game in an admitted league context. Different ranks/routes may share evidence; one Game can independently satisfy multiple families/Schools; duplicate recordings do not create more grants. No cross-Game stitching, no required previous rank, no extra reward or mandatory endorsement. A higher rank may have a different complete route; lower-rank variant conditions are not automatically inherited if the higher route explicitly replaces them. Require shared core, relevant row gates and a complete named continuation, not a weighted score compensating missing requirements. Same-family simultaneous routes award only the highest rank; ties use stable route ordering and earliest qualifying source for displayed provenance, not extra collectibles. Preserve one evolving shield and at most one applicable branch ribbon. Other independently valid route evidence can remain auditable.

## 2. Measurement contract and candidate shared gates

All numbers in §§2–4 are initial configurable calibration candidates, not activated defaults. All times are in-game minutes:seconds, inclusive bounds unless specified. F/C/I = qualified projected Feudal/Castle/Imperial arrival, not research click or actual completion. Standard nominal durations 130/160/190 seconds, source/catalog civilization and patch validated; cancellation and plausible research sequence screened, no blind reliance on first/last request. Dark Age Militia requests occur before valid F; where a route requires a pre-click sequence, compare to the Feudal research request explicitly. Normal standard-start land Random Map is baseline; water/hybrid use comparable opportunities below. Which settings switch an opening off is decided in [02, Supported game settings](02-events.md#supported-game-settings). Patch changes, handicap-altered opportunity and unsupported formats are separate Pending methods, not pooled. Use existing official Game admission, valid actor/opponent, start conditions and source revision. Warmup/Main/War Room applicability follows existing ordinary Distinction rules and actual supported context; no new competitive admission.

| Symbol / gate | Operational meaning |
|---|---|
| Q(unit, t) | Cancellation-aware net qualified new unit requests through deadline, constrained by known producer, legal tech/age, catalog training time and plausible available production opportunity; exclude starting units/free grants. Count only feasible scheduled workload by cutoff, not a queue dump. Unknown quantity, unmatched cancellation or ambiguous producer stays Pending. Not observed trained/surviving units. |
| Site(type, t) | Distinct actor-owned qualified placement sites through deadline, dedup retries and overlapping equivalent footprints. Additional TC excludes verified initial TC; placement ≠ completion/operation. Farms count unique footprint/site, not reseeds at same site; exclude allied sites. |
| Tech(t) | Qualified legal noncancelled research request by deadline with plausible availability and Game duration for research. Free/automatic civ tech only credited from attested equivalent availability at relevant age; record equivalent, not fabricated request. |
| V(t) | Verified starting Villagers + cancellation-aware plausible new Villager production workload through t; no deaths deducted, not live population. Existing AOF_SHARED_ECONOMIC_EVIDENCE_V1 bounded single-producer method must be qualified/extended for multiple TCs and windows, not assume all placement sites operational. |
| D | Initial TC economic discipline through F for basic land/water openings; through C for Castle/Boom/School Sword/Plough routes or through final required Feudal gate if no C. Basic/Good/Strong/Exceptional candidates: ≥80/88/94/97% (owner, 22 December 2026) eligible production opportunity used by feasible Villager workload. Denominator = evidenced initial-TC available time minus validated compulsory age/Loom or other legitimate TC research occupancy (not idle, housing or resource shortage). Clip workload to same opportunity intervals; no double use of producer, no automatic credit for queues. If opportunity cannot be qualified, Pending. For post-C economic continuation use V checkpoints and feasible additional TC opportunities, not universal idle percentage across unverified TCs. On research interruption require trustworthy reconstructed interval or Pending. |
| M | Substantive directed military activity: at least one independently source-qualified actor→opponent offensive/contested episode, ≥4 distinct strong actor-owned military commands within the episode spanning ≥45s, linked to admitted engagement/raid evidence and real opposition, not generic MOVE/STOP or repeated queue spam. Proposed shared ordinary pressure floor; do not grant Cruelty, Gallantry or any social effect. For Club/School military route require attributable relevant unit-line action evidence (if only generic class or unrelated army is known, Pending); no assumed kill, damage, survival or intent. Fixed opposition first; changed alliances/FFA need independently proven opponent at action time. Use through route deadline; source coverage missing is Pending. |
| Eco-F | Double-Bit Axe and Horse Collar by F+4:00 or C, whichever earlier; if no C, F+4:00. |
| Eco-C | Eco-F plus Bow Saw and Heavy Plow by C+5:00. |
| Eco-X | Eco-C plus at least one applicable additional economic technology (e.g. Wheelbarrow, Hand Cart, Gold Mining, Stone Mining) by 30:00; for Elite Boom Imperial follow-through as below. |

Technology equivalence: use a versioned pinned per-civ/patch applicability table, not a generic waiver. Canonical names (not new IDs): wood = Double-Bit Axe/Bow Saw; farm = Horse Collar/Heavy Plow; Crop Rotation optional, not School requirement. Infantry attack = Forging/Iron Casting, armor = Scale Mail Armor/Chain Mail Armor; cavalry attack = Forging/Iron Casting, armor = Scale Barding Armor/Chain Barding Armor; ranged attack = Fletching/Bodkin Arrow, armor = Padded Archer Armor/Leather Archer Armor. Valid free technologies (e.g. automatic age-awarded equivalents) count at attested availability, not imagined research. Missing tech must have owner/Organiser-approved comparable route equivalence (not just a faster time or unrelated tech); no equivalent means affected route unavailable/Pending. Catalog resource costs, training/research durations, civilization unit replacements and applicability must be verified; no universal cross-civ raw unit-count shortcut.

For timings expressed relative to F/C, use the qualified projected age; a prerequisite placement may occur earlier where legal, but required age-specific production/research must be legal. All site/queue/tech deadlines are conjunctive. All continuations require D at row standard; where a specified extended window follows an earlier phase, evaluate both from same Game. Military follow-through uses M where explicitly required, not assumed damage. Calibration should compare genuine recordings of intended skill bands and nearest misses; adjust gates together, not mechanically copy trainer benchmarks.

## 3. Eight opening progression tables

For brevity 'by F+x' means by projected F plus x; corresponding C/I notation likewise. Listed Q counts are cumulative relevant requests within stated phase (do not reuse Dark Age counts as Feudal counts unless explicitly indicated). All units are new qualified requests. Economy D grade applies to every row. All rows require applicable opportunity and source-qualified evidence.

### 3.1 Drush (existing stable family)

| Rank | Common opening gates | Continuation |
|---|---|---|
| Initiate | Barracks before F click; Q(3 Militia) before F and by 11:00; D Basic | F by 13:00; traditional Drush or Men-at-Arms continuation allowed |
| Practiced | Q(3 Militia) before F and by 10:00; Barracks before F click; Loom before F click; D Good | F by 12:00; qualified Men-at-Arms research by F+3:00 OR Range by F+3:00 and Q(3 Archers) by F+7:00 |
| Expert | Barracks before first Mill, both placed by F click; Q(3 Militia) before F and by 9:00; Loom before F click; D Strong | Pre-Mill Drush; F by 12:00; no compulsory advanced continuation |
| Elite | Same Pre-Mill structure; Q(3 Militia) before F and by 8:30; Loom before F click; D Strong | EITHER Drush Flush: F by 11:30, M by F+7:00, Q(6 additional land military) by F+7:00 including ≥3 Archers or ≥3 additional Militia-line units with Men-at-Arms research by F+3:00; OR Drush Fast Castle: C by 17:30, military production by C+2:00, one complete Expert FC unit route by C+5:00, M by C+7:00 |

Early Militia identity remains strict; a classifier that groups Men-at-Arms with Drush is not proof of Dark Age Militia. More than three qualifying Militia is not by itself a higher rank; three is minimum demonstrated core, not a reason to penalize additional valid commitment. Pre-Mill means Barracks before an actual Mill placement, not absence of a Mill. Preserve the existing Drush Flush variant identity for its own genuinely supported route; Elite may also use Drush Fast Castle, superseding compulsory Flush.

### 3.2 Scout Rush

| Rank | F by | Stable by F+ | New Scouts by F+ | Eco / D | Additional gate |
|---|---:|---:|---|---|---|
| Initiate | 12:00 | 2:30 | 3 / 6:00 | Basic | — |
| Practiced | 11:00 | 2:00 | 5 / 6:00 | Eco-F / Good | — |
| Expert | 10:15 | 1:30 | 6 / 5:30 | Eco-F / Strong | ≥1 qualified deer push before F |
| Elite | 10:00 | 1:15 | 6 / 5:30 | Eco-F / Strong | ≥2 qualified distinct deer pushes before F; one advanced continuation below |

Elite continuation A: Range by F+5:00; Q(6 Archers) and Fletching by F+10:00; M by F+10:00. B: C by 20:30, Q(4 Knights or equivalent cavalry) by C+5:00, Forging or Scale Barding Armor by C+3:00, M by C+7:00. Starting Scout never counted as new unit. Deer push requires source-qualified own Scout/herd-directed evidence linked to distinct deer and movement toward own TC food access; no inferred deer kills, food collected, proximity shortcut or credit merely from high food. If map lacks opportunity or source cannot prove push, Expert/Elite route Pending/not applicable; no silent substitute. Deerless alternative is not approved.

### 3.3 Archer Rush

| Rank | F by | First Range by F+ | Archers by F+7:00 | Technology / continuation | D |
|---|---:|---:|---:|---|---|
| Initiate | 12:30 | 2:30 | 5 | — | Basic |
| Practiced | 11:30 | 2:00 | 8 | Fletching by F+6:00 | Good |
| Expert | 10:45 | 1:30 | 10 | Fletching by F+5:00; C by 23:00; Crossbowman and Bodkin Arrow by C+3:00; Q(4 additional ranged) by C+5:00 | Strong |
| Elite | 10:15 | 1:15 | 12 | Fletching by F+4:00; C by 21:30; Crossbowman and Bodkin Arrow by C+1:30; Q(6 additional ranged) by C+5:00; M by C+7:00 | Strong |

No compulsory two-Range script; actual feasible production constrains count. Crossbow–Mangonel is a supported advanced variation if Q(1 Mangonel) and Workshop placement by C+5:00 are qualified, not a replacement for required Crossbowman/Bodkin. No surviving Archer mass claim.

### 3.4 Tower Rush

| Rank | F by | First forward Tower by F+ | Distinct forward Tower sites by F+8:00 | Support / continuation | D |
|---|---:|---:|---:|---|---|
| Initiate | 12:30 | 4:00 | 1 | — | Basic |
| Practiced | 11:45 | 3:30 | 2 | Connected forward campaign against same opponent zone | Good |
| Expert | 11:00 | 3:00 | 3 | Men-at-Arms research and Q(3 Militia-line) by F+6:00; M by F+8:00 | Strong |
| Elite | 10:30 | 2:30 | 3 | Same support with Q(5 Militia-line) by F+8:00; C by 23:00; Q(4 relevant land military) by C+5:00; M by C+7:00 | Strong |

Forward site: own placement in qualified opposing economic territory/approach, not own/allied starting zone or defensive placement. Initial candidate enemy-anchor distance ≤16 tiles, use actual map/opponent opportunity, dedup sites and require coherent pressure, not repeated clicks; candidate direct-pressure radius ≤8 tiles is supporting context not required at every site. Use source-qualified zone rather than distance alone when available; ambiguous attribution Pending. No completed/attacking Tower or resource denial claim.

### 3.5 Fast Castle (aggression)

| Rank | C by | First qualifying Castle military request by C+ | Route commitment | D |
|---|---:|---:|---|---|
| Initiate | 18:30 | 3:00 | Initiate route below by C+5:00 | Basic |
| Practiced | 17:15 | 2:00 | Practiced route by C+5:00 | Good |
| Expert | 16:15 | 1:30 | Expert route by C+5:00, M by C+7:00 | Strong |
| Elite | 15:30 | 1:30 | Elite route by C+5:00, M by C+7:00 | Strong |

At least one complete route, legal producers and applicable unit technology. Route-specific quantitative candidates, not raw global unit equivalence:

| Route | Initiate | Practiced | Expert | Elite |
|---|---|---|---|---|
| Knights | Q2 Knights | Q4 Knights | Q6 Knights + Forging or Scale Barding Armor | Q8 Knights + both Forging and Scale Barding Armor + Iron Casting or Chain Barding Armor |
| Unique Unit | Q2 Castle-produced military UU | Q4 | Q6 + applicable first-tier attack/armor tech | Q8 + applicable Castle-tier attack or armor tech; verified production opportunity |
| Crossbows | Crossbowman + Q4 Archer-line after C | Crossbowman + Bodkin + Q6 | Both + Q10 | Both + Q12 + applicable armor tech or Q1 Mangonel |
| Monk–Siege | Monastery & Workshop sites + Q1 Monk/Q1 siege | Q2 Monks/Q1 siege | Q3 Monks/Q2 siege + Sanctity or Redemption where applicable | Q4 Monks/Q2 siege + relevant Monk technology (Sanctity plus Redemption or Fervor) |

All required buildings placed by C+2:30, tech requests by C+3:00 (Elite C+2:00 except second-stage tech by C+5:00); unit counts by C+5:00, subject to feasible producer workload. Unique Unit route cannot imply operational Castle from placement alone; require credible linked producer. Siege = land siege catalog class, not rams/mangonels assumed equivalent without opportunity calibration. Earlier limited military commitment does not disqualify an independently qualifying transition; display primary archetype remains separate. No automatic requirement for military victory, zero wasted resources, completed Castle Drop or damage. Fast Castle Trophy remains speed-only under its own exact 17:00/maturity/tie rules; no military gate.

### 3.6 Boom (new progressive family)

| Rank | C by | Total distinct TC sites by 22:00 | V by checkpoint | Farms by checkpoint | Tech | D / additional |
|---|---:|---:|---|---:|---|---|
| Initiate | 20:00 | 2 | 60 by 35:00 | 20 | Double-Bit Axe or Horse Collar by C+5:00 | Basic |
| Practiced | 18:00 | 3 | 80 by 32:00 | 30 | Eco-F | Good |
| Expert | 16:30 | 3 | 100 by 30:00 | 40 | Eco-C | Strong |
| Elite | 15:45 | 3 | 115 by 30:00 | 45 | Eco-X | Strong; I by 32:00 |

For each row count TC sites with verified starting TC plus distinct additional post-C sites. Required placement must leave sufficient credible production opportunity to reach V. Use V checkpoint and farm site count through same deadline. Elite is Fast Castle Boom plus economic expansion, not new independent fifth rank or medal. No military ceiling; economic mastery may coexist with warfare. Imperial timing is projected I and does not imply actual live population; feasible TC workload includes Imperial research downtime where it falls inside V window. Triple-digit workload is an intended Expert/Elite milestone, not proof of living 100+ Villagers. Do not silently convert legacy Fast Castle Boom evidence/entitlement to new Boom. See §5.

### 3.7 Water Opening (Naval Rush)

| Rank | Dock by | F by | Distinct Dock sites by F+8:00 | Warship Q by F+8:00 | Tech / follow-through | D |
|---|---:|---:|---:|---:|---|---|
| Initiate | 8:30 | 13:00 | 1 | 3 | — | Basic |
| Practiced | 7:30 | 12:00 | 2 | 6 | — | Good |
| Expert | 6:30 | 11:15 | 3 | 9 | Applicable War Galley upgrade by C+3:00; C by 24:00 | Strong |
| Elite | 6:00 | 10:45 | 3 | 10 | Applicable War Galley upgrade by C+2:30; C by 23:00; M in naval context by C+7:00; qualified landing by 30:00 | Strong |

Eligible maps have substantial navigable water and relevant opposing naval opportunity; Elite requires separated land and feasible transport route. Warship Q excludes fishing/transport ships; select naval military role/civ equivalents. Landing = source-qualified own embarked relevant units, own Transport Ship movement across separated water and attributable unloading on relevant opposing landmass, with meaningful follow-up military or forward economic/military commitment by 32:00 (candidate ≥2 military requests from linked forward producer or substantive directed episode). Transport queue, generic unload command, coastal placement alone or proximity do not prove landing. If retained original command evidence cannot support this bounded chain, Elite remains Pending. No new replay simulator. Preserve Naval Rush branch identity; no separate landing badge.

### 3.8 Fish Boom (Hybrid Opening)

| Rank | First Dock by | Fishing Ship Q by checkpoint | Separate fishing water bodies | Additional | D |
|---|---:|---|---:|---|---|
| Initiate | 8:30 | 3 by 15:00 | 1 | Own Dock, continued land development | Basic |
| Practiced | 7:30 | 5 by 17:00 | 1 | Eco-F and Q(3 land military) by 17:00 OR C by 20:00 | Good |
| Expert | 7:00 | 7 by 19:00 | 2 | Own second distinct water body Dock site by 16:00; Q≥2 linked Fishing Ships per body by 19:00 | Strong |
| Elite | 6:30 | 8 by 19:00 | 2 | Same two-body expansion, separate forward Dock in qualified opponent fishing pond by 20:00; Q≥1 warship linked to forward Dock by 23:00; directed fish harassment and meaningful land military development by 26:00 | Strong |

Elite land gate: Q≥6 land military by 23:00; directed fish harassment = M-style qualified directed episode linked to own naval units and opponent economic fishing target (actual kills not required). Need independent enemy fishing opportunity/target and water connectivity. Third forward Dock does not replace two developed economic ponds; own/neutral expansion and offensive site distinct. 'Sneaky' describes strategic initiative, not proof opponent did not see it. Water body = distinct navigable component on source-qualified map geometry, not mere distance or two Docks on one lake. Producer/site linking and genuine source checks required. Pure single-water maps can qualify lower ranks; do not invent multi-pond alternative. Unsupported multi-pond or fish-target attribution stays Pending.

## 4. The hidden Three Schools (binding meaning, candidate values)

Three **single-stage lifetime Distinctions**, each at fixed intermediate Expert-to-Elite difficulty. No four-rank progression, no numeric mastery score or nameplate medal. None depends on an opening rank, classifier label or other School. Each has a complete independent same-Game predicate. No prior award, victory, exact build order, forced pre-mill, deer, specific starting population or required Elite opening. Shared D/M/Tech definitions in §2. Qualify across Games/Seasons, multiple in one Game allowed.

### 4.1 The Club — early infantry warfare

| Mandatory gate | Initial candidate |
|---|---|
| Early Barracks | Before F research request |
| Militia | At least 3 qualified Dark Age Militia requests; third by 9:00 and before F |
| Loom | Qualified request before F research request (clear legal sequence) |
| Advancement | Projected F by 12:00 |
| Economy | D Strong through F |
| Actual strategic activity evidence | M linked to Militia-line action during Dark Age or early Feudal, by F+4:00; must include attributable Militia conduct, not unrelated Scout action |

Pre-Mill is optional. No Men-at-Arms technology or advanced continuation required. Measures actual directed early infantry commitment rather than mastering an exact opening sequence; lower strategic complexity than Elite Drush and no mandatory Pre-Mill Expert gate. No kill/idle-time claim.

### 4.2 The Sword and Bow — military development

| Gate | Infantry route | Cavalry route | Ranged route |
|---|---|---|---|
| Feudal-phase Q by 18:00 | 6 Militia-line requests after F | 6 new Scouts after F | 12 Archers after F |
| Feudal tech by 18:00 | Men-at-Arms + Forging OR Scale Mail Armor (Men-at-Arms compulsory; one of the two Blacksmith techs) | Forging OR Scale Barding Armor | Fletching |
| Projected C by | 22:30 | 22:30 | 22:30 |
| Castle tech by C+2:30 | Long Swordsman + Iron Casting OR Chain Mail Armor (Long Swordsman compulsory) | Light Cavalry upgrade OR Knight route with Iron Casting or Chain Barding Armor; Knight route requires actual Q(Knights) below | Crossbowman AND Bodkin Arrow |
| Additional Q after C through C+5:00 | 4 Militia-line with qualified Long Swordsman availability | 4 Light Cavalry-line or Knights matching chosen route | 4 Archer-line with qualified Crossbowman availability |
| Economy | D Strong through C | D Strong through C | D Strong through C |
| Military activity | M by C+7:00, relevant infantry line | M by C+7:00, relevant cavalry line | M by C+7:00, relevant ranged line |

Any one complete route; no combining partial routes. Tech alternatives refer to exact named lines or attested civ equivalents, not arbitrary Blacksmith tech. Infantry must have Men-at-Arms/Long Swordsman development; Knight is alternative to Light Cavalry only in cavalry continuation. Pre-C count excludes Dark Age Militia and starting Scout. Timing allows less rigid Feudal openings; no deer requirement or early opening classification. For ranged route C 22:30 and tech 2:30 are more forgiving than Elite Archer (21:30/1:30); count/activity/continuation must be evaluated together with Expert/Elite candidates, not claimed equivalent from time alone. For cavalry and infantry, calibrate sustained production and technology burden relative to intended ~1400–1450 reference. No direct comparison to Elo as gate.

### 4.3 The Plough — agricultural prosperity

| Mandatory gate | Initial candidate |
|---|---|
| Projected C | By 17:00 |
| Expansion | ≥3 total distinct TC sites (verified initial + post-C additional) by 22:00 |
| Villager workload | V≥105 by 30:00 |
| Farming | ≥45 distinct Farm sites by 30:00 |
| Mill tech | Horse Collar and Heavy Plow by C+5:00 (or attested equivalent) |
| Wood tech | Double-Bit Axe and Bow Saw by C+5:00 (or equivalent) |
| Economy | D Strong through C; feasible multi-TC post-C workload |

No compulsory Crop Rotation, Imperial advancement, military ceiling or fastest opening. Farm investment and mill improvements distinguish this from general Boom. Elite Boom requires earlier Castle, V≥115, same farm threshold and TC deadline, Eco-X including all Plough technologies and an extra upgrade plus I by32. Elite Boom therefore has a stricter nested candidate envelope; Plough can qualify without Elite. Eco-F in Elite is earlier than the Plough's C+5 deadline. For equivalent civ routes preserve this ordering. If genuine trials reveal farm or tech opportunity makes Plough harder than Elite, adjust candidate farm/tech windows or count downwards while retaining agriculture identity; no new structural mandatory gate. No live Villager or farm-income claim.

### 4.4 Epithet and secrecy

**Master of the Three Schools** retains stable AR2_EPITHET_THREE_SCHOOLS. Require exactly all three valid School entitlements, not old Elite Drush/Scout/Archer/Fast Castle/Boom flags. Stable lifetime title, voluntary equip, independent correction. Weaker later performances never revoke. Affected source correction withdraws invalid School and dependent active title if no other valid same-School witness; valid independent Schools/history remain. No automatic historical conversion/grandfathering; preserve old provenance and versioned entitlement audit, explicitly reconcile legacy grants with Organiser before migration/reprojection. If no legacy grant exists, establish through audit rather than assume.

Secret discovery is binding. Before earning a School, no player-facing name, locked shield, counter, progress bar, checklist, prerequisite hint, tooltip, search suggestion, catalogue total implying hidden content, pending route, notification or data/API/cache asset metadata exposing it. Before earning the epithet, no public or owner-facing unearned title/prerequisite checklist, '2 of 3' or clue revealing missing Schools. Authoritative internal config, acceptance fixtures and owner/admin design review may contain complete predicates under appropriate authorization; a player owning a Retainer account is not automatically an admin. Once a School validly earned, show only that earned identity, deed and ordinary personal correspondence/Chronicle under existing authorized rules. Everyone else sees it too, with its explanation, on that player's profile and in the Imperial Verdict ([14 §8.2](14-achievements-awards-honours.md#82-master-of-the-three-schools), owner, 25 December 2026). Do not expose other unearned Schools or link to a hidden title. Once all three valid, reveal title and three earned prerequisites together through personal dignified dispatch and historic remembrance; voluntary equip and ordinary public visibility rules apply. No shared ceremony before authorization; High Distinction bestowal not appropriate for ordinary School. Corrections neutral; don't advertise removed/never-earned hidden prerequisites or send speculative/pending notices. Public earned identities follow existing access/revelation rules; secrecy concerns undiscovered recognition, not secrecy of an earned equipped epithet. Do not recruit friends for tests.

## 5. Registry and implementation boundaries

Keep all existing AR2_ACH identifiers, AR2_EPITHET_THREE_SCHOOLS, AR2_TROPHY_SWIFT_ASCENT, all record and Commendation identities, reserved variants and historical lineage. Existing registry remains legacy technical source until explicit reconciliation: 37 progressive entries + 1 new Boom stable ID to allocate through current registry procedure, 3 new single-stage School IDs (not 12 ranks, not medals), branch evidence and versioned predicates. Preserve Drush Flush and Fast Castle Boom historical IDs; Fast Castle Boom's new economic role belongs under Boom, not a silent rename/reassignment of AR2_ACH_FAST_CASTLE__FAST_CASTLE_BOOM or its prior grants. Plan explicit mapping/version transition and historical audit; no copying old grants to new Boom or Schools. Preserve exact historical values of older records/trophies and accepted source methods; no retroactive requalification without authorized policy and source revision. **Done with F1 (25 December 2026):** the numbers of §§2–4 are in [recognition.json](../../../functions/config/recognition.json) and the identities, with Boom and the Schools, in one [server-only list](../../../functions/src/engines/recognitionCatalogue.ts) that replaced the registry. Fast Castle Boom keeps its ID as a reserved variant.

Extend the existing AOF_BUILD_ORDER_V2 producer via bounded shared Statistics where necessary. Primary archetype remains one display label; source-qualified compatible candidates and ordered transitions may coexist; don't suppress Boom because Fast Castle is fast, or discard Fast Castle evidence merely because early Drush/Scout exists. Exact precedence calibration remains implementation preparation, not new overall mastery score. The eight principal labels remain stable; distinctions consume independent complete predicates, not chosen label or classifier score >75. No assumed completed units, deer, landing or fish kills from generic orders. Existing accepted classification and social source methods are retained until versioned implementation and acceptance. Reuse shared request/placement, age model, map presence, engagement and source admission; unresolved evidence Pending, not a lower-quality fallback. No new continuous simulation solely for a Distinction. See [preparation inputs](../preparation/02-opening-mastery.md) for exact evidence seams, worked cases and acceptance.

**How the gates are read (25 December 2026).**

- **Elite Water Opening:** its fighting counts on water maps too, for this rank only (owner, 25 December 2026; [02](02-events.md#supported-game-settings)). The rank stays Pending until a genuine recording confirms a landing.
- **Units** are those the player's buildings could have finished by the deadline, one after another. "After F" or "after C" means begun after that age.
- **Discipline** runs through F for Drush, the three rushes, Water Opening, Fish Boom and The Club, and through C for Fast Castle, Boom, The Sword and Bow and The Plough. A Villager that was due and is not proven counts as idle time ([14b §2](14b-attainment-requirements.md#2-distinction-families-38)).
- **Technologies** a civilization gets by itself count from its age. One it lacks leaves the route Pending.
- **Which soldiers fought** (The Club, The Sword and Bow): the orders do not name the units. A fight counts for a line when too few other soldiers had been made to be more than half of it, otherwise it is Pending.
- **Tower Rush:** a forward Tower stands in the measured base zone of an opponent, and all Towers of a rank stand against the same one.
- **Fast Castle, Monk–Siege, Elite:** one Monk technology by C+2:00, and Sanctity with Redemption or Fervor by C+5:00.
- **Drush with a Fast Castle, Elite:** the route itself is the Expert one of Fast Castle, with the first soldier by C+2:00 as the Drush table says.
- **Unique units, Expert and Elite:** the technology must improve that unit: infantry, cavalry or archers. For gunpowder units only armor counts. A unit whose line is not settled (such as Arambai, Ballista Elephant and the Organ Gun) leaves the route Pending.
- **Fastest Drush Flush** is the moment the last part of the route was shown: the soldiers or the fighting.

## 6. Calibration and acceptance gates

Initial candidates are intentionally concrete for owner/Organiser testing, not verified feasibility across all civs/maps or a promise of 1500-Elo attainability. Compare whole predicates against authentic positives and nearest negatives (including recreational specialists), not each cutoff in isolation. Record method version, representative opportunity, eligible cohorts, measured distributions and candidate sensitivity, especially Elite Boom workload and Castle military route feasibility. Preserve strategic defining gates (Pre-Mill continuation, deer, amphibious landing, multi-pond and forward Dock) unless owner changes policy; do not relax these to compensate for missing evidence. If source unavailable, withhold only affected route/rank; independently qualified lower ranks remain possible. Design acceptance does not imply technical, hosted or launch acceptance. No runtime grant without source qualification, separate Organiser assignment, independent review and authorization.
