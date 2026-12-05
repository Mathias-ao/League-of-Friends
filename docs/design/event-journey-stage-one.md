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

## Final hosted Event acceptance

After separate EU staging authorization, pin the same accepted website, Functions, recording worker, balance fingerprint, Firestore scheduler and receipt trigger as one release. Verify that the authorized project, settlement Season and reviewed streak cohort are isolated from official competitive history. Use fresh staged Events with the final balance and keep the prior rollout and rollback pins.

1. On desktop and a phone, join an Event and go from Gathering through the Round Table, Tournament Grounds, Council, Battle details and The Imperial Verdict. Exercise acceptance, refusal, cancellation, private correspondence and refresh. Check that responsive navigation and upload feedback stay usable while a recording processes.
2. Play a genuine ordinary 1v1 and a team Warmup. Confirm participation, the correct victory tier or fixed bounty, victory-only ordinary Imperial Gold, and one eligible ordinary reward per player. Use an eligible unpaired Retainer for a reviewed Bye and test that a voluntary withdrawal does not qualify. Check a separately configured Special Warmup without ordinary rewards.
3. Use genuine single-Game FFA Warmup and Main recordings with different participants. Seal a victim's attribution while processing continues, check privacy with a second account, and confirm the result independently. Test early reveal and a separate missing-testimony cutoff case. Where an eligible Diplomacy recording is available, confirm the official coalition through the existing independent result flow.
4. Confirm crowns and qualified arrows, including a nonwinning personal eliminator of the Emperor. Compare the same credit in Battle, Event, Player and Season Military Statistics and in the eliminator's Treasury. Check pending coverage and independent review, then verify the signed Gold and Statistics change on a scoped correction and retry.
5. Confirm that The Imperial Verdict appears automatically when the existing checklist clears and still shows results with individual testimony or Gold pending. Check Main Event service once, per-Battle victory and the personal Treasury breakdown. Leave purchased handicaps and unsupported formats gated.
6. After a formal Warmup defeat, offer service to an unpaired Retainer at the Round Table. Check refusal and verify mutual consent opens the Battle directly from the Round Table. Finish and upload the Battle. Verify service and ordinary rewards in the two Treasuries and the best-Warmup cap. Use a separate Event to cancel before play and confirm the Mercenary Battle allowance stays used.
