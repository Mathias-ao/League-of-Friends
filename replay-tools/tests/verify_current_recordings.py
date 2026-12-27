"""Run native ingestion and independent reconstruction twice per current original."""
import gzip
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from header_compat import parse
from helpers.recordings import recordings_root
from helpers.verify_native_package import verify
from native_ingestion import prepare_native_upload


def check_lists(statistics):
    """The lists behind the graphs agree with the numbers of the same methods."""
    for player in statistics["participants"]:
        economy, orders = player["economy"], player["mapPresence"]["mapOrders"]
        counts = economy["villagersByMinute"]["counts"]
        if len(counts) != statistics["scope"]["observedUntilMs"] // 60_000 + 1:
            raise AssertionError("Villagers by minute do not cover every full minute")
        for minute, checkpoint in ((10, "villagersBy10Minutes"), (20, "villagersBy20Minutes")):
            if len(counts) > minute and counts[minute] != economy[checkpoint]["count"]:
                raise AssertionError(f"Villagers by minute differ from the estimate at {minute}:00")
        measured = player["mapPresence"]["enemySideCommandPresence"]["status"] == "ok"
        if (orders["status"] == "ok") != measured:
            raise AssertionError("Orders on the map need the same Town Centers as the enemy side")
        if measured and orders["home"] + orders["neutral"] + orders["enemy"] != sum(cell[2] for cell in orders["cells"]):
            raise AssertionError("The places of the orders do not add up to their zones")


def run(source):
    with tempfile.TemporaryDirectory() as temp:
        package = Path(temp) / "native"
        start = time.perf_counter()
        prepare_native_upload(source, package)
        elapsed = time.perf_counter() - start
        verify(package, source)
        check_lists(json.loads(gzip.decompress((package / "statistics.direct.json.gz").read_bytes())))
        hashes = {}
        for path in package.iterdir():
            with path.open("rb") as stream:
                hashes[path.name] = hashlib.file_digest(stream, "sha256").hexdigest()
        return hashes, elapsed


def main():
    root = recordings_root()
    rows = json.loads((root / "MANIFEST.json").read_bytes())["files"]
    sources = [root / row["path"] for row in rows
               if row["path"].startswith("current-188329/") and row["path"].endswith(".aoe2record")]
    if sorted(sources) != sorted((root / "current-188329").glob("*.aoe2record")):
        raise ValueError("Current recording inventory differs from manifest")
    if not sources:
        raise FileNotFoundError("Missing current-188329 recordings. Check AOF_RECORDINGS_DIR")
    for index, source in enumerate(sources, 1):
        with source.open("rb") as stream:
            header = parse(stream)
        if (header["de"]["build"], header["save_version"]) != (188329, 68.9):
            raise ValueError(f"Unexpected version for recording {index}")
        first, a = run(source)
        second, b = run(source)
        if first != second:
            raise AssertionError(f"Non-deterministic package for recording {index}")
        print(f"Current #{index:02} verified twice, identical bytes, worker seconds {a:.3f} {b:.3f}", flush=True)


if __name__ == "__main__":
    main()
