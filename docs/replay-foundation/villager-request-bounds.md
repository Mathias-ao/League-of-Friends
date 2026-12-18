# Villager request bounds (Economy identity mark, spec 08 §14)

Version `AOF_VILLAGER_REQUEST_BOUNDS_V1`. This follows preparation 02a. The thresholds (35/45/50) and the 30-minute window are unchanged. The exact `plausibleNetVillagerRequests` measure still takes precedence.

## What is measured: a defined nominal-work request model

Spec 08 §14.2 counts **qualified Villager requests**, not Villagers trained. The exact measure and these bounds use the same explicit definition:

> A Villager request is qualified when its **modeled completion** falls by 30:00. The model is FIFO per Town Centre (TC), at the civilization's nominal catalogue Villager train time, with the request's clock as the earliest start.

This is a definition, not a claim about actual production. Nothing here asserts any of the following:

- that commands were accepted;
- that Villagers were trained, survived or were affordable;
- population capacity;
- that nominal durations are the longest real durations.

Where the evidence cannot support a mark under this model, the mark stays Pending.

## Why bounds

The command stream shows which TCs a Villager command selected. It does not show how one amount is split across several selected TCs, so the model's count is unknown within a range. The producer reports bounds on that count over every admissible assignment. Functions award the mark only when both bounds reach the same mark. `economyMark` is monotone in Villagers.

TCs linked by any shared Villager command form one component. Per component:

- **Upper bound: pooled list scheduling.** The component's TCs are treated as identical producers, and each Villager goes to the earliest-free one in command order. Eligibility, competing work and cancellations are ignored. Each of these relaxations can only add completions. Earliest-free assignment is optimal for equal-duration jobs with release times.
- **Lower bound: a single serial queue of the component's Villagers, minus cancellations.** A modeled completion on any TC is no later than in that queue, because each TC's queue is a subset of it. Each cancelled Villager removes at most one counted completion.
- **Competing work.** This means research or other units on a member TC. No duration is assumed for it, because its duration is not verified, the same reason the exact measure goes Pending (`COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED`).
  - The upper bound ignores it, which is still a bound.
  - The component contributes **0** to the lower bound. The result reports how many components this applies to in `lowerUnsupportedComponents`.

So a mark is awarded only when even the trivially sound lower bound reaches the same mark as the upper bound. In practice:

- a mark of 0 can be awarded when the upper bound is below 35;
- a positive mark needs enough qualified requests on TCs without competing work.

**Pending:**

- a cancellation exceeding the Villagers queued on its TC;
- a competing item without a producer;
- non-TC producers;
- incomplete 30-minute coverage;
- bounds that straddle a threshold.

## Tests

- `replay-tools/tests/test_villager_bounds.py` checks both bounds against exhaustive enumeration of every per-Villager and per-research assignment under the model, on 3000 random cases plus the reviewer's counterexample.
- `functions/tests/living-cost-attestation.test.mjs` drives the mark through `livingGameMeasurements`:
  - agreeing bounds are measured;
  - straddling bounds stay Pending;
  - the exact measure takes precedence.

## Nominal-workload model (`AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1`)

**Approved by the owner for V1 on 16 December 2026** ([decision](https://github.com/Mathias-ao/League-of-Friends/pull/389#issuecomment-7777716769)), with the limitations documented here.

The conservative bounds above leave the lower bound at 0 wherever a Town Centre also did research. That covers every Game seen so far, so positive Economy marks are practically unreachable.

The nominal-workload model extends the same request model with one more explicit counting rule:

> A competing research or unit request on a TC occupies that TC for its **nominal catalogue duration**, in FIFO order with the Villager requests.

Like the nominal Villager train time already in the exact measure, this defines what a qualified request is. It does not claim that real work took that long, or that any Villager was trained.

- **Bounds:** the same per-component construction as above, with competing work included in the single serial queue at its nominal duration. The upper bound is unchanged and still ignores competing work, so it is sound but can be loose. Both bounds are sound for the model over every admissible assignment; they are not its exact extremes. An exhaustive test enumerates every assignment on 3000 random cases.
- **Counting rule only:** a recorded research request is charged at its catalogue duration even if it was later cancelled, because cancellation of research is not observable. That is part of the counting rule, not a statement about real Town Centre time or real Villagers.
- **Pending:**
  - a competing item with no catalogue duration;
  - a cancelled competing unit on a requested TC (the cancelled amount's remaining work is not observable);
  - everything the conservative bounds already leave Pending.
- **Use:** Functions try the conservative bounds first. Only if they straddle a threshold do they try the nominal-workload bounds. Both bounds of the chosen model must reach the same mark, otherwise Pending. The thresholds are unchanged.
- **Retained witnesses (nine third-party 188329 recordings):** the Economy mark resolves for 16 of 18 players (14 at 0, 2 at 1). The other 2 recordings are shorter than 30 minutes. The conservative bounds alone give 0 for 14 and Pending for 4.
