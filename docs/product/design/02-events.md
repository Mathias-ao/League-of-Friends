# 02 — Events & Event Journey

*Design Library · Edition 0.1 · Working draft*

## Purpose
Events are the central shared competitive experiences of Age of Friends. Each Event should feel like a distinct campaign with its own setting, purpose, rules and conclusion.

## Player journey
The Event is one stable window: a consistent responsive width and height across every tab, with the title, close control and primary tabs stationary and the content scrolling inside. Battles opened from the Event, Battle Statistics and nested correspondence keep the window in place. Phones use the full available height.

Primary tabs, in journey order:

| Tab | Purpose |
|---|---|
| **Call to Arms** | Briefing, registration and participating Retainers |
| **Warmup** | Round Table, correspondence and Signed Warmup Bouts (omitted when no Warmup is configured) |
| **The Reckoning** | Main Event check-in, Battle formations and active Battles |
| **Scouts’ Report** | Battle overview, official results and recording status |
| **Imperial Verdict** | Standings, commendations and recognition |

The Event opens on **Call to Arms**. Players raise a banner to register and use **Draw Steel** to confirm Main Event attendance. The button gives the opening time in advance. Withdrawal remains secondary. Show confirmed banners, the viewer’s readiness and checked-in players only within roster visibility. Below the banners and participation action, show essential announced game settings in compact Warmup and Main Event columns. Omit Warmup when disabled. Keep timing and formats in the header and avoid a settings dropdown.

**Natural participation.** Every tab offers the single next participation action where the player is, so no one returns to an earlier tab: Registration — **Raise Banner**; Warmup — **Join the Round Table**; Main Event check-in — **Draw Steel** (directly within Warmup and The Reckoning); Main Event underway — **Enter the Field of Battle** (the viewer’s next Battle); Event concluded — **Witness the Imperial Verdict**. A tab that already presents the action does not repeat it. A successful Draw Steel leads to The Reckoning; a late banner raised during the Warmup leads to the Round Table. Navigation otherwise stays manual: time passing or another player acting never switches tabs. Actions use the existing Event states, eligibility checks and participation calls.

**Living navigation.** A small restrained mark on each tab distinguishes upcoming, available, current-phase, completed and sealed sections; the underline marks only the selected tab. No progress bar or animation. The phase is a presentation of the announced schedule and published Battles, not separate state.

**The Reckoning** highlights the viewer’s next applicable Battle with heraldry, sides, announced settings and Enter Field of Battle. **Scouts’ Report** covers both competitions, official outcomes and available processing status. Show completion blockers to the Emperor from the existing checklist. Return from the Field of Battle to the originating Event tab. The tab name is distinct from the FFA Reckoning (elimination testimony) below.

Before assignment, show empty opposing heraldic seats for 1v1 through 4v4. Free-for-all seats encircle the emblem individually. Show capacity only where known, never an inferred draw. Use crossed swords for standard play, a crown for Regicide and a monument on a hill for King of the Hill. Use announced rules only. Populate each published Battle independently, never from a proposed plan, roster order or private suggestion.

**Imperial Verdict** stays visible but sealed until the Event officially starts: a restrained imperial seal and “Glory is yet to be earned.”, with no empty standings, podium or unavailable-honours message. Once the Event starts it unlocks with provisional standings; at conclusion it presents the complete authorized ceremonial Verdict. It presents Event standings with contextual Gold, the viewer’s Season Campaign, Battles of the Evening, Battlefield Commendations and qualifying Glory and Infamy. Preserve provisional states, shared places and corrected results. See [ceremonial identity](14-recognition-ceremonial-identity.md#imperial-verdict).

Eligible FFA Warmup and Main Event Battles introduce The Reckoning after play. Recording upload and sealed testimony may progress in parallel.

## Event creation
The Emperor establishes title and briefing, Main Event date/time, format and victory condition, Warmup inclusion, and relevant drafting, roster and matchmaking rules. Desktop: parallel Main Event and Warmup sections; mobile: stack naturally. Both have independent optional game settings (map, resources, population, speed, reveal map, ages, treaty length where supported). Disabled Warmups create no irrelevant settings or obligations. Civilization drafting selects a compatible pool from the complete multiplayer-playable catalogue.

## Scheduling and flexibility
Main Event kickoff anchors automatic timing suggestions. Warmup and registration timing may be overridden independently. Automatic suggestions follow kickoff changes; explicit choices remain intact unless deliberately edited. Support short-notice Events and realistic availability. Safely adjust published details, future schedules and eligible game settings. Manage late arrivals and cancellations without unnecessarily disrupting pairings. Preserve played Battles, committed selections and historical results.

## Results and conclusion
Recording upload is the normal post-Game action. Statistics, official results and progression update as their evidence qualifies. The Imperial Verdict concludes automatically when the existing Event checks clear. Unresolved attribution, Statistics or Treasury items stay provisional independently.

## Boundaries
Events organize participation and competition; Gold, Personality, Reputation and Relationships own their progression rules. Special Warmups may require a separate journey (see 03).

An authoritative Battle belongs to one scoring Event or one standalone War Room challenge. The latter is equivalent only for historical allowance scope. Keep existing Event scoring, Gold settlement, Mercenary and Reckoning rules.

## Sources
S02, S03, S04, S05 in [source index](../SOURCE-INDEX.md).
