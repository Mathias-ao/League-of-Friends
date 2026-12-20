"""Local-only native package benchmark. Run with worker requirements, no server.

python -B replay-lab/measure_decode.py [--profile] [fixture ...]
Reads the two worker.yml commits from local git. Prints timings and coverage
counts only. Compare the baseline against specialized frames, then add
strict codec reuse, then also skip elevation scans for empty terrain. Temporary originals and packages are removed on context exit.
"""
import argparse
from collections import Counter
from contextlib import ExitStack
import cProfile
import gzip
from importlib.metadata import version
import io
import json
from pathlib import Path
import pstats
import struct
import subprocess
import sys
import tempfile
from time import perf_counter_ns
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "replay-tools"))
import canonical_stream as framing
import execution_statistics
import native_ingestion as native
import parse_replay as parser
import recorded_events_stream as events

CORPUS = "2d04ec6adbe871d156c108a4351448efeb08f4e6:replay-fixtures/build-185872/"
CURRENT = "d15efaf41d0ce6a587f283061da38c9d8bd8b4a0:"
NAMES = "T90Official_CC 1v1_t90-deak 2v2_arabia 4v4_arabia FFA_7 2v2_chaos".split()
ARTIFACTS = ("events.jsonl.gz", "statistics.direct.json.gz")


def buffered(handle, end):
    start = handle.tell()
    handle.seek(0)
    data = io.BytesIO(handle.read(end))
    if data.getbuffer().nbytes != end:
        raise EOFError("Recording size changed")
    data.seek(start)
    return data


def fast_frames(handle, end):
    """Specialize only marker-positive sync and fixed-size camera frames."""
    source = buffered(handle, end)
    data = source.getvalue()
    pos = source.tell()
    sync = framing.Operation.SYNC.value
    camera = framing.Operation.VIEWLOCK.value
    while pos < end:
        if pos + 12 <= end:
            code, increment, marker = struct.unpack_from("<III", data, pos)
            if code == sync and marker:
                yield "SYNC", (increment, None, {}), pos, pos + 8, data[pos:pos+8], None
                pos += 8
                continue
            if code == camera and pos + 16 <= end:
                xy = struct.unpack_from("<ff", data, pos + 4)
                yield "VIEWLOCK", xy, pos, pos + 16, data[pos:pos+16], None
                pos += 16
                continue
        source.seek(pos)
        frame = next(framing.frames(source, end))
        yield frame
        pos = frame[3]


def codecs(stack):
    """Reuse strict JSON codecs per package, preserving duplicate/NaN rejection."""
    def reject(value):
        raise ValueError("Non-finite number")

    def unique(items):
        result = dict(items)
        if len(result) != len(items):
            raise ValueError("Duplicate key")
        return result

    decoder = json.JSONDecoder(object_pairs_hook=unique, parse_constant=reject)
    encoder = json.JSONEncoder(ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
    stack.enter_context(patch.object(events, "load_json", lambda raw: decoder.decode(raw.decode("utf8"))))
    stack.enter_context(patch.object(events, "json_bytes", lambda row: (encoder.encode(row) + "\n").encode()))


def run(source, target, mode):
    timings = {}
    with ExitStack() as stack:
        if mode != "base":
            stack.enter_context(patch.object(parser, "frames", fast_frames))
        if mode in ("combined", "elevation"):
            codecs(stack)
        if mode == "elevation":
            original = execution_statistics._fight_elevation_delta

            def elevation(*args, terrain, **kwargs):
                if terrain.get("values") == []:
                    return None, 0, []
                return original(*args, terrain=terrain, **kwargs)

            stack.enter_context(patch.object(execution_statistics, "_fight_elevation_delta", elevation))
        native.prepare_native_upload(source, target, stage_timings=timings, fast_action_windows=True)
    print(mode, json.dumps(timings), flush=True)


def check_status(target):
    stats = json.loads(gzip.decompress((target / ARTIFACTS[1]).read_bytes()))
    coverage = stats["coverage"]
    catalog = stats["livingHistoryEvidence"]["catalogSelection"]
    unsupported = [key for key, value in coverage["capabilities"].items()
                   if value["status"] == "unsupported_version"]
    print("coverage", coverage["framing"], coverage["decoding"],
          "unsupported_version", unsupported, "catalog", catalog["mode"],
          "warnings", [w["code"] for w in stats["warnings"]], flush=True)
    if unsupported:
        print("BLOCKER: version qualification incomplete", flush=True)
    if (coverage["framing"]["status"] != "complete"
            or coverage["framing"]["unknownActionCounts"]
            or coverage["decoding"]["decodeStatusCounts"].get("failed")
            or catalog["mode"] != "BUILD_EXACT"):
        print("BLOCKER: incomplete framing, decoder failure or catalog fallback", flush=True)


def profile(source, target, large):
    """Separate probes. Never include these times in the paired speed estimates."""
    ns = Counter()
    phase = "write"

    def timed(label, function):
        def call(*args, **kwargs):
            start = perf_counter_ns()
            result = function(*args, **kwargs)
            ns[phase + "." + label] += perf_counter_ns() - start
            return result
        return call

    def iterator(label, function):
        def iterate(*args):
            step = timed(label, next)
            items = function(*args)
            while True:
                try:
                    item = step(items)
                except StopIteration:
                    return
                yield item
        return iterate

    load = events.load_analysis

    def read(*args):
        nonlocal phase
        phase = "read"
        return load(*args)

    analysis = {}
    timings = {}
    with ExitStack() as stack:
        for obj, attr, label in [
            (events, "json_bytes", "json"), (events, "load_json", "json"),
            (gzip.GzipFile, "write", "gzip"), (gzip.GzipFile, "readline", "gzip"),
            (events.StreamValidator, "consume", "validate"),
            *[(framing, name, "mgz") for name in ("action", "operation", "start", "save")],
        ]:
            stack.enter_context(patch.object(obj, attr, timed(label, getattr(obj, attr))))
        stack.enter_context(patch.object(parser, "frames", iterator("frames", parser.frames)))
        stack.enter_context(patch.object(events, "read_records", iterator("records", events.read_records)))
        stack.enter_context(patch.object(events, "load_analysis", read))
        events.extract_recorded_events(source, target, analysis_sink=analysis, stage_timings=timings)
    print("probes_ms", json.dumps({key: round(value / 1e6, 2) for key, value in ns.items()}),
          json.dumps(timings), flush=True)
    if large:
        profiler = cProfile.Profile()
        profiler.runcall(native.project_statistics_from_analysis, analysis,
                         direct_shared=True, fast_action_windows=True)
        stats = pstats.Stats(profiler)
        for key in sorted(stats.stats, key=lambda k: -stats.stats[k][2])[:12]:
            _, calls, own, cumulative, _ = stats.stats[key]
            print(Path(key[0]).name, key[1], key[2], calls, round(own, 3), round(cumulative, 3), flush=True)


def measure(name, options):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        source = root / (name + ".aoe2record")
        current = name == NAMES[0]
        source.write_bytes(subprocess.check_output(
            ["git", "cat-file", "blob", (CURRENT if current else CORPUS) + source.name], cwd=ROOT))
        with source.open("rb") as handle:
            header = parser.parse_header(handle)
        build = header["de"]["build"]
        print(name, build, header["save_version"], "header extension",
              bool(header.get("aofHeaderCompatibility")), flush=True)
        if build != (188329 if current else 185872):
            raise ValueError("Unexpected build")
        del header
        if options.profile:
            profile(source, root / "events.gz", name in NAMES[-3:])
            return
        modes = ("base", "fast", "combined", "elevation")
        for mode in modes:
            target = root / mode
            run(source, target, mode)
            if mode == "base":
                check_status(target)
            else:
                for artifact in ARTIFACTS:
                    if (target / artifact).read_bytes() != (root / "base" / artifact).read_bytes():
                        raise ValueError(f"{mode} differs in {artifact}")
                print(mode, "both byte-identical", flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    if hasattr(framing, "native_frames"):
        cli.error("Run this historical experiment at #417 (9fb1f274). For current trees use compare_native.py.")
    cli.add_argument("fixtures", nargs="*")
    if version("mgz-fast") != "1.0.0":
        cli.error("Install replay-tools/requirements.txt")
    cli.add_argument("--profile", action="store_true", help="Probe extraction and profile heavy projections")
    args = cli.parse_args()
    for fixture in args.fixtures or NAMES:
        if fixture not in NAMES:
            cli.error("Unknown fixture")
        measure(fixture, args)
