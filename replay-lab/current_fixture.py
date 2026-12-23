"""Resolve a 1-based current-188329 manifest index for local acceptance.

Paths and participant metadata go only to a child process or a private
temporary directory. Never print the roster or a source path in job logs.
"""
import json
import os
from hashlib import sha256
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "replay-tools"))
from header_compat import parse
from recording_version import require_version


def prepare(index, directory):
    root = Path(os.environ.get("AOF_RECORDINGS_DIR", ".aof-recordings"))
    files = json.loads((root / "MANIFEST.json").read_bytes())["files"]
    current = [f for f in files if f["path"].startswith("current-188329/")
               and f["path"].endswith(".aoe2record")]
    folder = "current-188329/"
    if index == 16:
        folder = "current-188329-lowelo/"
        entry, = [f for f in files if f["path"] == folder + "2v2_arena_elo500-800.aoe2record"]
        assert entry["sha256"] == "dc9b46e42b1ad9d2422552ebf5640ba6dde5ee1fa3ff9e99ea7f13003d099f1c"
    else:
        assert 1 <= index <= len(current)
        entry = current[index - 1]
    source = root / entry["path"]
    require_version(source)
    raw = source.read_bytes()
    assert len(raw) == entry["bytes"] and sha256(raw).hexdigest() == entry["sha256"]
    with source.open("rb") as stream:
        header = parse(stream)
    assert (header["de"]["build"], header["save_version"]) == (188329, 68.9)
    reports = [f for f in files if f["path"].startswith(folder + "townbell/")
               and source.stem in f["path"]]
    if reports:
        report, = reports
        data = (root / report["path"]).read_bytes()
        assert sha256(data).hexdigest() == report["sha256"]
        meta = json.loads(data)["meta"]
        assert (meta["game_build"], meta["save_version"]) == (188329, 68.9)
    else:
        assert index in (4, 5, 14, 15)
        # No independent report. Take only the participant bindings from
        # the DE header and never supply a winner or infer an alliance.
        players = [{"number": p["number"], "name": p["name"].decode("utf-8")}
                   for p in header["de"]["players"]]
        assert sorted(p["number"] for p in players) == list(range(1, 9))
        meta = {"players": players}
        print("No TownBell comparison for FFA", index)
    directory.mkdir(exist_ok=True, parents=True)
    target = directory / str(index)
    target.with_suffix(".aoe2record").write_bytes(raw)
    target.with_suffix(".json").write_text(json.dumps({
        "sha256": entry["sha256"], "townbell": bool(reports), "meta": meta,
    }), encoding="utf-8")
    print("Verified current recording", index, entry["sha256"])


if __name__ == "__main__":
    for number in sys.argv[2:]:
        prepare(int(number), Path(sys.argv[1]))
