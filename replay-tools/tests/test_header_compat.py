"""Real-format header regressions; no diplomacy-effect or game-outcome claims."""
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from helpers.recordings import lowelo, recordings_root, PINS
from mgz.fast import header as upstream
from canonical_io import semantic_diff
from header_compat import parse, parse_scenario_68_9, SectionReader
from parse_replay import json_safe, extract_players, build_settings


class HeaderCompatibilityTests(unittest.TestCase):
    def new_fixture(self):
        path = recordings_root() / PINS["FFA"][0]
        if not path.is_file():
            self.fail('New owner-supplied FFA fixture not present')
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), PINS["FFA"][1])
        return path

    def test_68_9_custom_scenario_players_settings_and_body_boundary(self):
        with self.new_fixture().open('rb') as stream:
            header = parse(stream)
            self.assertEqual(stream.tell(), 1732168)
        players = extract_players(header, [])
        self.assertEqual(header['save_version'], 68.9)
        self.assertEqual(header['de']['build'], 188329)
        self.assertEqual(len(players), 8)
        roster = json.dumps([p["name"] for p in players]).encode()
        self.assertEqual(hashlib.sha256(roster).hexdigest(),
                         "b63d2910edd8a630c17de5e687e2f6f6423ffe975b369223f9b6a491a459b91f")
        self.assertEqual(header['map']['dimension'], 240)
        self.assertEqual(header['scenario']['map_id'], 13)
        triggers = repr(header["scenario"]["trigger_names"]).encode()
        self.assertEqual(hashlib.sha256(triggers).hexdigest(),
                         "cc2f7733d5796c709770b93a4e52ed573129b7126b720a851904ce58164b7946")
        settings = build_settings(header, players)
        self.assertIs(settings['lockTeams'], False)
        self.assertIsNone(settings['seed'])
        self.assertIsNone(settings['revealMapId'])
        self.assertEqual(header['lobby'], {})

    def test_existing_headers_and_body_offsets_are_identical(self):
        paths = sorted(lowelo().glob("[1234]v*.aoe2record"))
        self.assertEqual(len(paths), 9)
        for path in paths:
            with self.subTest(recording=path.name):
                with path.open('rb') as stream:
                    repaired, repaired_offset = parse(stream), stream.tell()
                # The one addition to the pinned decoder's reading. Every genuine player has none.
                self.assertEqual({row["percent"] for row in repaired.pop("aofHandicaps")}, {100})
                with path.open('rb') as stream:
                    original, original_offset = upstream.parse(stream), stream.tell()
                self.assertEqual(repaired_offset, original_offset)
                self.assertEqual(len(semantic_diff(json_safe(original), json_safe(repaired))), 0)

    def test_missing_trigger_anchor_fails_instead_of_guessing(self):
        with self.new_fixture().open('rb') as stream:
            header = upstream.decompress(stream)
            version, _, save, _ = upstream.parse_version(header, stream)
            upstream.parse_de(header, version, save)
            upstream.parse_hd(header, version, save)
            _, count = upstream.parse_metadata(header, save)
            upstream.parse_map(header, version, save)
            upstream.parse_players(header, count, version, save)
            start = header.tell()
            raw = header.getvalue()
        anchor = struct.pack('<d', 5.0)
        self.assertEqual(raw[start:].count(anchor), 1)
        mutated = io.BytesIO(raw[:start] + raw[start:].replace(anchor, struct.pack('<d', 4.5)))
        mutated.seek(start)
        with self.assertRaisesRegex(RuntimeError, 'anchor missing or ambiguous'):
            parse_scenario_68_9(mutated)

    def test_truncated_length_prefixed_fields_are_rejected(self):
        with self.assertRaisesRegex(RuntimeError, 'exceeds retained header'):
            SectionReader(io.BytesIO(struct.pack('<I', 100) + b'x')).string()


if __name__ == '__main__':
    unittest.main()
