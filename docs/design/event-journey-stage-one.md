# Event journey implementation preparation

## Independent presentation increment

Keep the current Event detail contract and server permissions. Compose the journey from the existing section reads and actions before introducing new matchmaking or wallet rules.

| Surface | Existing inputs and actions | First acceptance check |
| --- | --- | --- |
| Round Table | `getEventDetail` essential section, announced Warmup options, `EventWarmupChallenges`, existing invitations and participation | View options and existing invitations, open an accepted Battle, and show empty, expired, declined and cancellation states. The server continues to decide eligibility. |
| Main Event | Event timetable, roster, check-in, approved pairings and existing civilization draft | Use the existing Main Battle link before and after draft. Keep Main check-in usable when Warmups or Roundoff are closed or unavailable. |
| Emperor’s Council | Existing organizer-only Event lifecycle, plan and exception actions | Render actions from server capabilities. Participant and suspended views retain access to their authorized records. |
| Field of Battle | Existing Battle detail, published settings, native upload receipt and results | Keep exact Battle/Game binding, filename, receipt, retry and dispute feedback through navigation and refresh. |
| Roundoff | Separate `getEventDetail` roundoff section and official points component rows | Keep independent loading and retry. Show provisional or incomplete coverage from server data. Refresh corrected results without clearing the essential Event view. |

Keep Event and Battle navigation stable across refresh. Reuse the current dialog focus and Back/Escape behavior. Cover the participation and recording paths at desktop and mobile widths. Keep the existing best-Warmup note for historical Events. No display assumes a purchase, new payout, new reservation limit, or inferred strength tier.

## Recording handicap feasibility gate

Seven genuine retained `.aoe2record` files from builds 185872 and 188329 parsed through the accepted header reader. The DE player rows expose replay number, team and identity fields. They expose no named handicap setting, and the retained header allowlist carries no such field. A public build 180059 replay also parsed without a named handicap field. Its [bug report](https://forums.ageofempires.com/t/handicap-doesnt-apply-in-teamed-multiplayer/287572) documents several lobby boosts that resolved differently in play, making it an adverse example rather than a positive 1v1 control.

The smallest useful controlled corpus is a genuine default-versus-default recording and two assisted recordings with the same lobby settings, swapping the boosted replay slot. Keep lobby settings or screenshots as independent test witnesses. Verify the smallest supported percentage in the actual game UI. Compare the raw DE header on the same recorded build and save version, then check another build or mark it unsupported. A candidate must bind an explicit value to the same replay slot and original hash before retention in Recorded Events, MatchFacts or an eligibility rule. An absent, conflicting, or unsupported value remains unverified. Starting stock, outcome, and match duration do not establish the setting.

Final Event bounded check used the retained two-POV duel, Multiple-team and FFA Diplomacy originals on builds 180059 and 185872. None exposed a named setting in the accepted decoder's DE header or player rows. The manifest provides no witnessed applied handicap or swapped-slot controls. Purchase settlement remains deferred.
