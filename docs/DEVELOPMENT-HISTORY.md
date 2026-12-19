# Age of Friends — development history

How V1 came to be, in brief. All dates are 2026. The detailed record is in git history, the numbered PRs and release issue #218. Current policy lives in the [Design Library](product/README.md), not here.

## Original vision and foundation
- September: a private, persistent Age of Empires II: DE league for friends, where real Games become standings, statistics, identities, rivalries and shared history (#1, #2). The repository keeps its original name, League of Friends.
- These principles held from the start: Battle ≠ Game ≠ Event; a claim is never stronger than its genuine evidence; missing evidence is Pending, not zero; corrections rebuild everything derived; original recordings are kept.
- October authority sat in Core Identity and the status documents. From 3–6 December the owner-approved Design Library (00–15) replaced them (#296, #304).
- Season I, *The Fiefdom of Bad Neighbors*, sets the theme.

## Events and Round Table
- The first backend covered membership, Seasons, Event sign-up and check-in, flexible match planning and native civilization drafting (#19, #20).
- October: a recording-driven Event flow with human Warmups, the Emperor's closure and an Event roundoff (#72–#77). The November pilot and coordinated E2E then fixed timing, administration and late-published Events (#239, #281–#287).
- December: exclusive Round Table Warmups (#294), Mercenary Warmups by mutual consent (#300, #301), and the Main Event Reckoning with FFA testimony and the Imperial Verdict (#295, #299, #362).
- V1: one stable Event window with five tabs, from Call to Arms to the Imperial Verdict (#375, #376, #380). The owner accepted the rendered journey on 13 December and deferred detailed polish.

## Battles and recording processing
- September: an `mgz-fast` adapter, CanonicalReplay v1 with golden conformance (#2, #3), then Warmup recording upload and Battle Conclusion (#24).
- 10–11 October: on the upload path, direct Recorded Events extraction replaced the canonical seal. Atomic READY publication, rollback and rebinding of corrected evidence followed (#89–#110). The genuine build-185872 corpus became the qualification basis.
- Mid-October to November: ordinary upload was integrated with Game results (#119), behind an authenticated private Cloud Run worker (#116, #117), with upload-to-READY performance work (#143).
- December: an entity catalogue and military taxonomy for exact build 188329 (#374, #382, #384, #385).
- V1: a player uploads, the private worker processes the recording and Statistics become READY. Official results stay authoritative, and disputes and corrections replay deterministically. Each release pins the worker revision, a digest of everything in `replay-tools/`.

## Statistics and War Audit
- September brought rapid metric families: Opening, Economy, Military, Map Presence (eight versions), Forward Eco, resource commitment, Execution, fight detection and Engagement V1–V3 (#6–#52). Replay Lab compared them against TownBell (#26–#35).
- Late September to October: Battle, Event and Season Statistics, three-Battle validation, the royal-archive Statistics hall and hardened qualification (#54–#59, #68).
- The 31 October semantic audit: count Battles once, compare only comparable cohorts, and label decoded requests apart from inferred interactions (#207, #208, #212).
- December: Military Statistics in the Final Event (#299), Commendation evidence (#377), and a Battle Ledger with one shared timeline per Game (#378).
- V1: War Audit is the evidence view behind Battles, Events and the Verdict. It separates observed, reconstructed and inferred facts and needs a processed recording.

## Economy, ratings and standings
- October: Season I points and FFA scoring (#69), alongside the Emperor's Favor (#25).
- November: legacy War Room point credits were frozen (#232, #233) and Season standings were repaired (#244, #253).
- December: Power Rating Stage 1 (Elo starting at 1000, K 48 while provisional, 24 when established) and Event Gold contracts (#292, #293). Gold streaks run across Seasons (#297, #298). The Final Event economy and Reckoning shipped in #299, and Gold settlement triggers moved to the EU region (#372).
- V1: Season Points measure competition, Power Rating measures strength, and Gold is a persistent secondary currency spent in the War Room. Values live in `functions/config/economy-balance.json`.

## Players and Retainer identity
- October: sign-in moved from Google to Steam (#71). November: permanent AoF names (#274).
- December: the earned Retainer identity became independent of Personality revelation (#307). The Retainer Gallery and the veil before the Grand Opening followed (#338, #339), then cross-player summaries behind an explicit disclosure approval (#344).
- Silver March, an isolated fictional league, previews new, developing and mature Retainers without relabelling real players (#313, #336).
- The owner's first Silver March walkthrough found weak atmosphere, clutter and poor hierarchy. It led to the Retainer creative companion and the Imperial Portrait Architecture.

## Personality
- October: five automatic longitudinal sliders, including Guerrilla–Frontline and Devious–Honourable (#123, #137).
- October–November: source-context admission, private E2E and an owner unlock after three genuine Games (#159, #175, #203, #240, #249, #260).
- December: four independent dimensions — Prosperous–Militarist, Cautious–Daring, Traditionalist–Innovator and Settler–Expansionist. The two removed axes overlapped other measures or made moral judgements that belong to Reputation.
- Evidence came from 30-minute shared economy windows (#305, #306), producer cost attestation, military opportunity sets and Villager request bounds (#383, #386, #387).
- V1: four 0–100 sliders, shown only after authorized revelation. Unqualified measures stay Pending.

## Reputation and Relationships
- Early October: Relationship Pulse V2 and a shadow review of social incidents, all on one relationship engine (#60, #64).
- Mid-October: the split into player-owned Reputation (Gallantry, Cruelty, Chivalry) and directed Relationships (Rivalry, Hostility, Bond). Treachery became an exceptional turning point. The shared contracts were frozen (#135, #139, #141).
- November: source-qualified readers, first owner-private on hosted staging (#248–#251, #257).
- December: approved progression for Event deeds (#308). Recording evidence was added for R2/G2, B1/CH1 and Cruelty C1, with the owner's threshold of four strong commands over 45 s (#309, #311, #317, #322). A common private read follows mature careers to 64 Games (#312, #323), and an EU V1 authority covers both (#390).
- Still Pending: Hostility, C2, weakening, dormancy and Legendary transitions. Overlap between an Event deed and a recorded episode fails closed.

## Chronicle and recognition
- October: a player-owned Chronicle book (#60, #66), a diplomacy foundation (#63), a storylet composer (#140), rare invitations with testimony (#174, #180), and a concise ledger entry for every Battle (#215).
- Recognition: 37 achievement families and a ten-honour freeze (31 October) gave way to Recognition Editions 1.2–1.4. These cover Commendations, Distinctions, High Distinctions, epithets and trophies, plus opening mastery and the hidden Three Schools (#162, #320, #324).
- December: the owner approved the First Inscription ceremony on 10 December (#325–#329). Then came Living Chronicle accounts, the Personal Leaf, manuscript chapters and one occasion per Event (#330–#335). The Last Standard and The Unbroken followed (#347, #352, #354, #361, #363).
- 18 December: Council V2 testimony entered the EU staging release candidate together with tighter privacy rules (#396, #397). Still open: narrating challenges, Mercenary service and Reckoning eliminations (#400).

## War Room
- The original backend had War Room challenges that awarded league points.
- November: challenge history became read-only, mutations were paused and new legacy points were frozen (#220–#233).
- December brought the Living War Room: revelation at the Grand Opening, Relationship-qualified challenges and the Formal Duel with Gold reservation and safeguards. War Room Battles get canonical occurrence (#339, #345, #349–#351). The legacy War Room and the shadow ledger were sealed (#342, #346).
- V1: off by default until the owner holds the Grand Opening. It awards no Season Points and is where Gold is spent.

## Artistic evolution
- September–October: a dark-library parchment Season (#17, #18), the royal-archive Statistics hall (#59), the AoF seal at ceremonial moments (#67), the ruby scrollbar (#75) and the crimson Field of Battle (#78).
- 8 December: owner-approved creative companions for recognition and ceremony, the Chronicle as an illuminated manuscript with a literary voice, and the Retainer and War Room (#314–#316).
- 11 December: the Imperial Portrait Architecture replaced the vertical War Room with obsidian stone, crimson light and iconostasis wings (#348, #360).
- Next: artistic polish. The final portrait artwork is still to come.

## Infrastructure and architecture
- Stack: Firebase Functions v2 (Node 22, TypeScript), Firestore, Storage and Hosting for a React/Vite website, with the Python recording worker on private Cloud Run.
- The first US staging project, `age-of-friends-staging`, kept its data in `nam5`. The owner chose a clean EU staging project, `age-of-friends-staging-eu` in `europe-west1` (#263, #264, #266–#275). The old project is archived unchanged.
- Privacy and activation: owner-private reads and server-only storage. The rules deny clients, administrators included, any read of private data (#326, #397). Features are switched on by settings that are off by default, and every deployment is checked against its prepared settings (#399).
- Delivery: one owner with AI implementers (Codex, Claude Code) and independent reviewers (Sol, Claude Reviewer) (#258, #310). By V1 this left 33 CI workflows, 277 branches and a heavy governance layer, which the V1 consolidation simplifies.
- 18–19 December, V1 consolidation: this history, a new `AGENTS.md` and one `STATUS.md` replaced the governance layer (#402, #403). CI went from 33 workflows to 4 with a pinned firebase-tools (#404, #405). Dead code, unused indexes and three retired collection names were removed (#406, #407). The owner changed the vision so the veil covers only Relationships and the Chronicle, and player-driven drama carries more weight. Specs 02–04 and 08–15 were rewritten for it (#408, #409) and the code followed (#411, released to EU staging). Branch protection now requires the `ci.yml` checks on `main` (#412).
