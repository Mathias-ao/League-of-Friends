# 02 — Events & Event Journey

*Design Library · Edition 1.0 · Current edition, 19 December 2026*

## Purpose
Events are the central shared competitive experiences of Age of Friends. Each Event should feel like a distinct campaign with its own setting, purpose, rules and conclusion. Warmup ([03](03-warmup-round-table.md)) and the Main Event ([04](04-main-event-reckoning.md)) are its two competitions.

## Player journey
The Event is one stable window: a consistent responsive width and height across every tab, with the title, close control and primary tabs stationary and the content scrolling inside. Battles opened from the Event, Battle Statistics and nested correspondence keep the window in place. Phones use the full available height.

Primary tabs, in journey order:

| Tab | Purpose |
|---|---|
| **Call to Arms** | Briefing, registration and participating Retainers |
| **Warmup** | Round Table, correspondence and Signed Warmup Bouts (omitted when no Warmup is configured) |
| **Main Battle** | Main Event check-in, Battle formations and active Battles |
| **Command Post** | The Council for official Main Battle participants, above the Scouts’ Report: Battle overview, official results, recording status and Treasury Rewards |
| **Imperial Verdict** | Standings, commendations and recognition |

The Event opens on **Call to Arms**. Players raise a banner to register and use **Draw Steel** to confirm Main Event attendance. The button gives the opening time in advance. Withdrawal remains secondary. Show confirmed banners, the viewer’s readiness and checked-in players only within roster visibility. Below the banners and participation action, show essential announced game settings in compact Warmup and Main Event columns. Omit Warmup when disabled. Keep timing and formats in the header and avoid a settings dropdown.

**Natural participation.** Every tab offers the single next participation action where the player is, so no one returns to an earlier tab:

| Moment | Action |
|---|---|
| Registration | **Raise Banner** |
| Warmup | **Join the Round Table** |
| Main Event check-in | **Draw Steel** (directly within Warmup and Main Battle) |
| Main Event underway | **Enter the Field of Battle** (the viewer’s next Battle) |
| Event concluded | **Witness the Imperial Verdict** |

A tab that already presents the action does not repeat it. A successful Draw Steel leads to Main Battle; a late banner raised during the Warmup leads to the Round Table. Navigation otherwise stays manual: time passing or another player acting never switches tabs. Actions use the existing Event states, eligibility checks and participation calls.

**Living navigation.** A small restrained mark on each tab distinguishes upcoming, available, current-phase, completed and sealed sections; the underline marks only the selected tab. No progress bar or animation. The phase is a presentation of the announced schedule and published Battles, not separate state.

**Main Battle** highlights the viewer’s next applicable Battle with heraldry, sides, announced settings and Enter the Field of Battle. Return from the Field of Battle to the originating Event tab.

Before assignment, show empty opposing heraldic seats for 1v1 through 4v4. Free-for-all seats encircle the emblem individually. Show capacity only where known, never an inferred draw. Use crossed swords for standard play, a crown for Regicide and a monument on a hill for King of the Hill. Use announced rules only. Populate each published Battle independently, never from a proposed plan, roster order or private suggestion.

**Command Post** places the player Council above the unchanged Scouts’ Report. The Council is available to authorized official Main Battle participants once official Main results stand; its rules are in [15](15-council-chronicle-living-history-integration.md#5-council-interaction-permanence-and-public-proceedings). The Scouts’ Report covers both competitions, official outcomes, available processing status and the War Audit. The Emperor’s management crown stays separate and shows completion blockers from the existing checklist. The tab name is distinct from post-play FFA elimination testimony.

**Imperial Verdict** stays visible but sealed until the Event officially starts: a restrained imperial seal and “Glory is yet to be earned.”, with no empty standings, podium or unavailable-honours message. Once the Event starts it unlocks with provisional standings; at conclusion it presents the complete authorized ceremonial Verdict ([04](04-main-event-reckoning.md#the-imperial-verdict), [ceremonial identity](14-recognition-ceremonial-identity.md#imperial-verdict)).

Eligible FFA Warmup and Main Event Battles use sealed elimination testimony after play. Recording upload and sealed testimony may progress in parallel.

## Retainers within the Event
Wherever the Event names a Retainer (banners, Round Table shields, Battle seats, Council and Verdict), it may open that Retainer’s profile. Approved Personality and Reputation profile summaries are not veiled: every authenticated Retainer may see them, before and after the Grand Opening. Detailed evidence, private judgments and undiscovered requirements stay protected. Relationship and Chronicle information remains beneath the veil until its authorized revelation ([00](00-core-identity.md#the-veil)); the Event never implies it through colour, ordering, notices or connections.

## Player-driven drama
Players may play the roles they want through the Event’s own features. Within an Event these are:

- issuing, accepting or refusing a Warmup challenge ([03](03-warmup-round-table.md#challenges));
- offering or accepting Mercenary service ([03](03-warmup-round-table.md#competitive-incentives));
- eliminating a Retainer in FFA and the sealed elimination testimony that attributes it ([04](04-main-event-reckoning.md#ffa-elimination-testimony));
- Council honours and grievances ([15](15-council-chronicle-living-history-integration.md));
- answering Chronicle invitations ([11](11-chronicle.md)).

Each is a voluntary, attributed act by a named Retainer. Relationships, the Chronicle and Reputation may give these deliberate choices more weight than ordinary play, under their own rules and budgets ([10](10-relationships.md), [11](11-chronicle.md), [09](09-reputation.md)). This Event specification sets no weights; the owner-approved drama model is in [10 §9.4](10-relationships.md#94-player-driven-drama) and [09 §11.5](09-reputation.md#115-player-driven-drama).

The drama stays player-driven and genuine:
- The league never invents a conflict, alliance or role on a player’s behalf, and never presents a declaration as a recording fact.
- Declared intent, attributed testimony, inferred behaviour and official results remain distinguishable wherever they appear.
- Player-driven drama never changes official results, Season Points, Gold, Power Rating or Statistics.
- Repetition, collusion and farming do not multiply its effect.

## Event creation
The Emperor establishes title and briefing, Main Event date/time, format and victory condition, Warmup inclusion and type, and relevant drafting, roster and matchmaking rules. Desktop: parallel Main Event and Warmup sections; mobile: stack naturally. Both have independent optional game settings (map, resources, population, speed, reveal map, ages, treaty length where supported). Disabled Warmups create no irrelevant settings or obligations. Civilization drafting selects a compatible pool from the complete multiplayer-playable catalogue.

## Scheduling and flexibility
Main Event kickoff anchors automatic timing suggestions. Warmup and registration timing may be overridden independently. Automatic suggestions follow kickoff changes; explicit choices remain intact unless deliberately edited. Support short-notice Events and realistic availability. Safely adjust published details, future schedules and eligible game settings. Manage late arrivals and cancellations without unnecessarily disrupting pairings ([03](03-warmup-round-table.md#roster-flexibility)). Preserve played Battles, committed selections and historical results.

## Results and conclusion
Recording upload is the normal post-Game action. Statistics, official results and progression update as their evidence qualifies. The Imperial Verdict concludes automatically when the existing Event checks clear. Unresolved attribution, Statistics, Treasury items or testimony stay provisional independently, as Pending rather than zero.

## Boundaries
Events organize participation and competition; Gold, Power Rating, Statistics, Personality, Reputation, Relationships and the Chronicle own their progression rules. Special Warmups may require a separate journey ([03](03-warmup-round-table.md#matchmaking)).

An authoritative Battle belongs to one scoring Event or one standalone War Room challenge. The latter is equivalent only for historical allowance scope. Keep existing Event scoring, Gold settlement, Mercenary and Reckoning rules.

## Open owner decisions
- Whether Chronicle narration of completed challenges, Mercenary service and Reckoning eliminations ([#400](https://github.com/Mathias-ao/League-of-Friends/pull/400)) is part of V1.

## Sources
S02, S03, S04, S05 in [source index](../SOURCE-INDEX.md); the Command Post composition of #393 ([decision record](../../command-post.md)); owner vision update of 19 December 2026 (veil and player-driven drama) in [00](00-core-identity.md).
