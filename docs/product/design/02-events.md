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
| **Command Post** | The Council for official Main Battle participants, above the Scouts’ Report: Battle overview, official results and recording status |
| **Imperial Verdict** | Event standings, Your Campaign, Honours and Battlefield Commendations |

An ordinary visit opens on **Call to Arms** until completion. A completed Event opens on **Imperial Verdict**. Honour explicit destinations and restore the originating tab when returning from a Battle. A background refresh never changes the chosen tab. Players raise a banner to register and use **Draw Steel** to confirm Main Event attendance. The button gives the opening time in advance. Withdrawal remains secondary. Show confirmed banners, the viewer’s readiness and checked-in players only within roster visibility. Below the banners and participation action, show essential announced game settings in compact Warmup and Main Event columns. Align equivalent settings under their respective Battles, repeat shared values and emphasise differences. Omit Warmup when disabled. Keep timing and formats in the header and avoid a settings dropdown.

**Natural participation.** Every tab offers the single next participation action where the player is, so no one returns to an earlier tab:

| Moment | Action |
|---|---|
| Registration | **Raise Banner · Register** |
| Warmup | **Join the Round Table** |
| Main Event check-in | **Draw Steel · Check in** (directly within Warmup and Main Battle) |
| Main Event underway | **Enter the Field of Battle** (the viewer’s next Battle) |
| Event concluded | No next-action strip, winner line or duplicate Verdict link inside the journey |

One decision says where the Retainer stands and what they may do, for Season, Events and the Call to Arms alike, and every Event card shows it. **Decline** answers a call not yet answered; afterwards it is **Withdraw**, which asks once and names the Event and what follows. A tab that already presents the action does not repeat it. A successful Draw Steel stays on the current tab and updates readiness. A raised banner stays on the Call to Arms, which then shows the proof: registered, the Main Battle and its time, when Draw Steel opens and closes, and a way to the Warmups. Navigation otherwise stays manual: time passing or another player acting never switches tabs. Actions use the existing Event states, eligibility checks and participation calls.

**Living navigation.** A small restrained mark on each tab distinguishes upcoming, available, current-phase, completed and sealed sections; the underline marks only the selected tab. No progress bar or animation. The phase is a presentation of the announced schedule and published Battles, not separate state.

**Main Battle** highlights the viewer’s next applicable Battle with heraldry, sides, announced settings and Enter the Field of Battle. Return from the Field of Battle to the originating Event tab.

Before assignment, show empty opposing heraldic seats for 1v1 through 4v4. Free-for-all seats encircle the emblem individually. Show capacity only where known, never an inferred draw. Use crossed swords for standard play, a crown for Regicide and a monument on a hill for King of the Hill. Use announced rules only. Populate each published Battle independently, never from a proposed plan, roster order or private suggestion.

**Command Post** places the player Council above the unchanged Scouts’ Report. The Council is available to authorized official Main Battle participants once official Main results stand; its rules are in [15](15-council-chronicle-living-history-integration.md#5-council-interaction-permanence-and-public-proceedings). The Scouts’ Report covers both competitions, official outcomes, available processing status and the War Audit. The Emperor’s management crown stays separate and shows completion blockers from the existing checklist. The tab name is distinct from post-play FFA elimination testimony.

**Imperial Verdict** stays visible but sealed until the Event officially starts: a restrained imperial seal and “Glory is yet to be earned.”, with no empty standings, podium or unavailable-honours message. Once the Event starts, highlight the unlocked trophy and tab label in gold with provisional standings available. At conclusion it presents the complete authorized ceremonial Verdict ([04](04-main-event-reckoning.md#the-imperial-verdict), [ceremonial identity](14-recognition-ceremonial-identity.md#imperial-verdict)).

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

**Motto (owner, 27 December 2026).** An Event may have a motto: “a single sentence that can put atmosphear and embue the event thematically”, shown below its title. It is optional, one line of at most 120 characters, and stays with the Emperor while the Event is a draft, whatever the draft is allowed to hint. A draft that is cancelled without being announced stays hidden from the players altogether. Like the pictures, it can change later without notice to the players. It is stored as `motto`.

<a id="supported-game-settings"></a>

## Supported game settings
Owner decision, 23 December 2026. This is the single home of which settings AoF supports and what each one changes.

**One rule for everything (owner, 23 December 2026):** every official map counts, and an honour is left out only when the map or start makes it unfair or impossible to measure. This covers honours, records, Personality, Reputation and Relationships. Impossible to measure always means left out or Pending, with its reason, and never zero.

**A supported Game always counts** for its result, Season Points, Gold, Power Rating and Relationships under their own rules. A setting only switches off the honours it would make unfair.

| Setting in the played Game | What it switches off |
| --- | --- |
| Starting age later than Dark Age, resources above Standard, or a start with extra Town Centers or Villagers | Openings, age-up times and early-economy and early-army honours (anything judged at 20:00 or earlier on economy or army spending), the Distinctions Research Spies and Forward Castle, The Seal of Prosperity, The Gilded Dominion, and the records Fastest Official Win and Most Unique Wall Tile Orders at 20. Extra Town Centers also switch off forward placements and expansion zones, which are measured from one starting Town Center |
| An official map that starts without a Town Center (such as Nomad) | The same honours as the first row, and those measured from the starting Town Center: forward placements and expansion zones |
| An official map that starts with military buildings or towers (as Fortress can) | The same honours as the first row. Starting walls and gates alone (Arena, Hideout) are a normal start |
| A water map: the players start on different landmasses, or more than half of the map is water | Raid and fight honours, because raids and fights at sea are not measured reliably. Owner decision, 23 December 2026. One exception: fighting counts for the Elite rank of Water Opening (owner, 25 December 2026) |
| Population limit | Up to 200: nothing. Above 200: honours for whole-Game totals and rates |
| Fast speed | Nothing; it is only harder |
| Slow or Casual speed | Honours for speed of play: actions per minute, raid response, Town Center idle time |
| Revealed or explored map | Scouting honours |
| Treaty | Rushes, early raids and early-military honours. Boom and Fast Castle ranks still count (owner, 24 December 2026) |
| A handicap above 100% for one player | Every record and featured reading of that player in this Game, except the win streak. The other players' records count as usual. Fastest Official Win is also left out when anyone on the winning side has a boost. Records only |
| Custom scenario, downloaded or modded map, data mod or cheats | **Not supported.** The recording is kept, nothing is measured from it, and the Emperor can still confirm the result |

- **Effects add up.** A Game with a Feudal start and a treaty loses both groups, and keeps the rest.
- **The recording decides, not the plan.** Each condition is read from the played recording. A custom scenario still reports a standard start, so it is checked separately. Extra Town Centers and Villagers are counted from the starting objects, allowing for civilization bonuses.
- **Openings** include the opening's name and its execution score: when switched off, neither is shown nor enters Season averages, leaders or records.
- **Every official map is supported,** whichever map is announced. The result verifies automatically only when the played map is the announced one. The [map list](../../../functions/src/domain/officialMaps.ts) is data, so a new map is one new row. A map it does not know stays Pending.
- **Unusual starts are read from the starting objects, never from the map name.** An incomplete list of starting objects is Pending, not a start without a Town Center. Resources, houses, docks or Outposts that a map script gives at the start are not checked.
- **Water is read from the recording’s terrain, never from the map name.** Only terrain that land units cannot cross counts as water: shallows, beaches, bridges and ice connect land, and forest, cliffs and walls never separate players. Without Town Centers the starting Villagers show where players begin. Unknown terrain is Pending only when it could change the answer. Mixed maps such as Four Lakes keep every honour.
- **A detected landing or fight on a water map stays a recorded deed** for Reputation and Relationships. Only its honours, totals and comparisons are left out, and an undetected one is never read as absent.
- **Low starting resources count as an ordinary start.** They are only harder.
- **Switched off is not Pending, and never zero.** The player sees which setting made the honour unavailable in that Game. Only a setting that cannot be read leaves the honours that depend on it Pending.
- **No spill-over.** A switched-off Game does not lower an average, break a record comparison or block another Game from qualifying.
- **Ranked or unranked never matters.** League Games are played in private lobbies.
- **Personality** has its own table of what each setting leaves out ([08](08-personality.md#settings)).
- **Settings not listed here** (such as Empire Wars, Turbo, Sudden Death, all technologies or an Ending Age below Imperial) keep their honours Pending until a row is added. Regicide, diplomacy and handicaps outside records have their own rules ([14b](14b-attainment-requirements.md), [03](03-warmup-round-table.md#handicap-vision)).

## Scheduling and flexibility
The suggested times are in [event-timing.json](../../../functions/config/event-timing.json) ([guide](../../design/event-timing.md)). They already existed in the code and were not stated here before.

Main Event kickoff anchors automatic timing suggestions. Warmup and registration timing may be overridden independently. Automatic suggestions follow kickoff changes; explicit choices remain intact unless deliberately edited. Support short-notice Events and realistic availability. Safely adjust published details, future schedules and eligible game settings. Manage late arrivals and cancellations without unnecessarily disrupting pairings ([03](03-warmup-round-table.md#roster-flexibility)). Preserve played Battles, committed selections and historical results.

**Event administration (desktop retest, 30 December 2026).** Before confirmation compare the effective timetable, including automatic signup, check-in, Warmup and guest deadlines. Show dates in Event time, identify manual choices and call out windows that open immediately. Keep affected and protected Battle orders visible. Each reason and confirmation belongs to its operation and target. Clear it on success or a target change. Retain the draft on failure and show saving and confirmation feedback.

Only the designated Emperor privately reviews a proposed Main Battle draw, including after a refresh, and can approve or draw again without administrative permission. An administrator may force a draw or replacement with a recorded reason before approval. That recovery returns a receipt without sides. A change to the roster, account, designation or proposal invalidates an old review. The player Council still requires official participation.

After drawing, the Emperor reviews the proposed sides and anyone sitting out in the private draw dialog. *Review draw* returns directly to a pending proposal after reopening. Approve only the displayed plan once. Keep the chosen tab. Checked-in players wait for draw approval without seeing proposed sides. Once published, *Enter Field of Battle* opens their assigned Battle.

## Another map than announced
Owner decision, 28 December 2026. When the recording proves another map than announced, nobody can accept the result in the ordinary way: not the Emperor, and not the players by confirming a report.

- **Exception.** The Emperor may let the Battle count all the same. The exception names the announced and the recorded map, gives a reason and holds for that exact recording. If the recording changed since the review, it is refused.
- **Only the map is waived.** The Emperor sees every other known reason beside it and confirms them with the exception. Names, sides, winner and time are verified as in every review, and where the recording proves the winner, no other side can be named.
- **What counts.** The result counts like every official result. In Statistics the Game stays under the map it was played on ([07](07-statistics.md)). The Battle says in one line that it was accepted on another map, with both names.
- **Disputes and rebuilds** keep the exception. A replacement recording is judged anew.
- An unknown, modded or contradicting map proves no other map and stays an ordinary review.

## Results and conclusion
Recording upload is the normal post-Game action. Statistics, official results and progression update as their evidence qualifies. The Imperial Verdict concludes automatically when the existing Event checks clear. Unresolved attribution, Statistics, Treasury items or testimony stay provisional independently, as Pending rather than zero.

<a id="without-main-battle"></a>

### An Event without a main Battle
Owner decision, 29 December 2026: when nobody shows up, the Emperor may close the Event without a main Battle. This is a separate, explicit way with a written reason, never automatic. It is possible once check-in has closed and kickoff has passed, while fewer than two players are present (checked in or added late) and no main Battle is open or played. Everything else that holds up a closing still does. Until then the kickoff can be moved and players can be added late. The Warmup results, their points, Gold and history stay. There is no main winner, also not when exactly one player came, and nothing that depends on a main Battle: no points, Gold, honours or Council. The Event does not count as one of the main Events of its Season, nor towards the Grand Opening. The Imperial Verdict says plainly that the main Battle did not take place and shows the Warmups; the league gets no announcement. The reason stays with the Emperor. An Event whose planned main Battles were all set aside unplayed reads the same. A main Battle whose recording was rejected was played: it neither allows this way nor reads as not having taken place.

## Boundaries
Events organize participation and competition; Gold, Power Rating, Statistics, Personality, Reputation, Relationships and the Chronicle own their progression rules. Special Warmups may require a separate journey ([03](03-warmup-round-table.md#matchmaking)).

An authoritative Battle belongs to one scoring Event or one standalone War Room challenge. The latter is equivalent only for historical allowance scope. Keep existing Event scoring, Gold settlement, Mercenary and Reckoning rules.

## Sources
S02, S03, S04, S05 in [source index](../SOURCE-INDEX.md); the Command Post composition of #393 ([decision record](../../command-post.md)); owner vision update of 19 December 2026 (veil and player-driven drama) in [00](00-core-identity.md).
