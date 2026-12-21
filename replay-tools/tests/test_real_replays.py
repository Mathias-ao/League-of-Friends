"""Full, hash-pinned current FFA regressions. Requests never establish effective alliances."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from canonical_io import read_json, semantic_diff, sha256
from canonical_run import queue_coverage
from helpers.conformance import semantic_snapshot
from helpers.recordings import recordings_root
from helpers.statistics_corpus import summarize
from parse_replay import build_payload
from statistics_projector import project_statistics

GOLDENS = Path(__file__).with_name("goldens")


class RealReplayTests(unittest.TestCase):
    def test_188329_queue_scope(self):
        for variant in (None, "MAKE", "MULTIQUEUE", "QUEUE"):
            with self.subTest(variant=variant):
                counts = {"DE_QUEUE": 1}
                if variant:
                    counts[variant] = 1
                self.assertEqual(queue_coverage("available", {"allActionCounts": counts}, 188329, 68.9),
                                 {"scope": "de_queue_only", "completion": "not_observable",
                                  "status": "insufficient_evidence" if variant else "available"})

    def pinned_source(self, index, digest):
        root = recordings_root()
        current = [row for row in read_json(root / "MANIFEST.json")["files"]
                   if row["path"].startswith("current-188329/") and row["path"].endswith(".aoe2record")]
        row = current[index - 1]
        self.assertEqual(row["sha256"], digest)
        source = root / row["path"]
        self.assertEqual(sha256(source), digest)
        return source

    def check_ffa(self, index, digest):
        source = self.pinned_source(index, digest)
        with tempfile.TemporaryDirectory() as temporary:
            bundle = Path(temporary) / "canonical"
            build_payload(source, bundle, seal_mode="full")
            manifest = read_json(bundle / "canonical-replay.json")
            self.assertEqual(manifest["source"]["gameBuild"], 188329)
            self.assertEqual(manifest["source"]["saveVersion"], 68.9)
            self.assertEqual([p["lobbyTeamId"] for p in manifest["participants"]], [1] * 8)
            self.assertIs(manifest["match"]["settings"]["lockTeams"], True)

            coverage = read_json(bundle / "coverage-report.json")
            validation = coverage["validation"]
            self.assertEqual(coverage["framing"]["status"], "complete")
            self.assertEqual(validation["artifactIntegrity"], "verified")
            self.assertEqual(validation["schemaValidation"], "passed")
            self.assertEqual(validation["sourceSha256"], digest)
            self.assertEqual(validation["retainedByteCount"], source.stat().st_size)

            snapshot = semantic_snapshot(bundle)
            self.assertEqual(snapshot["stores"]["facts"]["recordCount"], validation["operationCount"])
            statistics = project_statistics(bundle, validate=False)
            # Zero commands in both originals. An empty timeline cannot qualify diplomacy.
            self.assertEqual(snapshot["fundamentals"]["directedDiplomacyCommandTimelines"], {})
            self.assertEqual(statistics["commandEvidence"]["directedDiplomacyCommands"], {})
            snapshot["statistics"] = summarize(f"ffa-{index}", statistics)
            snapshot["capabilities"] = coverage["capabilities"]
            expected = read_json(GOLDENS / f"ffa-188329-{index}.json")
            self.assertEqual(semantic_diff(expected, snapshot), [])
            self.assertEqual(sha256(source), digest)

    def test_nomad_diplomacy(self):
        digest = "813c38aca8c2203609e0ab7acac559cbb4fe3ecda4c518623e4f701c67f8bcaf"
        source = self.pinned_source(14, digest)
        with tempfile.TemporaryDirectory() as temporary:
            bundle = Path(temporary) / "canonical"
            build_payload(source, bundle, seal_mode="full")
            manifest = read_json(bundle / "canonical-replay.json")
            self.assertEqual(manifest["source"]["gameBuild"], 188329)
            self.assertEqual(manifest["source"]["saveVersion"], 68.9)
            self.assertEqual(len(manifest["participants"]), 8)
            self.assertIs(manifest["match"]["settings"]["lockTeams"], False)
            stats = project_statistics(bundle, validate=False)
            self.assertEqual(stats["coverage"]["capabilities"]["directedDiplomacyCommands"], {
                "status": "available", "scope": "encoded_actor_target_and_mode_only",
                "effectiveStance": "insufficient_evidence"})
            pairs = stats["commandEvidence"]["directedDiplomacyCommands"]
            rows = []
            for pair, events in pairs.items():
                previous = -1
                for event in events:
                    actor, target = event["replaySlot"], event["targetReplaySlot"]
                    self.assertEqual(pair, f"{actor}->{target}")
                    ordinal = event["operationOrdinal"]
                    self.assertGreater(ordinal, previous)
                    previous = ordinal
                    rows.append([event["atMs"], ordinal, actor, target, event["diplomacyMode"]])
            rows.sort(key=lambda row: row[1])
            self.assertEqual(len(rows), 73)
            self.assertEqual(rows[0], [111526, 9540, 7, 1, 0])
            self.assertIn([1352010, 104467, 5, 2, 3], rows)
            # Pinned from independent GAME subtype 0 frame bytes and accumulated SYNCs.
            encoded = json.dumps(rows, separators=(",", ":")).encode()
            self.assertEqual(hashlib.sha256(encoded).hexdigest(),
                             "0f244c8f50b62fe09f1bd1f52f6b90301898f6964d445cc58afffacdfc54dc2d")
            self.assertEqual(sha256(source), digest)

    def test_eight_player_ffa(self):
        self.check_ffa(4, "085565a380d8d23eb3f80dcc277eb26008c3b9b9b95f5e6078b150b609dc7628")

    def test_ffa_without_directed_commands(self):
        self.check_ffa(5, "b15332cf74fc1839b75b93660eb0c3cbd5c1b7fcc4bd333cfee139372d5203fe")


if __name__ == "__main__":
    unittest.main()
