"""Run native ingestion and independent reconstruction twice per current original."""
import hashlib
from pathlib import Path
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from header_compat import parse
from helpers.recordings import recordings_root
from helpers.verify_native_package import verify
from native_ingestion import prepare_native_upload


def run(source):
    with tempfile.TemporaryDirectory() as temp:
        package = Path(temp) / "native"
        start = time.perf_counter()
        prepare_native_upload(source, package)
        elapsed = time.perf_counter() - start
        verify(package, source)
        hashes = {}
        for path in package.iterdir():
            with path.open("rb") as stream:
                hashes[path.name] = hashlib.file_digest(stream, "sha256").hexdigest()
        return hashes, elapsed


def main():
    sources = sorted((recordings_root() / "current-188329").glob("*.aoe2record"))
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
