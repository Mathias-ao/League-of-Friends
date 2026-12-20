"""Cross-check two real worker trees. No patched functions or fabricated revision IDs.

python replay-lab/compare_native.py BASE_CHECKOUT RECORDING
Each tree runs in a separate interpreter. All packages are local and ephemeral.
"""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid

ROOT = Path(__file__).resolve().parents[1]


def produce(tree, source, target, reference):
    sys.path.insert(0, str(tree / "replay-tools"))
    import native_ingestion as native
    import recorded_events_stream as events
    from canonical_run import code_digest, version_bundle
    from native_worker_transport import native_processor_revision

    timings = {}
    native.prepare_native_upload(source, target, fast_action_windows=True,
                                            stage_timings=timings)
    path = target / "events.jsonl.gz"
    with gzip.open(path) as stream:
        raw = stream.readline()
    header = json.loads(raw)[1]
    inputs = ("recorded_events_stream.py", "recorded_events.py", "parse_replay.py",
              "canonical_stream.py", "header_compat.py", "match_facts.py", "canonical_io.py",
              "canonical_run.py", "compatibility.json", "schemas/recorded-events-stream-v1.schema.json")
    digest = code_digest([(name, tree / "replay-tools" / name) for name in inputs])
    identity = ":".join((events.VERSION, events.RETENTION, sha256(source.read_bytes()).hexdigest(),
                         digest, version_bundle()["decoderCodeSha256"]))
    extraction = header["extraction"]
    if (digest != extraction["extractorCodeSha256"]
            or str(uuid.uuid5(uuid.NAMESPACE_URL, identity)) != extraction["revision"]
            or events.json_bytes(["header", header]) != raw):
        raise ValueError("Noncanonical header or invalid extractor identity")
    expected = 188329 if source.stem == "T90Official_CC" else 185872
    if header["context"]["source"]["gameBuild"] != expected:
        raise ValueError("Unexpected recording build")
    print(target.name, native_processor_revision(), json.dumps(timings), flush=True)

    if reference:
        # Project the *actual* proposed events with the old model. Even social
        # deed IDs depend on the gzip digest, so comparing unrelated runs fails.
        current = json.loads((reference / "manifest.json").read_bytes())
        analysis = events.load_analysis(reference / "events.jsonl.gz", current["recordedEvents"])
        stats = native.project_statistics_from_analysis(
            analysis, direct_shared=True, fast_action_windows=True)
        native.write_statistics(target / "reference.json", stats)
        native._gzip_json(target / "reference.json", target / "reference.gz")
        if (target / "reference.gz").read_bytes() != (reference / "statistics.direct.json.gz").read_bytes():
            raise ValueError("Statistics bytes differ on identical verified input")


def compare(base, source):
    with tempfile.TemporaryDirectory() as temp:
        before, after = Path(temp) / "before", Path(temp) / "after"
        for tree, target, extra in [(ROOT, after, []), (base, before, [after])]:
            subprocess.run([sys.executable, "-B", __file__, "--produce", tree, source, target, *extra],
                           check=True)
        with gzip.open(before / "events.jsonl.gz") as old, gzip.open(after / "events.jsonl.gz") as new:
            headers = []
            for stream in (old, new):
                row = json.loads(stream.readline())
                for key in ("extractorCodeSha256", "revision"):
                    del row[1]["extraction"][key]
                headers.append(json.dumps(row, ensure_ascii=False, sort_keys=True, allow_nan=False))
            if headers[0] != headers[1]:
                raise ValueError("Recorded Events header changed outside verified provenance")
            while True:
                block = old.read(1024 * 1024)
                if block != new.read(1024 * 1024):
                    raise ValueError("Recorded Events bytes changed after header")
                if not block:
                    break
        print("PASS: verified provenance, identical event content and identical statistics gzip on common input")


if __name__ == "__main__":
    if sys.argv[1] == "--produce":
        produce(*map(Path, sys.argv[2:5]), Path(sys.argv[5]) if len(sys.argv) > 5 else None)
    else:
        compare(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
