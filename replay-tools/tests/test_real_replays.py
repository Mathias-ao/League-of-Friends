"""Full, hash-pinned current FFA regressions. Neither source proves a stance change."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from canonical_io import read_json, semantic_diff, sha256
from helpers.conformance import semantic_snapshot
from helpers.recordings import recordings_root
from helpers.statistics_corpus import summarize
from parse_replay import build_payload
from statistics_projector import project_statistics

GOLDENS = Path(__file__).with_name("goldens")


class RealReplayTests(unittest.TestCase):
    def check_ffa(self, index, digest):
        root = recordings_root()
        current = [row for row in read_json(root / "MANIFEST.json")["files"]
                   if row["path"].startswith("current-188329/") and row["path"].endswith(".aoe2record")]
        row = current[index - 1]
        self.assertEqual(row["sha256"], digest)
        source = root / row["path"]
        self.assertEqual(sha256(source), digest)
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

    def test_eight_player_ffa(self):
        self.check_ffa(4, "085565a380d8d23eb3f80dcc277eb26008c3b9b9b95f5e6078b150b609dc7628")

    def test_ffa_without_directed_commands(self):
        self.check_ffa(5, "b15332cf74fc1839b75b93660eb0c3cbd5c1b7fcc4bd333cfee139372d5203fe")


if __name__ == "__main__":
    unittest.main()
