"""Audit 68.9/188329 command evidence locally. No original or package is published.

python replay-lab/verify_188329.py (uses the pinned private manifest)

Uses canonical framing only for operation boundaries. Read the fields under
test directly from source bytes and compare the entire ordered observations
with the independently verified Recorded Events projection. Never infer
completion or effective alliances.
Only DE_QUEUE (129) has positive queue evidence. Other variants fail closed.
"""
from collections import Counter
import gzip
import json
from pathlib import Path
import struct
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "replay-tools"))
import parse_replay as parser
from canonical_io import sha256
from canonical_run import version_bundle
from canonical_stream import ExactReader, frames
from helpers.recordings import recordings_root
from native_ingestion import prepare_native_upload
from recorded_events_stream import load_analysis

DUEL = "e7e05bb7a3ad984a616af4e79abb7774b9a201975cf4f437ce0634ebed65b7ee"
TEAM = "697147d66ac2ad0419b85225f27d791a6165cade728a11e3f9366054cde58f9d"
FAMILIES = ("productionEvents", "researchEvents", "buildEvents", "diplomacyEvents")


NOMAD_A = "813c38aca8c2203609e0ab7acac559cbb4fe3ecda4c518623e4f701c67f8bcaf"
NOMAD_B = "a3b92f5be527d2f2a5611c1c352f33747cfb312a6772258c976320e0e470dd30"
# Participant count, ordered family counts and (sync ms, actor, target, raw mode).
PINS = {
    DUEL: (2, (326, 47, 197, 0), ()),
    TEAM: (6, (1769, 250, 863, 0), ()),
    NOMAD_A: (8, (2104, 404, 1054, 73), ((111526, 7, 1, 0), (1301776, 3, 6, 1), (1352010, 5, 2, 3))),
    NOMAD_B: (8, (8180, 585, 2199, 84), ((33012, 3, 1, 0), (73264, 8, 6, 3), (767762, 8, 6, 0))),
}


def commands(source, offset):
    result = {key: [] for key in FAMILIES}
    elapsed = 0
    size = source.stat().st_size
    with source.open("rb") as handle:
        handle.seek(offset)
        for ordinal, (kind, _, begin, end, raw, error) in enumerate(frames(handle, size)):
            if error or end - begin != len(raw):
                raise ValueError("Incomplete source operation")
            if kind == "SYNC":
                elapsed += struct.unpack_from("<I", raw, 4)[0]
            if kind == "ACTION" and raw[8] in (100, 112, 119):
                raise ValueError(f"Unqualified production variant {raw[8]} at operation {ordinal}")
            if kind != "ACTION" or raw[8] not in (101, 102, 103, 129):
                continue
            code, actor, length = struct.unpack_from("<Bbh", raw, 8)
            if length != len(raw) - 16:
                raise ValueError("Unrecognised DE command length")
            common = (f"op-{ordinal:09d}", actor, elapsed)
            if code == 129:
                unit, signed = struct.unpack_from("<hh", raw, 20)
                result["productionEvents"].append((*common, unit, signed))
            elif code == 101:
                tech, = struct.unpack_from("<h", raw, 18)
                result["researchEvents"].append((*common, tech))
            elif code == 102:
                x, y, building = struct.unpack_from("<ffI", raw, 16)
                result["buildEvents"].append((*common, building, x, y))
            elif struct.unpack_from("<h", raw, 12)[0] == 0:
                embedded, target, floating, mode = struct.unpack_from("<hhfb", raw, 16)
                if embedded != actor or floating != mode:
                    raise ValueError("Conflicting encoded diplomacy fields")
                result["diplomacyEvents"].append((*common, target, mode))
    return result


def check_statistics(evidence, rows):
    for family, inventory in zip(FAMILIES[:3], (
            "queueRequestsByPlayerAndUnit", "researchRequestsByPlayerAndTechnology",
            "buildingPlacementsByPlayerAndBuilding")):
        expected = Counter((actor, entity) for _, actor, _, entity, *_ in rows[family])
        actual = [(int(slot), row["entity"]["rawId"], row["commandCount"])
                  for slot, entries in evidence[inventory].items() for row in entries]
        if sorted(actual) != sorted((*key, count) for key, count in expected.items()):
            raise ValueError(f"{inventory} differs from encoded commands")
    totals = Counter()
    for _, actor, _, unit, signed in rows["productionEvents"]:
        totals[actor, unit] += max(0, signed)
    observed = {(int(slot), int(unit)): amount
                for slot, units in evidence["positiveEncodedQueueAmountsByPlayerAndRawUnit"].items()
                for unit, amount in units.items()}
    if observed != dict(totals):
        raise ValueError("Positive queue amounts differ")
    directed = {}
    for event, actor, time, target, mode in rows["diplomacyEvents"]:
        directed.setdefault(f"{actor}->{target}", []).append((event, actor, time, target, mode))
    actual = {pair: [(row["sourceEventId"], row["replaySlot"], row["atMs"],
                      row["targetReplaySlot"], row["diplomacyMode"]) for row in timeline]
              for pair, timeline in evidence["directedDiplomacyCommands"].items()}
    if actual != directed:
        raise ValueError("Directed timelines differ")


def verify(source, expected):
    players, pinned_counts, witnesses = PINS[expected]
    digest = sha256(source)
    if digest != expected:
        raise ValueError("Wrong pinned source")
    parser.preflight_source(source)
    with source.open("rb") as handle:
        header = parser.parse_header(handle)
        parser.meta(ExactReader(handle, source.stat().st_size))
        offset = handle.tell()
    if (header["save_version"], header["de"]["build"]) != (68.9, 188329):
        raise ValueError("Expected 68.9/188329")
    participants = parser.extract_players(header, [])
    if len(participants) != players:
        raise ValueError("Unexpected participant count")
    if expected == TEAM and (header["de"]["lock_teams"] is not True
                             or Counter(p["teamId"] for p in participants) != {2: 3, 3: 3}):
        raise ValueError("Expected two fixed teams of three")
    if witnesses and header["de"]["lock_teams"] is not False:
        raise ValueError("Expected an unlocked multiplayer diplomacy witness with at least three players")
    slots = {p["replaySlot"] for p in participants}
    del header
    expected_rows = commands(source, offset)
    for _, actor, _, target, _ in expected_rows["diplomacyEvents"]:
        if actor not in slots or target not in slots or actor == target:
            raise ValueError("Expected directed commands between participants")
    requests = {(ms, actor, target, mode) for _, actor, ms, target, mode in expected_rows["diplomacyEvents"]}
    if not set(witnesses).issubset(requests):
        raise ValueError("Pinned directed request missing")
    with tempfile.TemporaryDirectory() as tmp:
        package = Path(tmp) / "package"
        manifest = prepare_native_upload(source, package, fast_action_windows=True)
        analysis = load_analysis(package / "events.jsonl.gz", manifest["recordedEvents"])
        if manifest["source"]["sha256"] != digest or sha256(source) != digest:
            raise ValueError("Original changed")
        if not analysis["body"]["bodyParseComplete"]:
            raise ValueError("Incomplete event stream")
        for family, fields in zip(FAMILIES, [
                ("unitId", "signedAmount"), ("technologyId",),
                ("buildingId", "x", "y"), ("targetReplaySlot", "diplomacyMode")]):
            columns = ("sourceEventId", "replaySlot", "atMs", *fields)
            actual = [tuple(row[key] for key in columns) for row in analysis["body"][family]]
            if actual != expected_rows[family]:
                raise ValueError(f"{family} differs from encoded commands")
        with gzip.open(package / "statistics.direct.json.gz") as stream:
            stats = json.load(stream)
            check_statistics(stats["commandEvidence"], expected_rows)
            if stats["coverage"] != analysis["coverage"]:
                raise ValueError("Stored coverage differs from verified analysis")
            from compare_native import check_188329
            check_188329(stats["coverage"], "available", "de_queue_only")
        counts = {key: len(rows) for key, rows in expected_rows.items()}
        if tuple(counts.values()) != pinned_counts:
            raise ValueError("Pinned command counts changed")
        print(json.dumps({"sha256": digest, "players": players, "verified": counts,
                          "requestsMsActorTargetMode": witnesses}), flush=True)
        return counts


def main():
    decoder = version_bundle()
    if (decoder["decoderVersion"] != "1.0.0" or decoder["decoderCodeSha256"] !=
            "3ff9f2e99b5ac33f4596d364f7cf851c277215b52abba3ef138e554cbcc69e54"):
        raise SystemExit("Unreviewed decoder")
    root = recordings_root()
    rows = json.loads((root / "MANIFEST.json").read_bytes())["files"]
    total = Counter()
    for digest in PINS:
        source, = [root / row["path"] for row in rows
                   if row["path"].startswith("current-188329/") and row["sha256"] == digest]
        total.update(verify(source, digest))
    if not all(total[key] for key in FAMILIES):
        raise SystemExit("Missing positive command evidence")


if __name__ == "__main__":
    main()
