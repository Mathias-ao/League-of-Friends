"""Unit lists as the game wrote them, repeated selections, handicaps and tribute fees."""
import io
import itertools
from pathlib import Path
import struct
import sys
import tempfile
import unittest
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from canonical_stream import ExactReader, command_layout, native_frames
from header_compat import parse
from helpers.recordings import lowelo, recordings_root
from match_facts import game_conditions
import parse_replay
from recorded_events_stream import extract_recorded_events
from unit_selections import named_units, resolve_selections


def stored(name, units, lead=0):
    """The unit list as the pinned decoder reads it: two bytes early, without the last two."""
    if name in ("GATHER_POINT", "SPECIAL", "UNGARRISON"):  # One byte early, without the last one.
        raw = b"\0" + struct.pack(f"<{len(units)}I", *units)
        return list(struct.unpack(f"<{len(units)}I", raw[:4 * len(units)]))
    if name not in ("MOVE", "ORDER") or not units:
        return list(units)
    raw = struct.pack(f"<H{len(units)}I", lead, *units)[:4 * len(units)]
    return list(struct.unpack(f"<{len(units)}I", raw))


ordinals = itertools.count(1)


def command(name, units, x=None, y=None, actor=1, status="complete"):
    ordinal = next(ordinals)
    return {"actorPlayerId": actor, "timestampMs": ordinal * 1000, "operationOrdinal": ordinal, "eventId": f"op-{ordinal}",
            "sourceActionName": name, "objectInstanceIds": stored(name, units, 0xFFFF if name == "ORDER" else 0),
            "position": None if x is None else {"x": x, "y": y}, "decode": {"status": status}}


def frame(code, body, player=1):
    data = struct.pack("<Bbh", code, player, len(body)) + body
    return struct.pack("<II", 1, len(data)) + data + struct.pack("<I", 0)


class SelectionTests(unittest.TestCase):
    def states(self, *events, producers=()):
        return [(list(units), state) for units, state in resolve_selections(events, set(producers), {})]

    def test_one_unit_keeps_one_identity_in_every_command(self):
        for name in ("MOVE", "ORDER", "PATROL", "GATHER_POINT", "SPECIAL", "UNGARRISON"):
            self.assertEqual(named_units(command(name, [3350, 70001, 7])), (3350, 70001, 7))
        self.assertEqual(named_units(command("UNGARRISON", [7, 0xFFFFFFFF, 0xFFFFFFFF])), (7,))
        self.assertEqual(named_units(command("MOVE", [3350, 70001]), 70001 >> 16), (3350, 70001))

    def test_repeat_takes_the_last_move_or_order_and_nothing_else(self):
        self.assertEqual(self.states(command("MOVE", [1, 2], 10, 10), command("STANCE", [9]), command("MOVE", [], 11, 11),
                                     command("ORDER", [3], 11, 11), command("MOVE", [], 12, 12),
                                     command("MOVE", [], 12, 12, actor=2))[2:],
                         [([1, 2], "repeated"), ([3], "named"), ([3], "repeated"), ([], "left_out")])

    def test_a_repeat_that_fits_other_units_better_is_left_out(self):
        first, other = command("MOVE", [1], 10, 10), command("PATROL", [2], 100, 100)
        self.assertEqual(self.states(first, other, command("MOVE", [], 95, 95))[-1], ([], "left_out"))
        self.assertEqual(self.states(first, other, command("MOVE", [], 15, 15))[-1], ([1], "repeated"))
        # A selected building never explains an order to move.
        self.assertEqual(self.states(first, command("UNGARRISON", [2], 100, 100), command("MOVE", [], 95, 95),
                                     producers=[2])[-1], ([1], "repeated"))

    def test_an_unread_command_breaks_the_chain(self):
        self.assertEqual(self.states(command("MOVE", [1], 10, 10), command("MOVE", [], 10, 10, status="failed"),
                                     command("MOVE", [], 10, 10))[-1], ([], "left_out"))

    def test_only_a_non_zero_dropped_half_and_the_fee_are_stored(self):
        def move(units):
            return frame(3, struct.pack("<iffh6x", -1, 1.0, 2.0, len(units)) + struct.pack(f"<{len(units)}I", *units))
        self.assertNotIn("lastSelectedIdHighRaw", command_layout(move([5, 65535]), "MOVE"))
        self.assertEqual(command_layout(move([5, 65536]), "MOVE")["lastSelectedIdHighRaw"], 1)
        tribute = frame(196, struct.pack("<8f", 0, 500, 0, 0, .3, .3, .3, .3) + b"\1\0\0\0\3\0\2\0\2")
        self.assertEqual([round(v, 4) for v in command_layout(tribute, "DE_TRIBUTE")["tributeFeeRatesRaw"]], [.3] * 4)

    def test_genuine_unit_lists_equal_the_source_bytes(self):
        # The second one has units numbered above 65535.
        for path in (lowelo() / "2v2_arena_elo500-800.aoe2record", recordings_root() / "current-188329/4v4_188329.aoe2record"):
            analysis = {}
            with tempfile.TemporaryDirectory() as folder:
                extract_recorded_events(path, Path(folder) / "events.gz", analysis_sink=analysis)
            events = {event["operationOrdinal"]: event for event in analysis["actionEvents"]}
            checked = repeats = 0
            with path.open("rb") as source:
                parse_replay.parse_header(source)
                parse_replay.meta(ExactReader(source, path.stat().st_size))
                for ordinal, (kind, _, _, _, raw, _) in enumerate(native_frames(source, path.stat().st_size)):
                    if kind != "ACTION" or raw[8] not in (0, 3):
                        continue
                    count, = struct.unpack_from("<h", raw, 24)
                    self.assertTrue(count > 0 or count == -1)
                    units = struct.unpack_from(f"<{max(count, 0)}I", raw, 32)
                    event = events[ordinal]
                    self.assertEqual(named_units(event, analysis["lastUnitHigh"].get(event["eventId"], 0)), units)
                    checked, repeats = checked + 1, repeats + (count == -1)
            self.assertGreater(repeats, 100)
            self.assertGreater(checked, repeats)
            self.assertEqual(bool(analysis["lastUnitHigh"]), "4v4" in path.name)


class HandicapTests(unittest.TestCase):
    source = property(lambda self: lowelo() / "2v2_arena_elo500-800.aoe2record")

    def read(self, change):
        """Change the genuine header's lobby bytes in memory."""
        data = self.source.read_bytes()
        length, chapter = struct.unpack("<II", data[:8])
        header = bytearray(zlib.decompress(data[8:length], -15))
        rows = [at for at in range(100_000) if header[at:at + 8] == b"\xff\xff\xff\xff\x64\0\0\0"]
        change(header, rows)
        packer = zlib.compressobj(wbits=-15)
        packed = packer.compress(bytes(header)) + packer.flush()
        changed = parse(io.BytesIO(struct.pack("<II", len(packed) + 8, chapter) + packed + data[length:]))
        return {row["replaySlot"]: row["handicapPercent"]["value"] for row in game_conditions(changed)["players"]}

    def test_one_player_with_a_handicap(self):
        def change(header, rows):
            self.assertEqual(len(rows), 8)
            header[rows[0] + 4] = 110
        values = self.read(change)
        self.assertEqual(sorted(values.values()), [100, 100, 100, 110])

    def test_an_impossible_percentage_is_unread_not_ordinary(self):
        def change(header, rows):
            header[rows[0] + 4] = 7
        self.assertEqual(list(self.read(change).values()).count(None), 1)

    def test_without_the_lobby_rows_nothing_is_claimed(self):
        with self.source.open("rb") as stream:
            header = parse(stream)
        del header["aofHandicaps"]
        self.assertEqual({row["handicapPercent"]["value"] for row in game_conditions(header)["players"]}, {None})


if __name__ == "__main__":
    unittest.main()
