"""Launch build policy for both upload transports, independent of evidence qualification."""
import io
import json
import math
from pathlib import Path
import re
import struct
import zlib

from mgz.fast.header import parse_version
from mgz.util import Version

from parse_replay import preflight_source

APPROVED = frozenset(
    (row["saveVersion"], row["gameBuild"])
    for row in json.loads(Path(__file__).with_name("supported-builds.json").read_bytes())["supportedBuilds"]
)


class UnsupportedRecordingVersion(Exception):
    """The original must be retained for later processing."""


def _unknown_de_label(prefix: bytes) -> bool:
    """Check the DE prefix independently when mgz cannot name the edition."""
    if len(prefix) < 32 or not re.fullmatch(rb"VER (?:[0-9]\.[0-9A-Z]|[0-9]{2}\.)\x00", prefix[:8]):
        return False
    save, = struct.unpack_from("<f", prefix, 8)
    offset = 12
    if save == -1:
        encoded, = struct.unpack_from("<I", prefix, offset)
        save = 37.0 if encoded == 37 else encoded / 65536
        offset += 4
    build, = struct.unpack_from("<I", prefix, offset)
    return math.isfinite(save) and save >= 25.22 and build > 0


class UnsupportedGameSettings(Exception):
    """Retain the recording without publishing derived evidence."""


def require_current(path: Path) -> None:
    require_version(path)
    from header_compat import parse
    from match_facts import game_conditions
    with path.open("rb") as stream:
        conditions = game_conditions(parse(stream))
    if any(conditions[key]["value"] is True for key in ("customScenario", "moddedMap", "dataMod", "cheats")):
        raise UnsupportedGameSettings


def require_version(path: Path) -> None:
    # Identify the version before touching version-dependent scenario/lobby
    # layouts. The preflight bounds inflation and verifies the entire deflate.
    try:
        preflight_source(path)
        with path.open("rb") as source:
            length, _ = struct.unpack("<II", source.read(8))
            prefix = zlib.decompressobj(-15).decompress(source.read(length - 8), 32)
            header = io.BytesIO(prefix)
            # Require both the log word and following body data even when the
            # decoder cannot classify the edition. Never infer from error text.
            if path.stat().st_size < length + 8:
                raise ValueError("Missing log or body")
            try:
                version, _, save, _ = parse_version(header, source)
            except ValueError as error:
                if _unknown_de_label(prefix):
                    raise UnsupportedRecordingVersion from error
                raise
            if not math.isfinite(save) or save <= 0:
                raise ValueError("Missing save version")
            # Recognized earlier formats have no DE build field. Do not
            # interpret their next four bytes as a current build number.
            if version is not Version.DE or save < 25.22:
                raise UnsupportedRecordingVersion
            build, = struct.unpack("<I", header.read(4))
            if not build:
                raise ValueError("Missing build")
    except (EOFError, RuntimeError, ValueError, struct.error, zlib.error) as error:
        raise ValueError("Invalid DE recording header") from error
    if (save, build) not in APPROVED:
        raise UnsupportedRecordingVersion
