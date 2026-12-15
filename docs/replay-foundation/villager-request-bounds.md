# Villager request bounds (Economy identity mark, spec 08 §14)

Version `AOF_VILLAGER_REQUEST_BOUNDS_V1`. This follows preparation 02a. The thresholds and the 30-minute window are unchanged. The exact `plausibleNetVillagerRequests` measure still takes precedence.

The command stream shows which Town Centres (TCs) a Villager command selected. It shows neither how one amount is split across several selected TCs nor how long competing research or units held a TC. The producer therefore bounds every admissible assignment, and Functions award the mark only when both bounds reach the same mark. `economyMark` is monotone in Villagers.

TCs linked by any shared Villager command form one component. Per component:

- **Upper bound: pooled list scheduling.** The component's TCs are treated as identical servers, each Villager goes to the earliest-free one in command order, and competing work, eligibility and cancellations are ignored. Each of these relaxations can only add completions. Earliest-free assignment is optimal for equal-duration jobs with release times.
- **Lower bound: a single serial queue.** It holds every Villager and every competing item on any member TC at full nominal catalogue duration. For a Villager on TC `p`, the real completion is the maximum over earlier items `i` on `p` of (release of `i` plus the durations from `i` to it). The single queue takes the same maximum over a superset of items. So no real completion is later than its single-queue completion, and each cancelled Villager removes at most one counted completion.

**Assumption, not source-verified:** nominal catalogue durations are the longest possible. The pinned primary data lists base train and research times only. Civilization bonuses known to the project shorten work (for example the Persian Town Centre work rate already modelled for Villagers), but no pinned source enumerates every bonus. This assumption is open for review.

**Pending:**
- a cancellation exceeding the Villagers queued on its TC;
- cancelled competing units;
- unknown competing durations;
- non-TC producers;
- incomplete 30-minute coverage.

**Tests:**
- `replay-tools/tests/test_villager_bounds.py` checks both bounds against exhaustive enumeration of every per-Villager and per-research assignment on 3000 random cases, plus the reviewer's counterexample.
- `functions/tests/living-cost-attestation.test.mjs` drives the mark through `livingGameMeasurements`: agreeing bounds are measured, straddling bounds stay Pending, and the exact measure takes precedence.

Not claimed (preparation 02a limits): accepted commands, trained or surviving Villagers, affordability, population capacity.
