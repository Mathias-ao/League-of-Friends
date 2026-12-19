# 13 — Shared UI/UX & Design Language

*Design Library · Edition 0.2 · Working draft*

## Purpose
A coherent functional medieval Empire rather than a modern tournament dashboard with decorative medieval imagery.

## Visual language
Restrained historical/martial presentation: heraldic shields and banners, Event-specific artwork, parchment and manuscript surfaces, Imperial plaques, ceremonial recognition, correspondence and sealed scrolls. Theme supports clarity. Retainer for thematic references; Player for neutral functional terminology.

## Interaction
Reuse artifact-style floating cards, scrolls and dialogues instead of permanent panels for every action. Clear acceptance/refusal/completion/pending/error feedback. Round Table is central to ordinary Warmup and FFA Reckoning; Special Warmups may need a different experience.

## Responsiveness
Use one compact Event title with Main Event time, format icons and a scroll for the Campaign Briefing. Only the Emperor sees the crown that opens the floating Council. Keep management and closure tools inside it. The primary tabs are Call to Arms, Warmup (when configured), Main Battle, Scouts’ Report and Imperial Verdict, in one stable window with stationary title, close control and tabs ([Event journey](02-events.md#player-journey)). Prioritise legible names, heraldry, points and a single contextual participation action on desktop and phone.

Open Event/Battle/Player immediately with available summary; progressively load secondary data. Do not block a view on one pending statistic or progression system. Return from Battle to originating Event context where practical.

## Administration
Coherent visuals with efficient setup and clear review. Visible defaults, relevant conditional controls, collapsible additional settings, explicit confirmation for consequential actions.

## Notifications
Reuse masthead dispatches and thematic correspondence for ordinary actions, rare Chronicle invitations and earned recognition; no competing generic notification centre.

## Ceremonies
Round Table: preliminary competition; FFA Reckoning: elimination testimony and official results; Imperial Verdict: standings, contextual rewards, campaign movement, Battle links, decorations and rare proclamations; War Room: authorized revelation and special opportunities; Chronicle: lasting historical memory. Avoid duplicating one feature's purpose in another.

## Accessibility and development
Desktop/mobile, readable contrast, touch and keyboard, focus and reduced motion. Do not rely solely on colour or animation. Reuse established components and patterns; no unnecessary global redesign.

Before the Grand Opening, the Players tab is the warm wood and aged-gold Retainer Gallery. After the authorized Grand Opening, it becomes the black-stone and imperial-red Living War Room: one continuous iconostasis-inspired composition, with the Emperor as the ceremonial centre, two portrait columns per wing, trophies and Deeds of Renown beneath the Emperor, Challenge Board on the left and Forged Relationships on the right. The iconostasis is the interface: portraits open complete floating profiles, seals open Relationship slides, separate Challenge buttons open Gold-aware challenge windows and individual invitation gauntlets appear on the black marble header. The optional authorized league-wide relationship network and relationship-coloured profile frames follow [War Room §15](12-war-room.md#15-war-room-visual-identity-and-complete-player-experience); retain the warm wood and gold personal profile interior and all existing disclosure restrictions. Follow the [Retainer Identity & Living War Room creative companion](12a-retainer-war-room-creative.md). Observe the [sole sealed Verdict announcement exception](12-war-room.md#32-access-and-veil). Use authorized server projections and prevent unrevealed data from leaking through caching, narrative, notifications or relationship connections. Follow the [visibility and hall specification](12-war-room.md).

## Sources
S00, S02, S03, S04, S15, S18 in [source index](../SOURCE-INDEX.md).

## Event Journey and Field of Battle

Call to Arms hangs one banner for each visible registration. The roll gives capacity and arrivals separately. The underline follows the reader. A filled diamond indicates readiness, an empty diamond indicates a viewable tab that is not ready, and a checkmark indicates completed actions. Warmup remains accessible alongside Main Battle. A line on the oak records an agreed Warmup and the wax seal records completion. Only a participant sees their correspondence.

Main Battle announces opponents and stakes. Compare two ranked players only within the same Season. Scouts’ Report groups unresolved encounters and dispatches, preserving access to historical or superseded Battles. A settled dispatch has one War Audit action. Scouts also holds the viewer’s Treasury Rewards and elimination evidence. The Season Campaign belongs in Imperial Verdict. Glory and Infamy precedes Battlefield Commendations when disclosure is authorized.

Field of Battle uses the selected Game’s saved lobby settings, participant shields and recording readings. Battle Orders are inline. Present important settings first and keep exact configured options available. Open War Audit requires a processed recording with measurements for the selected Game. Team victory laurels belong to the shared banner. Individual team shields break only for confirmed eliminations, independently of team rank. Official Game honours belong to that Game, while Season Points and the viewer’s settled Gold belong to the Battle. Disputes suppress disputed honours. Administrative recovery stays inside the Emperor’s crown. War Audit retains the existing analytical views and evidence controls.

The same silhouette identifies each Battlefield Commendation in all three destinations. One to four engraved marks and a written distinction accompany the artwork. The underlying criteria are unchanged.

Imperial Verdict can show a before and after comparison only with historical Season snapshots or an equivalent correction-aware projection. Current rank alone cannot determine either historical position. Glory and Infamy is reserved for authorized new Achievements, Awards and Distinctions. Significant Reputation proclamations and anonymous Tier III or higher directed Relationship teasers require an explicit audience and pre-Grand Opening decision. Until an authorized Event-scoped source exists, omit the gallery and all indirect indicators. Ordinary Relationship progress remains concealed. Personality and Reputation appear only as their profile summaries, never as Verdict progress. The Chronicle retains the personal history.

## V1 Artistic Polish

**19 December 2026 · Settled direction, implementation subject to independent specification review and owner authorization.** This section governs the final presentation pass. Earlier requirements above still apply. Read [00](00-core-identity.md), [07](07-statistics.md), [12 §3 and the Gallery transition](12-war-room.md) and [12a](12a-retainer-war-room-creative.md) for identity, evidence and revelation boundaries. Source baseline is main `b6cc7e43ac009687d2c8389c70c4427d40335393`. Check [Status](../../STATUS.md) for later changes and activation separately.

### Outcome and limits

Make the Empire feel built and inhabited. A reader should recognize the place, the people, the consequential fact and the available action in that order. Keep the existing journeys and responsive structure. Spend effort on separation, hierarchy and dense comparisons. No new mechanics, metrics, filters, commissions, design system, general CSS migration or library reconciliation. Every package below is required for V1 except items explicitly deferred. Passing surfaces need evidence only.

The 37 images in `AoF_screenshots_19dec.zip` were surveyed together at thumbnail scale. Use `tab_statistics_*` and `tab-statistics_economy` for the narrow hall and vacant record cells, `event_calltoarms` for the two-person roll, `tab_battles` for flat name strings, `frontpage_emperorprofilemenu` for competing gold actions and `tab_player_profile` for stacked compartments. Preserve the silhouette and hierarchy in `landing_goal`, `event_imperialverdict1/2`, `waraudit_landing`, `event_commandpost-council`, `tab_players` and `chronicle_myrecord`. The two War Room captures show the legacy experience. Neither proves the open composition. No dedicated Field of Battle capture or mobile verification was available. Reproduce in a browser before judging detail or contrast. Keep owner images out of git.

### Shared acceptance contract

Paths below are relative to `web/src/` unless qualified. Trace computed styles through `main.tsx`, `styles.css`, `stone-shell.css`, `stone-content.css` and the relevant feature imports. Change the winning rules and existing control classes at their narrowest shared scope. Check siblings and media queries before adding overrides.

- **Light and material.** Keep deep backgrounds. Lift the working plane with warm reflected light, clear edges and quiet grain. Darken busy artwork behind type locally. Sandstone marble carries Imperial architecture and ceremony, walnut carries personal and social spaces, parchment carries correspondence, historical writing and selected analysis. Keep the War Room black obsidian. No global brightness wash. In a grayscale capture, names, current selection and outcomes must survive without colour.
- **Composition.** Give each activity one continuous supporting surface. Remove a surrounding card or rule wherever removing it loses no grouping, scroll boundary or actionable affordance. Use alignment, spacing and occasional engraved dividers. Preserve the Season vista, architectural recesses and manuscript margins. Extend registers and comparisons into available desktop space while retaining comfortable prose measures.
- **Type and identity.** Keep Cinzel for short inscriptions and Inter for interface text and figures, retaining Chronicle typography. Lead with the name or outcome, then value and unit, then context and provenance. Align like units and decimals with tabular figures and consistent edges. Keep signs, precision, samples, qualifiers and ties. Pair existing shields, standards and colour with visible names and written states. Gold, silver and bronze denote real objects and distinctions. No invented rarity scales.
- **Controls.** At most one prominent gold primary action per decision group, and none when simply reading. Reserve other prominent gold for Imperial authority and earned recognition. Use quieter carved secondary actions, text links for movement and subordinate administrative controls within existing permission boundaries. Retain confirmations, cancellation, pending protection and destructive warnings. Navigation has a persistent selected mark distinct from hover, with correct current/selected semantics.
- **Interaction.** Hover changes contrast without moving content. Keyboard focus remains visible over every material and distinct from selection. Press gives immediate feedback. Disabled actions cannot fire and explain public prerequisites when safe. Do not hint at secret actions. Every hover disclosure has a focus and touch path. Retain dialog containment, dismissal, return focus and scroll position. Respect reduced motion. Meet WCAG AA contrast (4.5:1 normal text, 3:1 large text and essential control graphics), target sizing/spacing and keyboard requirements.
- **Asynchronous states.** Open the available shell and summary immediately. Reserve space locally with a matching seal, paper or stone and accessible status. Replace repeated loading copy with one announcement per operation. Distinguish no entries, filtered out, Pending, unavailable and failure. Offer local retry for recoverable errors. No false zeroes, premature victories, secret placeholders or full-page waits for a secondary read.

### Required work packages

| Order | Package | Impact | Effort | Risk and dependency |
|---|---|---|---|---|
| A | Shared shell, Season and controls | High | M | Ordinary. Capture references and state fixtures first |
| B | Single Gallery / War Room destination | Launch critical | M | Isolate from A's App edits. Treat revelation-sensitive integration as high-risk |
| C | Statistics and War Audit | Highest visual return | L | Ordinary within existing projections. Reuse A and Audit overview |
| D | Registers, Journey and Field | High | M | After A. Coordinate Audit entry and return with C |
| E | Personal spaces, Chronicle and login | Medium | S–M | After A. Verify both B states, independent of new disclosure work |

S is local styling, M spans components and state checks, L involves repeated cross-category and viewport comparison. B's review risk is independent of its code size. Use one coherent change per PR. Freeze the shared navigation seam before parallel page work.

#### A · The public face

In `ui/App.tsx` and `ui/Views.tsx` (`SeasonView`), preserve the cinematic hero, sandstone masthead, Throne and Player Ladder. Make inactive inscriptions legible against the brightest stone and mark the active section with more than tint. Group the existing upcoming Event title, time, status and contextual entry as the schedule's first read. Keep other dates on one aligned run, wrapping each date with its title on phones. Distinguish a schedule still being prepared from a scheduled Event. Keep standings legible without enclosing each rank again. In the identity menu, separate profile movement, Emperor administration and sign-out by purpose and weight. Verify regular and Emperor variants.

#### B · One destination through the Grand Reveal

Grand Reveal means the existing Grand Opening. [12](12-war-room.md) already requires this transition. No new unlock, stored preference or automatic Event threshold.

**Authority chain.** In `functions/src/`, `commands/admin/openWarRoom.ts` owns the authorized transition. `domain/grandOpening.ts` validates the shared `leagueState` document's `personalityRevelation` (expected version, AUTHORIZED_OPEN, positive revision, valid authorization reference and nonfuture valid timestamp). `queries/getLeagueBootstrap.ts` projects `revelation`. `data/FirebaseLeagueRepository.ts` merges that with the directory. The old Season room block stays sealed. Neither legacy rivalry scores, readiness, local ceremony history nor the passage of Event II grants access.

`domain/retainerStanding.ts` requires active membership, viewer, `snapshot.revelation.open === true`, `VITE_AOF_RETAINER_REVELATION=v1` and `isolatedStagingProject` (eligible EU build or isolated demo). `domain/warRoomPresentation.ts` additionally requires live repository, matching current and snapshot auth UID and league browsing for `mayReadImperialRoom`. Keep all checks, server query enforcement, independent duel and summary gates. A flag permits presentation only. Production eligibility and activation require separate owner authorization. Do not widen project checks.

**Gap and minimum delta.** App currently lists both IDs before opening, then hides Players and remaps it after opening. Its fallback mounts `WarRoomView` with `ImperialOpeningControls`. Simply deleting that route strands the Emperor. Use one derived destination in the same position for both navigation and content, retaining the two existing hash IDs as compatible inputs.

| Resolved access | Required result |
|---|---|
| Signed out, resolving, stale identity or cannot browse | Preserve entry gates and loading. Discard stale private content and late responses. No room reads or interactive bypass |
| Eligible browser, no authorized open presentation | Only Players in this slot. `PlayersView` opens warm `RetainerGallery`. No separate sealed tab, legacy challenges, Relationship teasers or prefetch. Keep `ImperialOpeningControls` reachable in the Gallery's administrative area with the existing `mayManageGrandOpening` and repository checks, including current ADMIN Emperor identity, rechecks and refresh callback |
| Authorized live browser with open presentation | Only War Room in this slot. Both inputs reach `ImperialWarRoom` and `WarRoomIconostasis`. Preserve the profile and match callbacks, private Chronicle paths, ceremony replay, register, pair list and separately gated correspondence and duels |

Resolve `#players` and `#war-room` consistently on first load, `pageFromHash`, section clicks, hash changes, back/forward and bootstrap refresh. A closed deep link lands on Players. An open Players bookmark lands in the room. Keep one current link when this section is active, no empty grid slot, duplicate history steps or forced navigation from another section. Re-evaluate on identity and snapshot changes including memoized content. After a successful opening use the existing refresh. Other devices converge on the next authorized bootstrap, including a clean sign-in and Season rollover. Never persist access locally. The seen marker can affect the introduction only. A sealed threshold is optional within the transition and must never block repeat entry.

Use the mounted iconostasis and `imperial-war-room.css`, not a second composition from `LivingWarRoom.tsx`. Preserve continuous hard-edged obsidian, central axis, portrait ranks, restrained ominous red lettering, gold only for earned recognition. Test sparse, odd and crowded rosters, no established ties, accessible list and authorized pair alternatives. Close one window back to its selection, focus and position. Profile interiors remain warm. Never expose incoming numerics, private third-party evidence, unearned secret stages or unauthorized Chronicle entries.

**Separate dependency.** The 19 December direction in 00 and 12 permits Personality and Reputation summaries from the start. Status records a separate high-risk change to lift their existing veil. Render only what current authorized readers supply. Do not implement that change here or make the room depend on it. Recheck both states when it lands. Keep Relationship and Chronicle gates intact.

#### C · Analytical surfaces

**War Audit.** Keep `ui/BattleStatistics.tsx`, the `BattleLedger` views and their parchment overview as the reference. Remove the black iron appearance from the `.battle-overlay.wide:has(.battle-ledger)` surround in `ui/BattleLedger.css` and check underlying `battle-details.css` layers. Use quiet dark stone. Preserve the overview's artwork, AoE2 icons, player order, timelines, comparative scales, legends, tooltips, Game scope and recording inspection. In secondary tables, replace broad crimson metric slabs with neutral readable ground and restrained crimson group marks. Put shield and name over each aligned value column, repeat orientation through long groups and keep the metric and unit associated during local scrolling. Preserve group order, partial rows and evidence notes. Verify overview and all available secondary tabs against the same selected Game.

**Statistics.** Work in `ui/SeasonStatisticsHallV2.tsx` (`SeasonStatisticsView`, `CuratedRecords`, `FragmentFamily`, `MethodEligibility`). Trace the shell and `.sx-archive-records` through `statistics-hall.css`, v2–v14, background reset and `statistics-runtime-fixes.ts`. Inspect computed constraints before editing. Avoid a further blanket override layer or changes to the engine.

1. On wide screens align the category rail, filters, records and comparison to the usable Season content edges. At the same desktop width the hall must visibly reclaim both wasted side bands. Use the extra room for readable columns and names. A small roster must not inflate into giant tiles.
2. Keep Opening, Economy, Military, Map Presence and Execution in the same order and shared structure. Make the current category unmistakable. Group existing scope, format, mode and other applicable controls beneath it with persistent labels. On phones wrap related controls together, keep the current category reachable and leave the first result easy to find.
3. Set one parchment record sheet into dark architecture. Lead each record with the measured figure and unit, then metric, holder, context and existing evidence link. Retain provisional wording, league versus format scope, ties and provenance. Let populated records flow without vacant framed cells. For no qualifying record give a compact labelled explanation in the same reading order. Never silently drop a metric or present an empty podium.
4. Keep comparisons dense on a continuous quiet surface. Use compact shield/name headers linked as today, a stable metric edge, aligned figures and subtle family divisions. Preserve sort/selection where present, method details, denominators, coverage and drill-through. Make overflow local with visible scroll affordance and retained header context. Never shrink an entire table to fit.
5. For each category compare identical inputs before and after, including all formats, one format, applicable modes, sparse and complete coverage. Values, eligibility, record holders, order, navigation targets and missing-value explanations must match. A real zero remains distinct from `EmptyValue` and Pending.

#### D · Campaign and Battle history

- **EventsView in Views.** Reuse `currentLeagueEvent` once. Give the current/upcoming entry the strongest title, date, status and entry action. Use authorized `artworkUrl` or the existing Lombardia-specific fallback from `EventDetails.tsx` only when applicable. Otherwise let the format sigil and title carry identity. Replace repeated generic flags and gold history buttons with compact aligned register rows, quiet open actions and legible format/status. Keep planned entries visibly planned and non-actionable. Retain Emperor campaign controls.
- **BattlesView in Views.** Replace the undifferentiated name string with facing shields and names for duels, grouped standards and subordinate names for known teams, and a compact neutral sequence for FFA or unknown sides. Handle AI and uneven sides faithfully. Use `functions/src/queries/getPlayerSiteDirectory.ts` fields already in the snapshot. Match visible Event titles by `eventId`, retain format, date, status and discoverable Battle ID. Mark only supplied completed `result.winningPlayerIds` with text and heraldry. Null, disputed, replaced or inconclusive evidence grants no inferred winner. Retain search, filters, sorting, empty variants and one keyboard-operable target per Battle. No per-row reads. Compare visible history count at the same viewport with typical names, preserving density. Allow long rosters to wrap.
- **EventDetails and EventJourney.css.** Keep one stable window, compact sandstone title, artwork, close control, tab order, readiness diamonds/checks and independent active underline. For Call to Arms center one or two banners as a group near the roll, with arrivals, capacity and applicable phase requirements aligned immediately below. Collapse unused tracks. Wrap larger groups naturally. Respect hidden rosters, waiting lists and zero arrivals. Preserve Warmup, oak Round Table, seals and private correspondence.
- **Main Battle.** In `ui/Procession.css` remove the black iron grain (`blackpaper-texture.jpg` on `.event-main-match`) under the opposing colour wash. Keep the blended centre, dominant team standards, smaller personal shields, stakes and existing contextual actions. Check corresponding layers without stripping unrelated banner textures. A confirmed eliminated winner has a broken personal shield beneath a victorious standard. An intact losing player stays intact. No inference from team rank.
- **Command Post and close.** In Scouts’ Report align dispatch, participants, result and a single eligible Audit entry. Preserve unresolved and superseded routes. Align Treasury total and component amounts once, retaining viewer scope and elimination evidence. Keep Council artwork, contextual targets and atmosphere. In `ui/CommandCouncil.css` give declaration text the character of correspondence on warm paper within the dark chamber, with legible ink, clear selection, confirmation and cancellation. Preserve confidentiality and disclosure timing. Leave Imperial Verdict's podium, campaign sequence and earned distinctions intact. Correct only verified spacing or legibility defects.
- **Field of Battle, separate source assessment.** `ui/BattleDetails.tsx` composes `BattleResultHeading`, a multi-Game picker, compact `MatchDialog`, conditional confirmations, Reckoning and accomplishments. This is a working surface with several conditional actions. Inspect it independently before restyling. Keep Battle outcome and selected Game distinct above the fold, group saved settings and inline orders together, subordinate evidence tools to the current legitimate action and retain recovery in the crown. Change only observed crowding, contrast or duplicate framing. Verify Game switching closes the previous Audit and changes readings, honours and eligible actions together. Test unprocessed, measured, disputed and completed cases, participant and authorized administrator. Keep recording, confirmation and return paths intact.

#### E · Retainers and the written record

Keep `ui/RetainerGallery.tsx`, portrait recesses, selection, warm architecture and initials fallback. In `ui/DetailDialog.tsx`, `Views.tsx` profile surfaces, `retainer.css` and `player-profile-refinement.css`, let the portrait, name and existing competitive line share a walnut heading. Place authorized Personality and Reputation alongside one another where they fit, flowing vertically on phones. Follow with worn distinctions and a quieter collection, preserving inspection, chronology and navigation. Remove redundant inner boxes and equal emphasis on locked items. No invented badges or reserved secret gaps. Compare self, another Retainer, sparse and decorated profiles from Gallery, room and Statistics.

Keep Chronicle parchment, bookmarks, decorative margins and narrative order (`relationship-chronicle.css`, `personal-leaf.css`). Maintain prose clear of folds and ornaments at zoom. Keep loading on the leaf with a readable status. No statistics strip. Preserve private access, attribution and existing links. Login retains sandstone, seal and typography. Only reconcile focus, contrast and loading rhythm if needed.

### Verification and release gates

- Capture matched before/after states at wide desktop, compact laptop, narrow phone portrait and landscape, plus either side of affected breakpoints. Test keyboard only, touch, reduced motion and 200% zoom. At 320 CSS pixels require no page-level horizontal overflow, overlapped names, inaccessible close control or clipped action. Check local tables separately. Record viewport, fixture, role and observed differences in the implementation PR.
- Exercise slow secondary reads, retry, no results, long names, full history, large values and missing assets. Check first useful paint is independent of secondary responses, no new per-row requests or repeated heavyweight artwork loads, no layout jump on selection and no loss of existing lazy loading or caching.
- Test B with synthetic snapshots and isolated `demo-*` emulators only. Cover absent, malformed, future and valid opening, flag off/on, wrong project, preview, signed out, blocked entry, ordinary member, non-Emperor admin, current Emperor, UID swap during reads and stale response. Assert one appropriate slot, correct hashes/current state and no unauthorized DOM, accessible names, network reads or writes. Verify authorized admin readiness and simulated opening refresh, then another clean client without local storage, relogin, rollover and replay. Never activate a hosted opening to test presentation.
- Extend affected `web/tests/` coverage including `imperial-war-room`, `retainer-gallery`, `retainer-summary`, `war-room`, `season-statistics-semantics` and `statistics-interactions`. Exercise actual App navigation as well as predicates. Reuse `functions/tests/` Grand Opening, command and safe-access checks for B. Run focused regressions and full suites for touched shared packages per [AGENTS](../../../AGENTS.md), including emulator rules suites for privacy changes. Preserve all triggered CI. Separate synthetic, emulator and hosted evidence.
- **Protected throughout.** Keep Game, Battle and Event distinct. Preserve progression, scoring, Gold, results, dispute handling, correction and withdrawal, deduplication, source qualification, original recordings, data contracts, permissions and server-only reads. Never manufacture evidence or hide valid partial measures. Preserve responsive behavior, accessibility, performance safeguards and all retained artistic references. Escalate any required policy, gameplay or architecture change before proceeding.
- **Deferred only.** Optional ceremonial threshold, fine ornament, extra material variation and minor cosmetic adjustments on already passing reference surfaces may wait. No deferral of the single destination, either texture removal, Statistics, disclosure protections or accessibility fixes.

### Owner staging acceptance

After separate release authorization, use the authorized build and record pass, failure or blocked per line. A closed hosted room cannot certify the open journey. Keep it pending until separately authorized. Only the owner's hosted journey counts as E2E acceptance.

- [ ] Desktop and phone retain the Season vista, legible navigation, obvious next Event and compact history.
- [ ] Small and full rolls, Warmup, Main Battle, Scouts, Treasury, Council and Verdict remain usable without losing Event context.
- [ ] Open a real Battle from history, change Game where available, inspect Audit and return. Confirm evidence, results and independent shield states.
- [ ] Compare all five Statistics categories, populated and empty records, scope changes, long tables and source links with known values.
- [ ] Before opening see Players alone, warm Gallery, permitted profiles and no concealed progression. Verify Emperor access without activating.
- [ ] After authorized opening see War Room alone on a second device, inspect the iconostasis, open a warm profile and permitted Chronicle, then return to the same selection.
- [ ] Confirm login, loading, retry, touch, keyboard focus, readable manuscript and no unauthorized disclosures.

### Prompt for a fresh implementation session

> Proceed only after independent specification review and explicit implementation authorization. Start on current main in Mathias-ao/League-of-Friends. Read AGENTS.md, docs/STATUS.md, docs/product/README.md, the affected System Map rows and docs/product/design/13-ui-ux.md § V1 Artistic Polish. Compare current source to the cited baseline and skip already satisfied changes with evidence. Capture the reference states locally. Deliver A–E in dependency order with one coherent PR per change. Isolate B, retain the guarded Emperor controls and use only authoritative bootstrap state with existing gates. No activation or new disclosure. Apply the visual and regression checks above. Record exact head, risk, comparisons, tests, limitations and owner checklist status in each PR. Obtain independent exact-head review for high-risk changes under AGENTS.md. Stop for owner policy or material scope decisions. No merge, deployment, staging changes, approval records or live Grand Opening under this prompt.
