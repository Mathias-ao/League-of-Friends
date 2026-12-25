# Editing recognition numbers

[recognition.json](../../functions/config/recognition.json) is the only home of the numbers behind Distinctions, Schools, records, Commendations, High Distinctions, Trophies and The Unbroken. [14a](../product/design/14a-opening-mastery.md) and [14b](../product/design/14b-attainment-requirements.md) hold their meaning, the proof each one needs and its nearest miss.

**Written down is not yet in use.** Today the records, the Commendations, the Distinctions, the Schools, the grades of The Last Standard and the victories of The Unbroken are read from the file. F6 and F7 in the [System Map](../product/SYSTEM-MAP.md#feature-work-after-step-5-20-december-2026) bring in the rest.

The tests change every number of the Distinctions, Schools and records and expect another result. The few that wait for evidence are listed in `functions/tests/openings.test.mjs`.

| Part | What it holds |
| --- | --- |
| `choices` | Open owner decisions. `null` is undecided, and whatever depends on it stays Pending. The same holds for `shared.provenVillagerShare` and `records.fishBoomFishingShips`, which no specification sets yet. `ageComparison` is `NORMAL_RESEARCH_TIME` or `OWN_RESEARCH_TIME`; `navalRushFightsCountOnWater` is `true` or `false`; `concludedEventCards` is `KEEP` or `JUDGE_AGAIN`. |
| `shared` | Town Center discipline levels, military activity, economic technology deadlines, effective alliance, significant assist, and the share of an estimated Villager bar the recording must prove |
| `distinctions` | Every family but House an Allied King, which asks for no number |
| `schools` | The hidden Schools |
| `records`, `commendations`, `highDistinctions`, `trophies`, `epithets` | Their bars |

- **Four values** run from Initiate to Elite, **three** from Notable to Extraordinary. A higher rank is never easier. `null` means that the rank does not ask for it.
- **Times** are in-game `"minutes:seconds"`. A name ending in `ByAfterFeudal` or `ByAfterCastle` counts from that age, any other from the start of the Game.
- **Shares** run from 0 to 1. The Wonder Trophy counts in half points.

**A new version.** Never change or remove a version that a release has carried. Add one with the date it starts in `from`, never during an Event, and add its fingerprint to the approved list in [recognitionBalance.ts](../../functions/src/engines/recognitionBalance.ts) with the owner's decision. A Game is judged by the version in force when it was played and by every later one, and the first that grants a rank is recorded. So a lower bar reaches back, and a higher one takes nothing away ([14b §1](../product/design/14b-attainment-requirements.md#1-rules-for-every-honour)). Commendations are read with the newest version only. That makes no difference while there is one; before a second one is added, `concludedEventCards` must be decided and built.

Run `npm run build --prefix functions`. It validates the file and prints each version with its fingerprint. A missing field, an impossible value or a changed number stops the build, and stops the Functions from loading.

**Identities** are in [recognitionCatalogue.ts](../../functions/src/engines/recognitionCatalogue.ts): names, stable IDs, reserved variants and retired IDs. An ID is never changed, reused or removed. It replaces the design-era awards and records registry, which git history keeps.

**The Schools are hidden.** The website must never import either file, and no answer to a player may name an unearned School. Tests check the server files, the website and its finished bundle.
