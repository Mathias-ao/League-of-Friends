"""Producer-shared statistics: exact schema-validated semantics and lossless output."""
from __future__ import annotations

from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from analysis_dataset import build_analysis_dataset
from fixture_support import export_fixture
from statistics_direct_shared import (
    VERSION, _fingerprint, edges_in_full, restore_full_statistics, to_direct_shared_statistics, measure_direct_shape,
)
from statistics_projector import project_statistics_from_analysis


class DirectSharedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        _, cls.bundle, _ = export_fixture(Path(cls.temp.name))
        cls.analysis = build_analysis_dataset(cls.bundle)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_fast_hash_matches_previous_canonical_streaming_hash(self):
        values = [
            [], {}, {"sourceEventIds": ["op-000000123", "ö", "🛡"]},
            [{"a": [1, 2, 3], "b": {"z": None, "q": 0.125}}],
            {"nested": [{"ids": [f"op-{i:09}" for i in range(1000)]}]},
        ]
        encoder = json.JSONEncoder(
            sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False,
        )
        for value in values:
            expected = "".join(encoder.iterencode(value)).encode("utf-8")
            self.assertEqual(_fingerprint(value), (sha256(expected).hexdigest(), len(expected)))

    def test_controlled_replay_matches_every_full_statistic(self):
        original = project_statistics_from_analysis(self.analysis)
        direct = project_statistics_from_analysis(self.analysis, direct_shared=True)
        self.assertEqual(direct["sharedEpisodeDelivery"]["version"], VERSION)
        self.assertEqual(direct["pairSocialEvidence"], original["pairSocialEvidence"])
        self.assertEqual(direct["matchFacts"], original["matchFacts"])
        self.assertEqual(
            [p["military"]["engagements"]["skirmishes"] for p in direct["participants"]],
            [p["military"]["engagements"]["skirmishes"] for p in original["participants"]],
        )
        self.assertTrue(all("engagementEvidence" not in p["military"]["engagements"]
                            for p in direct["participants"]))
        # Verify JSON round trip as well as in-memory dict identity.
        on_disk_equivalent = json.loads(json.dumps(direct, sort_keys=True))
        self.assertEqual(restore_full_statistics(on_disk_equivalent), original)

    def test_indexed_skirmish_and_engagement_paths_preserve_complete_statistics(self):
        original = project_statistics_from_analysis(self.analysis)
        indexed = project_statistics_from_analysis(self.analysis, fast_action_windows=True)
        self.assertEqual(indexed, original)
        packed = project_statistics_from_analysis(
            self.analysis, direct_shared=True, fast_action_windows=True,
        )
        self.assertEqual(restore_full_statistics(json.loads(json.dumps(packed))), original)

    def test_interns_related_battle_and_skirmish_evidence_without_losing_player_facts(self):
        huge = [f"op-{i:07}" for i in range(300)]
        skirmish = {"skirmishId": "s1", "sourceEventIds": huge,
                    "participantPlayerIds": [1, 2],
                    "directedInteractionEdges": [{"fromPlayerId": 1,
                                                  "toPlayerId": 2, "sourceEventIds": huge}]}
        battle = {"battleId": "b1", "sourceEventIds": huge,
                  "participantPlayerIds": [1, 2],
                  "directedInteractionEdges": [{"fromPlayerId": 1,
                                                "toPlayerId": 2, "sourceEventIds": huge}]}
        producer = {
            "skirmishes": [skirmish], "battles": [battle],
            "reinforcements": [], "defensiveAssists": [], "cooperativeAttacks": [],
        }
        src = {
            "participants": [
                {"playerId": p, "replaySlot": p, "military": {"engagements": {
                    "skirmishes": 1, "battlesFought": 1,
                    "engagementEvidence": {
                        "skirmishes": [skirmish], "battles": [battle],
                        "greatBattles": [battle], "defensiveAssistsGiven": [],
                    },
                }}} for p in (1, 2)
            ],
            "pairSocialEvidence": {"observations": [{"sourceEventId": "op-0000001"}]},
            "matchFacts": {"durationMs": 100},
        }
        original = deepcopy(src)
        direct = to_direct_shared_statistics(src, producer)
        self.assertEqual(restore_full_statistics(direct), original)
        sizes = measure_direct_shape(direct)
        self.assertEqual(sizes["uniqueEpisodes"], 2)
        self.assertEqual(sizes["playerReferences"], 6)
        self.assertLess(sizes["sharedEvidenceFields"], 4)
        self.assertEqual(original["participants"][0]["military"]["engagements"]["engagementEvidence"]["battles"][0], battle)

    def test_interaction_edges_are_stored_once_and_restore_every_value(self):
        def seen(command, action="MOVE", other=None, target=None, controller=None):
            return {"commandType": action, "controllerEvidence": controller, "counterpartSourceEventId": other,
                    "method": "targeted" if target else "overlap", "moment": {"atMs": command * 10, "operationOrdinal": command},
                    "sourceEventId": f"op-{command}", "targetInstanceId": target}
        rows = [seen(1, other=f"op-{n}") for n in range(2, 40)]
        rows += [seen(2, "ORDER", target=7, controller={"basis": "selected", "moment": {"atMs": 5, "operationOrdinal": None}}),
                 seen(1, other="op-2"), seen(3, None)]
        edges = [{"fromPlayerId": 1, "toPlayerId": 2, "observations": rows}, {"fromPlayerId": 2, "toPlayerId": 1, "observations": rows[::-1]}]
        episodes = {"skirmishes": [{"directedInteractionEdges": edges}], "battles": [{"directedInteractionEdges": edges[:1]}],
                    "reinforcements": [], "defensiveAssists": [], "cooperativeAttacks": []}
        source = {"participants": [{"playerId": 1, "replaySlot": 1, "military": {"engagements": {"engagementEvidence": {"skirmishes": [], "battles": []}}}}]}
        original = json.dumps(episodes)
        direct = json.loads(json.dumps(to_direct_shared_statistics(source, episodes)))
        self.assertEqual(json.dumps(episodes), original)
        layer = direct["sharedEpisodeDelivery"]
        self.assertEqual(len(layer["interactionEdgeTable"]["edges"]), 2)
        self.assertLess(len(json.dumps(direct)), len(original) / 3)
        full = edges_in_full(direct)["sharedEpisodeDelivery"]
        for name in ("skirmishes", "battles"):
            digest = full["producerGroups"][name][0]["shared"]["directedInteractionEdges"]
            self.assertEqual(json.dumps(full["sharedEvidence"][digest]), json.dumps(episodes[name][0]["directedInteractionEdges"]))
            self.assertEqual(_fingerprint(full["sharedEvidence"][digest])[0], digest)
        self.assertIs(edges_in_full({"sharedEpisodeDelivery": full})["sharedEpisodeDelivery"], full)  # An earlier file.
        rows[0]["added"] = 1  # A fact the table has no place for is refused, never dropped.
        with self.assertRaisesRegex(ValueError, "Unknown interaction observation"):
            to_direct_shared_statistics({"participants": []}, episodes)

    def test_fails_closed_on_missing_shared_evidence_and_player_rebinding(self):
        huge = [f"op-{i:06}" for i in range(200)]
        episode = {"skirmishId": "s1", "sourceEventIds": huge}
        producer = {"skirmishes": [episode], "battles": [],
                    "reinforcements": [], "defensiveAssists": [], "cooperativeAttacks": []}
        source = {"participants": [{"playerId": 1, "replaySlot": 1,
                  "military": {"engagements": {"engagementEvidence": {
                      "skirmishes": [episode]}}}}]}
        direct = to_direct_shared_statistics(source, producer)
        bad = deepcopy(direct)
        bad["sharedEpisodeDelivery"]["sharedEvidence"].clear()
        with self.assertRaises(ValueError):
            restore_full_statistics(bad)
        bad = deepcopy(direct)
        bad["sharedEpisodeDelivery"]["playerRefs"][0]["playerId"] = 2
        with self.assertRaises(ValueError):
            restore_full_statistics(bad)


if __name__ == "__main__":
    unittest.main()
