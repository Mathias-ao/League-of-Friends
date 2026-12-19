"""Launch build policy for both upload transports, independent of evidence qualification."""
import io
import math
from pathlib import Path
import struct
import zlib

from mgz.fast.header import parse_version
from mgz.util import Version

from parse_replay import preflight_source

APPROVED = (68.9, 188329)


class UnsupportedRecordingVersion(Exception):
    """The original must be retained for later processing."""


def require_current(path: Path) -> None:
    # Identify the version before touching version-dependent scenario/lobby
    # layouts. The preflight bounds inflation and verifies the entire deflate.
    try:
        preflight_source(path)
        with path.open("rb") as source:
            length, _ = struct.unpack("<II", source.read(8))
            prefix = zlib.decompressobj(-15).decompress(source.read(length - 8), 32)
            header = io.BytesIO(prefix)
            version, _, save, _ = parse_version(header, source)
            if not math.isfinite(save) or save <= 0 or not source.read(1):
                raise ValueError("Missing save version or body")
            # Recognized earlier formats have no DE build field. Do not
            # interpret their next four bytes as a current build number.
            if version is not Version.DE or save < 25.22:
                raise UnsupportedRecordingVersion
            build, = struct.unpack("<I", header.read(4))
            if not build:
                raise ValueError("Missing build")
    except (EOFError, RuntimeError, ValueError, struct.error, zlib.error) as error:
        raise ValueError("Invalid DE recording header") from error
    if (save, build) != APPROVED:
        raise UnsupportedRecordingVersion
