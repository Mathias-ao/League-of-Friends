# 01 — Season & Leaderboard

*Design Library · Edition 0.2 · Working draft*

## Purpose
A Season is a sustained campaign in which Retainers compete for glory, earn Distinctions and establish their place in the Empire's history. Individual Events should feel distinct while contributing to a coherent seasonal experience.

## Season progression
Players join the league, enter a Season and register for individual Events separately. The Season leaderboard represents competitive achievement through Season Points, not estimated skill, accumulated wealth or social progression. The landing page communicates the current campaign, standings, upcoming Events and significant developments.

## Competitive scoring
Warmup and Main Event Battles each pay points for participation and more for victory, and an eligible Main Event victory against the Emperor adds a bonus. A Main Event FFA victory pays more than a 1v1 or team victory; the winners of a diplomatic FFA share that larger amount equally. Nondiplomatic FFA supports separately qualified placement rewards for second and third place, each from a minimum number of starters (owner-confirmed, 23 December 2026). Each place counts as soon as the recording proves it, whatever is doubtful about the others. An FFA won by Wonder, relics or King of the Hill has no places ([05](05-gold-economy.md)). The amounts are in [season-points.json](../../../functions/config/season-points.json) ([guide](../../design/season-points.md)).

**The larger FFA victory applies to future Events only (owner, 23 December 2026).** An Event keeps the scoring version stored when it was created, for its Main Battles, its Warmups and any Battle added later, and through approval, corrections, withdrawals and rebuilds. Points already awarded do not change, and one Season can contain Events of both versions.

Each player has one designated Main Event scoring opportunity and one best eligible Warmup result per Event under the applicable policy. Additional Games and helper Battles do not create unlimited scoring opportunities. The existing versioned contract governs eligibility, placements, ties and corrections.

Rank by Season Points, Main Event wins, Warmup wins, then shared rank. Power Rating is not a tiebreaker. Late entrants earn ordinary points, not catch-up awards.

For a settled Imperial Verdict, compare the viewer’s place immediately before and after that Event. Use the same Season order (start time, then Event ID), ledger adjustments, shared ranks and current Emperor exclusion as the ladder. Later Events and ongoing Battles cannot change this comparison. Rebuild following a correction. Withhold an unreliable comparison and offer retry while preserving earned amounts. A first appearance has no earlier place. The Emperor has no ladder position.

<a id="honours-and-achievements"></a>

## Honours and Distinctions
Records and personal bests are independent of Commendations, Distinctions, High Distinctions, epithets and trophies. A record is not automatically a Distinction or trophy. Transferable competitive trophies can change possession during the Season; previous legitimate holders retain historical recognition. Preserve the selected V1 catalogue and consult the authoritative award registry for qualification, not a new generic prestige system.

## Season identity
Season I: The Fiefdom of Bad Neighbors. “Good fences make good neighbors. Castles make better ones.” Future campaigns can have different historical themes and artwork.

## Season continuity
Gold, Power Rating, official winning streaks, career recognition and authorized revelation persist across official Seasons. Season Points and Season recognition keep their own scopes. Development and staging history is excluded from official career progression. **A Season is 9 official Main Events (owner, 22 December 2026; preliminary).** The number is a setting, announced when the Season starts. It is a plan, and so is the end date: only the reigning Emperor closes and reopens a Season, earlier or later. Every “per Season” limit in this library resets when the next Season begins. The owner closes the Season; nothing closes it automatically. **A closed Season is locked (owner, 24 December 2026):** nobody can dispute or correct a result in it until the owner reopens it, and results already settled stay as they are. A Season cannot be closed while one of its Battles is disputed or has an unfinished result job; the owner sees a list of those Battles. If one is still open anyway, it waits until the Season is reopened. **Between two Seasons (owner, 22 December 2026):** closing a Season saves its final standings, and Season Points start again at zero. A break follows with no official Games, Warmups included, until the owner opens the next Season. Everything named above as persisting carries over, and so do Relationships and earned honours.

**Closing, Champion and reopening (owner, 24 December 2026):**
- **Champion.** First place on the player ladder of the final standings is “Champion of [Season name]”, shared on a full tie. The title pays no Gold and no points. The Emperor stands outside the ladder and cannot be Champion.
- **Before closing,** every Event must be concluded or cancelled and every arranged Duel played or cancelled. They are listed with the disputed and unfinished Battles, recordings still being read, and any FFA Reckoning that still collects testimony or has a claim awaiting review, with the time it ends. An Event that has paid Gold or points, or has a confirmed Bye, cannot be cancelled.
- **Reopening.** During the break, the last Season simply continues. Once the next Season has opened, an older one can be reopened for corrections only: no new Events, entries or play. It never disturbs the open Season.
- **Corrected standings.** The announced standings stay until the Season is closed again. If the Champion or the standings then differ from those first announced, a visible note says so. Earlier versions stay in the audit.
- **Gold.** Opening a Season also approves Event Gold for it ([05](05-gold-economy.md)).

## Sources
See [source index](../SOURCE-INDEX.md): S01, S00, S08, S09.
