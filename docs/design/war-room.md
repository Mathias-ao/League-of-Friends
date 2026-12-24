# Editing the War Room and Formal Duel

[war-room.json](../../functions/config/war-room.json) holds the numbers the War Room runs on today. [12](../product/design/12-war-room.md) is the approved design, including challenges that are not built yet.

| Field | What it controls |
| --- | --- |
| `requiredSettledEvents` | Settled official Events needed before the Emperor may authorize the Grand Opening. |
| `formalDuel.fee` | Gold reserved when a Duel is issued and spent when play begins. |
| `formalDuel.minimumRivalryStage` | Rivalry stage the issuer needs toward the opponent. |
| `formalDuel.responseDays` | Days to answer an invitation or a counterproposal. |
| `formalDuel.maximumProposedTimes` | Most dates one proposal may offer. |
| `formalDuel.maximumPendingOutgoing`, `formalDuel.maximumActivePerRetainer` | Most unanswered invitations sent, and most arranged or running Duels, per Retainer. |
| `formalDuel.completionDays`, `formalDuel.extensionDays` | Days to play a Duel, and the most one agreed extension adds. |
| `formalDuel.rescheduledPlayHours` | Hours to play after an agreed new date, within the extension. |
| `formalDuel.lateRecordingDays` | Further days for a late recording before either Retainer may close an unplayed Duel alone. |

An open Duel keeps the fee and the deadline already saved on it. Every other number is read when a player acts, so changing it also affects open Duels: for example, a counterproposal, an acceptance or an agreed new date uses the new days and hours. Some messages name a limit in words ("thirty days", "up to five future times", "at least two genuine settled Events") and must change with it.

Run `npm run build --prefix functions`. It validates the file and prints its version and SHA-256 fingerprint. A missing field, an invalid number, an unapproved version, or changed numbers under the approved version stops the build, and stops the Functions from loading. A new version needs the owner's recorded decision, independent review and its fingerprint in [warRoomBalance.ts](../../functions/src/engines/warRoomBalance.ts).
