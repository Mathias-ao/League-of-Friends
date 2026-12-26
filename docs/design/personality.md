# Editing Personality

[personality.json](../../functions/config/personality.json) holds the Personality and earned identity numbers in use today. [08](../product/design/08-personality.md) holds the approved design and explains each formula.

| Field | What it controls | Takes effect |
| --- | --- | --- |
| `configuration` | Weights, score bounds, evidence minimums, identity marks and tiers, recent windows ([08 §§5–8, 10–16](../product/design/08-personality.md)). | Only through the owner's approval record |
| `configuration.forwardShareMultiplier` | Cautious–Daring is the forward share of the strategic buildings times this, up to 100. With 4, a quarter forward is fully Daring ([08 §6.2](../product/design/08-personality.md#62-formula)). | Only through the owner's approval record |
| `configuration.military` | Per tradition: meaningful quantity, substantial quantity, minimum share, strong-focus share. | Only through the owner's approval record |
| `presentation.minimumComparableBattles` | Comparable Battles an axis needs before anyone, its owner included, sees a value or a direction ([08 §10.3](../product/design/08-personality.md#103-evidence-maturity)). The record's own `minimumComparableBattles` stays 2 and is no longer the limit for showing. | With a release |
| `presentation.declaredPrior` | What a sealed First Inscription V3 adds to a published value: the place of answers A to D, the two questions of each axis, which question is reversed, the largest weight, and the number of Battles at which it is gone ([08 §10.5](../product/design/08-personality.md#105-first-inscription-v3-small-declared-prior-and-later-comparison)). | With a release |
| `presentation.laterPlay` | The owner's private comparison of the sealed words with later play: the comparable Battles it needs, and how clearly both must lean ([08 §10.5](../product/design/08-personality.md#105-first-inscription-v3-small-declared-prior-and-later-comparison)). | With a release |
| `bands.maturity`, `bands.variableFromBattles` | Comparable Battles for each evidence label and for Variable. | With a release |
| `bands.tendency` | Scores that separate the five tendencies. 60 and 80 belong to the lower band. The website repeats 40 and 60 in `RevealedRetainer.tsx`, which must change with it. | With a release |
| `bands.affinity` | Recent affinity that separates Dormant, Occasional, Practised and Favoured. | With a release |
| `minimumObservedMinutes` | Shortest Game for the Prosperous–Militarist scale and the Economy identity. | With a release |

The recording worker always measures the first 20 and 30 minutes and ten-minute intervals. `minimumObservedMinutes` can require longer Games but cannot move those windows, so lower values are refused.

Run `npm run build --prefix functions`. It validates the file and prints its version, its SHA-256 fingerprint and the digest of `configuration`. A missing field, an invalid number, an unapproved version or any changed number stops the build, and stops the Functions from loading. Explanatory text belongs in `$comment`.

**Three checks, one approval.**
- **The approval record** `privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1` is the owner's approval. It holds its own copy of `configuration` and that copy's digest. Players' results use the record, never the file. Without a valid record there is no Personality.
- **The file** holds the copy from which a record is made. Changing `configuration` here changes no player's result until the owner approves a new record. The Retainer disclosure record names the same digest, so it must follow too.
- **The fingerprint** in [livingHistoryConfig.ts](../../functions/src/engines/personalityV1/livingHistoryConfig.ts) covers the whole file. It adds a check and replaces no approval. The bands, the minutes and the presentation were never in the record. Before they moved here, only a code change could alter them; now it also takes the owner's recorded decision, independent review and a new fingerprint.

**Version 2 (`AOF_PERSONALITY_V2`, owner, 22 December 2026)** adds `forwardShareMultiplier`. A record without it is refused, so these Functions show no Personality until the owner's new record is in place, and older Functions refuse the new record. Release and renew together. The buildings that count are in `livingHistoryEvidence.ts`.

**Version 4 (`AOF_PERSONALITY_V4`, owner, 26 December 2026)** adds `presentation`; version 3 was never released. `configuration` and its digest are unchanged, so every approval record stays valid and nothing is renewed at the release. The measured value never holds the declared part: `integration/publishedPersonality.ts` is the only place where a value leaves the server.

**The older practical policy keeps its own numbers.** `AOF_PERSONALITY_V1_PRACTICAL_SOURCE_PROXIES_1` is pinned byte for byte in `practicalPolicyResource.ts`, and `AOF_EU_AUTOMATIC_PROGRESSION_SHA256` depends on it and on the build rules in `buildQualification.ts`. Do not move or edit either: progression stops until the setting and the approval records follow.
