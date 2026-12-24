# Editing Reputation and Relationships

[reputation-relationships.json](../../functions/config/reputation-relationships.json) holds the numbers that Reputation and Relationships run on today. [09](../product/design/09-reputation.md) and [10](../product/design/10-relationships.md) hold the approved design. Where they ask for more than the code does today, the drama build (F8 in the [System Map](../product/SYSTEM-MAP.md#feature-work-after-step-5-20-december-2026)) makes the change.

| Field | What it controls |
| --- | --- |
| `stages.*.up` | Units needed for each next stage, counted from the stage before. |
| `stages.*.down` | Units of weakening needed to fall one stage, starting with I to 0. Reputation never weakens, so its values have no effect. |
| `stages.RELATIONSHIP.*.reciprocity` | Events in which each side acted, needed for stages III and IV. |
| `budgets.reputationBattle`, `budgets.reputationEvent` | Most Reputation units one Battle or one Event can add per track. |
| `budgets.relationshipEvent` | Most units one Event can add or take away, per pair, direction and track. |
| `grades` | Units each deed earns at each grade. The grade's name comes from the evidence; the number beside it is its worth. |
| `treachery` | Units a Treachery takes from the Event allowance, and the highest stage it can reach. |

**Recorded grade 1 must stay worth exactly 1.** The code that admits recorded deeds (R2, G2, B1, CH1, C1 and H1) requires it in [recordingCompetition.ts](../../functions/src/integration/recordingCompetition.ts) and stops otherwise, so this value cannot be changed in the file alone.

Which deeds exist, which grades they can earn and what evidence qualifies stay in code. Explanatory text belongs in `$comment`.

Run `npm run build --prefix functions`. A missing field, an invalid number or any changed number stops the build, and stops the Functions from loading.

**Approval.** These systems keep their existing approval record. Changing a number is not enough to use it: the fingerprint in [socialEventCalibration.ts](../../functions/src/integration/socialEventCalibration.ts), `SOCIAL_V1_SEMANTICS_SHA256`, the EU resource that names it and the owner's approval record for that resource must all follow. Until they do, the code refuses to load or to run.
