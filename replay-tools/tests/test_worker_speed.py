"""Release boundary checks against current and synthetic inputs."""
import ast
import base64
import io
import json
from pathlib import Path
import struct
import sys
import unittest
import zlib
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
from helpers.recordings import lowelo, recordings_root
import canonical_stream
from canonical_io import strict_decoder
from upload_worker import Handler


class ReleaseTests(unittest.TestCase):
    def test_worker_does_not_import_unfingerprinted_helpers(self):
        names = {p.stem for p in (TOOLS / "helpers").glob("*.py")} | {"helpers"}
        for path in TOOLS.glob("*.py"):
            for node in ast.walk(ast.parse(path.read_bytes())):
                if isinstance(node, ast.Import):
                    imports = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom):
                    imports = [node.module or ""]
                else:
                    continue
                for name in imports:
                    self.assertNotIn(name.split(".")[0], names, path.name)

    def test_played_settings(self):
        from header_compat import parse
        from match_facts import compact_header
        from parse_replay import json_safe

        def conditions(path):
            with path.open("rb") as stream:
                header = parse(stream)
            c = compact_header(header)["gameConditions"]
            self.assertEqual(c, compact_header(json_safe(header))["gameConditions"])
            self.assertEqual(c["version"], 1)
            self.assertTrue(all(fact["source"] for key, fact in c.items() if key not in ("players", "version")))
            self.assertFalse(any(k in json.dumps(c) for k in ("trigger_names", "displayName", "bytesBase64")))
            return c

        for size in range(1, 5):
            self.assertTrue(list(lowelo().glob(f"{size}v{size}_*.aoe2record")))
            for path in lowelo().glob(f"{size}v{size}_*.aoe2record"):
                c = conditions(path)
                self.assertEqual(len(c["players"]), size * 2)
                self.assertEqual([c[key]["value"] for key in ("startingAge", "endingAge", "resources",
                                 "population", "treaty")], [0, 3, 0, 200, 0])
                expected = 1 if path.name == "2v2_blackforrest_elo400-800.aoe2record" else 0
                self.assertEqual(c["visibility"]["value"], expected, path.stem)
                for key in ("customScenario", "dataMod", "cheats", "empireWars", "suddenDeath",
                            "turbo", "allTechnologies"):
                    self.assertIs(c[key]["value"], False)
                name = path.name.split("_")[1]
                self.assertEqual(c["mapId"]["value"], {"arabia": 9, "blackforrest": 12, "arena": 29,
                                                       "arabiandesert": 216}[name])
                self.assertIs(c["moddedMap"]["value"], False)
                for player in c["players"]:
                    # Arena's starting walls and gates are a normal start.
                    self.assertEqual(player["militaryBuildings"]["value"], 0)
                    self.assertEqual(player["townCenters"]["value"], 1)
                    self.assertEqual(player["villagers"]["value"], player["usualVillagers"]["value"])
        root = recordings_root()
        later = list((root / "current-188329-settings").glob("*.aoe2record"))
        self.assertEqual(len(later), 2)
        for path in later + [root / "current-188329/4v4_188329.aoe2record"]:
            c = conditions(path)
            self.assertEqual(c["startingAge"]["value"], int(path in later))
            self.assertEqual(len(c["players"]), 8)
            # The Feudal starts in later include a Barracks. Michi's Dark Age start has none.
            self.assertTrue(all(p["militaryBuildings"]["value"] == int(path in later) for p in c["players"]))
            self.assertTrue(all(p["villagers"]["value"] > p["usualVillagers"]["value"] for p in c["players"]))
        scenarios = list((root / "current-188329").glob("FFA*.aoe2record"))
        self.assertEqual(len(scenarios), 4)
        for path in scenarios:
            self.assertIs(conditions(path)["customScenario"]["value"], True)
            for route in ("/process", "/process-native-v1"):
                self.assertEqual(self.request(route, path.read_bytes()), [(422, {"code": "UNSUPPORTED_GAME_SETTINGS"})])

    def test_unusual_starts_and_modded_maps_synthetic(self):
        from match_facts import game_conditions

        def start(ids, **de):
            return game_conditions({"de": {"rms_mod_id": None, "rms_map_id": 33, **de},
                                    "players": [{"number": 1, "objects": ids and [{"object_id": i} for i in ids]}]})
        villagers = [83, 293, 83]
        for ids, towns, military in (
                (villagers, 0, 0), ([109, 618, *villagers], 1, 0), ([109, 109, *villagers], 2, 0),
                ([109, 117, 64, 72, 598, 45, *villagers], 1, 0), ([109, 82, 79, 12, *villagers], 1, 3),
                ([890, *villagers], None, 0), ([621, *villagers], None, 0), (None, None, None)):
            player, = start(ids)["players"]
            self.assertEqual((player["townCenters"]["value"], player["militaryBuildings"]["value"]),
                             (towns, military), ids)
        for value, expected in ((None, False), ("12345", True), ("0", None), ("", None)):
            self.assertIs(start(villagers, rms_mod_id=value)["moddedMap"]["value"], expected)
        self.assertIsNone(game_conditions({"de": {}})["moddedMap"]["value"])
        self.assertIsNone(game_conditions({})["mapId"]["value"])

    def test_map_visibility_from_instructions(self):
        from header_compat import parse
        from match_facts import game_conditions
        for name, expected in (("2v2_blackforrest_elo400-800", 1), ("1v1_arabia_elo900", 0)):
            with (lowelo() / (name + ".aoe2record")).open("rb") as stream:
                header = parse(stream)
            self.assertEqual(header["lobby"]["reveal_map_id"], 0)
            self.assertEqual(game_conditions(header)["visibility"],
                             {"value": expected, "source": "scenario.instructions.visibility"})
        for text in ("Unknown label: Normal", "Map Visibility: Unknown",
                     "Map Visibility: Normal\nMap Visibility: Explored"):
            header = {"lobby": {"reveal_map_id": 0}, "scenario": {"instructions": text}}
            self.assertIsNone(game_conditions(header)["visibility"]["value"])

    def test_unreadable_and_forbidden_settings(self):
        from match_facts import game_conditions
        c = game_conditions({"scenario": {"instructions": b"unknown: No"}})
        for key in ("customScenario", "dataMod", "cheats", "empireWars", "suddenDeath", "population", "visibility"):
            self.assertIsNone(c[key]["value"])
        data = (lowelo() / "1v1_arena_elo900.aoe2record").read_bytes()
        for de in ({"mod": "private"}, {"cheats": True}, {"rms_mod_id": "12345"}):
            with patch("header_compat.parse", return_value={"de": de}):
                self.assertEqual(self.request("/process-native-v1", data), [(422, {"code": "UNSUPPORTED_GAME_SETTINGS"})])

    def test_unsupported_build_and_save_held_on_both_routes(self):
        source = lowelo() / "1v1_arena_elo900.aoe2record"
        original = source.read_bytes()
        length, = struct.unpack_from("<I", original)
        header = zlib.decompress(original[8:length], -15)
        self.assertEqual(struct.unpack_from("<f", header, 8), (-1.0,))
        self.assertEqual(struct.unpack_from("<I", header, 16), (188329,))
        for offset, value in ((16, 188330), (12, 69 * 65536)):
            mutated = bytearray(header)
            struct.pack_into("<I", mutated, offset, value)
            packed = zlib.compress(mutated, wbits=-15)
            sample = struct.pack("<I", len(packed) + 8) + original[4:8] + packed + original[length:]
            for route in ("/process", "/process-native-v1"):
                with self.subTest(offset=offset, route=route):
                    self.assertEqual(self.request(route, sample),
                                     [(422, {"code": "UNSUPPORTED_RECORDING_VERSION"})])
                    self.assertEqual(self.request(route, sample[:16])[0][0], 400)
        self.assertEqual(source.read_bytes(), original)

    def test_unrecognized_edition_requires_intact_version_fields_and_body(self):
        # Synthetic version-boundary tests only. Never feed these to qualification.
        data = (lowelo() / "1v1_arena_elo900.aoe2record").read_bytes()
        length, = struct.unpack_from("<I", data)
        header = zlib.decompress(data[8:length], -15)

        def sample(label, fields=header[8:], body=data[length:]):
            encoder = zlib.compressobj(wbits=-15)
            packed = encoder.compress(label + fields) + encoder.flush()
            return struct.pack("<I", len(packed) + 8) + data[4:8] + packed + body

        for route in ("/process", "/process-native-v1"):
            for label in (b"VER 9.G\x00", b"VER 10.\x00"):
                self.assertEqual(self.request(route, sample(label)),
                                 [(422, {"code": "UNSUPPORTED_RECORDING_VERSION"})])
                for corrupt in (sample(label, body=b""), sample(label, fields=header[8:12]),
                                sample(label, fields=bytes(24)), sample(b"garbage\x00")):
                    self.assertEqual(self.request(route, corrupt)[0][0], 400)

    @staticmethod
    def request(route, data):
        body = json.dumps({"fileName": "input.aoe2record",
                           "replayBase64": base64.b64encode(data).decode()}).encode()
        handler = Handler.__new__(Handler)
        handler.path = route
        handler.headers = {"authorization": "Bearer test", "content-length": str(len(body))}
        handler.rfile = io.BytesIO(body)
        replies = []
        handler._json = lambda status, result: replies.append((status, result))
        with patch.dict("os.environ", {"AOF_REPLAY_WORKER_AUTH_TOKEN": "test",
                                       "AOF_EXPERIMENTAL_NATIVE_REPLAY_ENDPOINT": "1"}, clear=True):
            handler.do_POST()
        return replies

    def test_native_framing_keeps_offsets_and_unframed_tails(self):
        data = struct.pack("<IIIffI", 2, 14, 3, 3.0, 4.0, 15)
        for suffix in (b"", bytes(32), struct.pack("<III", 2, 2, 0), b"x" * 9):
            for i in range(len(data) + 1):
                block = b"abc" + data[:i] + suffix
                def read(decoder):
                    stream = io.BytesIO(block)
                    stream.seek(3)
                    return list(decoder(stream, len(block)))
                self.assertEqual(read(canonical_stream.native_frames), read(canonical_stream.frames))

    def test_strict_decoder_reuse(self):
        decoder = strict_decoder()
        for row in ('{"key":1,"key":2}', 'NaN', 'Infinity', '-Infinity', '[] []'):
            with self.assertRaises(ValueError):
                decoder.decode(row)
            self.assertEqual(decoder.decode('{"key":3}'), {"key": 3})
