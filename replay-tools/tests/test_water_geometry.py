"""Synthetic water geometry and terrain loader parity."""
from copy import deepcopy
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import parse_replay as parser
from analysis_dataset import build_analysis_dataset
from fixture_support import export_fixture, header as fixture_header
from recorded_events_stream import extract_recorded_events, load_analysis
from helpers.water_geometry import _stable_labels, project_water_geometry


class SyntheticWaterTests(unittest.TestCase):
    def setUp(self):
        # A tiny test-only map scope. No current recording qualifies for this geometry.
        scope = {(188329, 999, 68.9, 12): ({1}, {0}, {69}, 2)}
        self.enterContext(patch.dict("helpers.water_geometry.SCOPES", scope))
        tiles = [(0, 0)] * 144
        builds, orders, queues, fish = [], [], [], []
        for producer, x in enumerate((3, 8), 1):
            tiles[4 * 12 + x] = (1, 0)
            tiles[5 * 12 + x] = (2, 0)
            point = {"x": x + .5, "y": 5.5}
            fish.append({"eventId": f"fish-{x}", "position": {"x": x, "y": 4},
                         "payload": {"ownerPlayerId": 0, "classId": 30, "objectId": 69, "instanceId": x}})
            builds.append({"sourceEventId": f"site-{x}", "buildingId": 45, "atMs": 1, "replaySlot": 1, **point})
            orders.append({"sourceActionName": "ORDER", "targetInstanceId": producer, "actorPlayerId": 1,
                           "timestampMs": 2, "eventId": f"order-{x}", "position": point, "decode": {"status": "complete"}})
            queues.append({"commandType": "DE_QUEUE", "atMs": 3, "sourceEventId": f"queue-{x}", "replaySlot": 1,
                           "producerBuildingTypeId": 45, "unitId": 13, "signedAmount": 1, "producerObjectIds": [producer]})
        queues.append({**queues[0], "sourceEventId": "warship", "unitId": 2626, "signedAmount": 5})
        queues.append({**queues[0], "sourceEventId": "multi", "producerObjectIds": [1, 2]})
        self.data = {
            "manifest": {"match": {"settings": {"gameTypeId": 0, "mapId": 999}},
                         "initialState": {"map": {"width": 12, "height": 12, "mapId": 999}}},
            "recordingHeader": {"de": {"build": 188329, "rms_map_id": 999}, "save_version": 68.9,
                                "map": {"restore_time": 0}},
            "source": {"parserVersion": "mgz-fast/1.0.0", "replaySha256": "a" * 64, "extractionRunId": "test"},
            "canonicalVersions": {"normalizerVersion": "AOF_CANONICAL_NORMALIZER_V1_3"},
            "terrainGrid": {"width": 12, "height": 12, "tiles": tiles},
            "initialObjects": fish, "actionEvents": orders,
            "body": {"durationMs": 10, "buildEvents": builds, "productionEvents": queues},
        }

    def project(self, **changes):
        return project_water_geometry({**self.data, **changes}, through_ms=5)

    def test_separate_ponds_and_signed_requests(self):
        result = self.project()
        self.assertEqual(result["window"]["status"], "OBSERVED")
        self.assertEqual([c["knownFishLowerBound"] for c in result["geometry"]["components"]], [1, 1])
        first, second, warship, multi = result["dockRequests"]
        self.assertEqual([r["attribution"]["siteId"] for r in (first, second, warship)],
                         ["site-3", "site-8", "site-3"])
        self.assertNotEqual(first["attribution"]["componentKey"], second["attribution"]["componentKey"])
        self.assertEqual((warship["unitId"], warship["signedAmount"]), (2626, 5))
        self.assertEqual((multi["signedAmount"], multi["selectedProducerIds"]), (1, [1, 2]))
        self.assertEqual(multi["attribution"]["status"], "PENDING")
        self.assertEqual(self.project(actionEvents=[{**a, "objectInstanceIds": []}
                                                   for a in self.data["actionEvents"]]), result)

    def test_connected_water_has_two_distinct_producers(self):
        self.data["terrainGrid"]["tiles"][52:56] = [(1, 0)] * 4
        with patch.dict("helpers.water_geometry.SCOPES", {(188329, 999, 68.9, 12): ({1}, {0}, {69}, 1)}):
            result = self.project()
        self.assertEqual(len(result["geometry"]["components"]), 1)
        first, second = result["dockSites"]
        self.assertEqual(first["contact"]["componentKey"], second["contact"]["componentKey"])
        self.assertEqual([site["producerAssociation"]["producerInstanceId"] for site in (first, second)], [1, 2])

    def test_missing_and_contradictory_evidence_fails_closed(self):
        grid = self.data["terrainGrid"]
        self.assertEqual(self.project(terrainGrid={**grid, "tiles": grid["tiles"][:-1]})["geometry"]["reason"],
                         "TERRAIN_GRID_INCOMPLETE")
        self.assertEqual(self.project(economicCommandGaps={"queue": 1})["window"]["reason"],
                         "COMMAND_COVERAGE_INCOMPLETE")
        self.assertEqual(self.project(canonicalVersions={"normalizerVersion": "old"})["window"]["reason"],
                         "SOURCE_REVISION_OR_NORMALIZER_UNSUPPORTED")
        a, b = self.data["actionEvents"]
        for orders, reason in (([a], "DOCK_TARGET_JOIN_MISSING"),
                               ([a, b, {**b, "position": {"x": 1, "y": 1}}], "DOCK_TARGET_JOIN_CONTRADICTED")):
            result = self.project(actionEvents=orders)
            self.assertEqual(result["dockSites"][1]["producerAssociation"]["reason"], reason)
            self.assertEqual(result["dockRequests"][1]["attribution"]["status"], "PENDING")
        self.data["recordingHeader"]["scenario"] = {"filename": "custom"}
        result = self.project()
        self.assertEqual(result["geometry"]["reason"], "MAP_BUILD_OR_START_UNSUPPORTED")
        self.assertEqual(result["dockRequests"][2]["attribution"]["status"], "PENDING")

    def test_shore_and_diagonal_are_sensitivity_checks(self):
        self.assertIsNone(_stable_labels([1, 0, 0, 1], 2, {1}))
        self.assertIsNone(_stable_labels([1, 2, 1, 0, 0, 0], 3, {1}))
        self.assertIsNotNone(_stable_labels([1, 2, 0, 0, 0, 0], 3, {1}))


class TerrainGridLoaderTests(unittest.TestCase):
    def test_opt_in_retains_identical_tiles_and_default_analysis(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source, bundle, _ = export_fixture(root)
            output = root / "events.gz"

            def read_header(handle):
                handle.seek(8)
                return deepcopy(fixture_header())

            with patch.object(parser, "preflight_source"), patch.object(parser, "parse_header", side_effect=read_header):
                metadata = extract_recorded_events(source, output)
            canonical = build_analysis_dataset(bundle, validate=False, include_terrain_grid=True)
            native = load_analysis(output, metadata, include_terrain_grid=True)
            grid = native.pop("terrainGrid")
            self.assertEqual(canonical.pop("terrainGrid"), grid)
            self.assertEqual(grid["tiles"][3], (-1, 2))
            self.assertEqual(len(grid["tiles"]), grid["width"] * grid["height"])
            self.assertEqual(load_analysis(output, metadata), native)
            self.assertEqual(build_analysis_dataset(bundle, validate=False), canonical)
