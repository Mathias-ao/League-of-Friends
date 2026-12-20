# Recording worker and replay tooling

## Production path

Players upload a recording through `uploadReplay` and `processRecordingUpload` (Functions). The Functions call the private Cloud Run worker, `upload_worker.py` built from `Dockerfile.staging`. The worker:
1. extracts Recorded Events V1 directly with `native_ingestion.py` and `recorded_events_stream.py`;
2. projects Statistics with `statistics_projector.py` and `statistics_direct_shared.py`;
3. returns verified artifacts.

Both upload routes admit only DE save 68.9, build 188329. For another identified version they return HTTP 422 with `{"code":"UNSUPPORTED_RECORDING_VERSION"}`. Functions must retain that original as Pending without publishing statistics. Offline regression uses exact historical originals in isolation. Build admission does not qualify command capabilities.

For supported uploads the Functions then publish READY atomically under official result authority. Contract: [Recorded Events V1](../docs/architecture/recorded-events-v1-contract.md).

**Processor revision.** `native_worker_transport.native_processor_revision()` hashes every `*.py` and `*.json` file in this folder, plus `schemas/`, `entity-catalog/` and the pinned `processor-data/townbell-capability-matrix.csv`. It also includes the decoder. Offline scripts in `helpers/` are outside the fingerprint and must never be imported by worker code. Each release pins this revision. Treat every change under `replay-tools/` as high-risk ([AGENTS](../AGENTS.md#risk-classes)).

```bash
python replay-tools/recorded_events_stream.py --replay replay.aoe2record --out output/events.jsonl.gz
python replay-tools/recorded_events_stream.py --events output/events.jsonl.gz --metadata output/events.jsonl.gz.metadata.json --out output/statistics.json
```

## Canonical tooling (development and qualification)

CanonicalReplay remains the qualification and golden-conformance toolchain. It is not the upload path. Read [the milestone audit](../docs/architecture/canonical-v1-conformance-milestone.md) for the verified scope and remaining research. This exporter uses `mgz-fast==1.0.0`, CanonicalReplay **1.1.0** and compatibility adapter **V4**. The original 1.0.0 schema remains under `schemas/`; old canonical bundles lack evidence required by the new conformance profile and are not silently upgraded.

```bash
python -m pip install -r replay-tools/requirements.txt
python replay-tools/parse_replay.py replay.aoe2record --canonical-dir output/new-run --out output/adapter.json
# Replay Lab development fast path:
python replay-tools/parse_replay.py replay.aoe2record --canonical-dir output/lab-run --out output/lab-adapter.json --seal-mode fast
python replay-tools/canonical_run.py output/lab-run --full-audit
python replay-tools/canonical_run.py output/new-run
python replay-tools/canonical_run.py output/new-run --out output/command-projection.json
python replay-tools/analysis_dataset.py output/new-run --out output/analysis.json
python replay-tools/statistics_registry.py --out output/statistics-eligibility.json
python replay-tools/statistics_projector.py --analysis output/analysis.json --out output/statistics.json
```

All commands after extraction need no replay and do not import the decoder. Normal parser CLI extraction defaults to exhaustive full conformance. `--seal-mode fast` is reserved for the Replay Lab development path and writes state `sealed_local_fast`; `canonical_run.py <bundle> --full-audit` performs exhaustive conformance and upgrades it to `verified_local`. The first plain `canonical_run.py` invocation verifies the bundle; `--out` also projects the compatibility command report and `AOF_COMMAND_FUNDAMENTALS_V2`. Projection envelope V2 separates age-advance request candidates from unavailable `AgeAdvanceStarted`, observed `AgeReached` and projected completion facts. Artifact hashes, all chunks and schemas are checked before projection. Use a fresh bundle directory for each run. A framing failure writes diagnostic evidence, exits unsuccessfully, and must not be ingested as complete. Invalid headers or required fields fail publication and leave the input intact.

The compact `AOF_REPLAY_ANALYSIS_V2` dataset is a rebuildable analysis cache, not canonical evidence. It removes raw operation byte payloads while retaining canonical source event IDs, decoded action fields, initial objects, coverage and source hashes. V2 also promotes the DE queue `buildingTypeIdRaw` field from retained canonical raw layout into compact production events before raw layout bytes are dropped. Statistics can therefore iterate over `analysis.json` without reopening the replay or rescanning Base64-heavy canonical facts. CanonicalReplay remains the lossless source of truth.

The statistics commands also need no replay. `statistics_registry.py` materializes `AOF_STATISTICS_ELIGIBILITY_V1` from all 320 source-matrix rows. `statistics_projector.py` validates `AOF_CANONICAL_STATISTICS_V1`, adds raw-ID-preserving reference catalog labels and keeps request/placement facts distinct from game outcomes. See the [statistics milestone](../docs/architecture/canonical-statistics-v1.md).

Omitting `--canonical-dir` preserves the compact-only administrative/debug call. It uses the canonical event projector but creates **no durable evidence bundle**. The normal authenticated upload path, durable storage, deletion gate and backend ingestion of adapter V4 are not implemented here. The existing derived-stat backend supports only adapters V1/V2; do not relabel V4 data to bypass that gate.

## Tests

Genuine recordings and TownBell controls live in the private [aof-recordings](https://github.com/Mathias-ao/aof-recordings) repository. From the project root, use your own read access to match the CI pin in `.github/actions/recordings/action.yml`.

```bash
git clone git@github.com:Mathias-ao/aof-recordings.git .aof-recordings
git -C .aof-recordings checkout --detach f4e0613643d8048cae69a5b608b7bac75ae76b43
python -m pip install -r replay-tools/requirements.txt
python replay-tools/tests/verify_current_recordings.py
```

For an existing checkout elsewhere, set `AOF_RECORDINGS_DIR` to its absolute root. Missing originals fail the tests. Fork PRs cannot access the Actions deploy key, so recording-dependent checks need a trusted branch in this repository. Never add originals or keys to this repository. Older public commits retain their original contents.

The primary regression runs every 188329 / 68.9 recording twice and verifies complete native packages. Older originals remain regression evidence only. They do not extend launch support.

Local verification uses Python 3.12 and Node 24.19.0. The Node test loads the existing TypeScript analysis engine through Node's type stripping.

```bash
python -m unittest discover -s replay-tools/tests -v
node --test scripts/test-canonical-artifacts.mjs
```

The Python suite includes corruption/truncation, schema/invariant failures, repeat extraction, unknown bytes, rectangular maps, exact directed command ordering and replay-unavailable projection. The synthetic header is explicitly a test double; body wire layouts pass through the pinned decoder. CI runs these tests. Missing originals fail verification.

The four historical golden tests remain opt-in. Some [historical snapshots](../docs/replay-foundation/save-68_9-compatibility.md) predate changes to the normalizer and statistics. Their original assertions are preserved. Fixture names and SHA-256 values are in `tests/fixtures.json`. To run those tests and retain extracted files use

```bash
RUN_HISTORICAL_GOLDENS=1 AOF_REPLAY_OUTPUT_DIR=canonical-test-output python -m unittest discover -s replay-tools/tests -p test_real_replays.py -v
```

The output root must not already contain those canonical run directories. Omit `AOF_REPLAY_OUTPUT_DIR` to use temporary test output. The upstream duel retains its provenance in `tests/fixtures.json`. The complete initial synthetic golden and real-fixture semantic snapshots are committed under `tests/goldens/`.

```bash
python replay-tools/helpers/conformance.py output/new-run --compare replay-tools/tests/goldens/townbell-ffa-save68.json
python replay-tools/helpers/conformance.py output/new-run --write-snapshot candidate-golden.json
```

Review candidate changes and declare the parser/schema/model migration before updating a golden. The snapshot CLI never silently blesses changes. Whole-store semantic hashes detect changes even when aggregate counts stay the same; the synthetic golden permits field-level JSON Pointer diffs. Raw source bytes are checked separately from decoded semantics.

Two recordings of the same Game remain separate evidence sources. Compare a reviewed pair without merging provenance or recorder-local camera/chat evidence:

```bash
python replay-tools/helpers/paired_conformance.py output/pov-a/canonical output/pov-b/canonical --compare replay-tools/tests/goldens/user-duel-two-pov.json
```

Create a privacy-minimized report across several canonical bundles:

```bash
python replay-tools/helpers/statistics_corpus.py \
  --bundle ffa=output/ffa/canonical \
  --bundle duel=output/duel/canonical \
  --out output/statistics-corpus.json
```

The existing corpus commands remain available and now read every verified chunk:

```bash
node scripts/test-replay-corpus.mjs "${AOF_RECORDINGS_DIR:-.aof-recordings}/fixtures" replay-corpus-output
```
