# Editing Event timing

[event-timing.json](../../functions/config/event-timing.json) holds the times suggested when the Emperor creates or reschedules an Event. [02](../product/design/02-events.md#scheduling-and-flexibility) says how suggestions and explicit choices work. The website and the server read the same file.

| Field | What it controls |
| --- | --- |
| `warmupOpensDaysBeforeKickoff` | When the Warmup opens. |
| `registrationClosesDaysBeforeKickoff` | When registration closes, for Events without the player-run Round Table. With the Round Table it closes at kickoff. |
| `minimumRegistrationMinutes` | Least registration time suggested for a short-notice Event of that kind. |
| `checkInOpensMinutesBeforeKickoff` | When Draw Steel opens. It closes at kickoff. |
| `guestAcceptanceClosesMinutesBeforeWarmupEnds` | Last moment for a guest to accept, for Events without the Round Table. |

The Warmup ends at midnight after the Event day, in the Event's timezone. That is a rule in code, not a number.

An Event saves its times when it is created. When the Emperor later edits any time of an unfinished newer Event, its automatic times are calculated again with the current suggestions; explicitly chosen times stay. Older Events without a saved Warmup or check-in time still use seven days and thirty minutes. Those two values stay fixed in code on purpose, so a new suggestion never moves an old Event.

Run `npm run build --prefix functions`. It validates the file and prints its version and SHA-256 fingerprint. A missing field, an invalid number, an unapproved version, or changed numbers under the approved version stops the build, and stops the Functions from loading. A new version needs the owner's recorded decision, independent review and its fingerprint in [eventTimingApproval.ts](../../functions/src/engines/eventTimingApproval.ts).
