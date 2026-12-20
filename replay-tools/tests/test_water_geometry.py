"""Static-water checks from retained recording prefixes and loader parity."""
from copy import deepcopy
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from helpers.recordings import fixtures as private_fixtures
import parse_replay as parser
from analysis_dataset import _compact_action, _compact_initial_object, build_analysis_dataset
from canonical_projector import CompactProjector
from fixture_support import export_fixture, header as fixture_header
from match_facts import compact_header
from recorded_events_stream import extract_recorded_events, load_analysis
from helpers.water_geometry import _stable_labels, project_water_geometry


FIXTURES = private_fixtures()


def original_prefix(filename, through_ms):
    """Use ordinary extraction on the tested original sync prefix."""
    source = FIXTURES / filename
    with source.open("rb") as handle:
        header = parser.parse_header(handle)
        parser.meta(parser.ExactReader(handle, source.stat().st_size))
        offset = handle.tell()
    players = parser.extract_players(header, [])
    slots = {p["replaySlot"] for p in players}
    actions, objects = [], []
    projector = CompactProjector(slots)
    original_frames = parser.native_frames
    cutoff = None

    def prefix(handle, end):
        nonlocal cutoff
        elapsed = 0
        for frame in original_frames(handle, end):
            yield frame
            if frame[0] == "SYNC":
                elapsed += frame[1][0]
                if elapsed > through_ms:
                    cutoff = elapsed
                    break
        else:
            # One retained control ends exactly at its requested boundary.
            if elapsed == through_ms:
                cutoff = elapsed

    class Actions:
        def write(self, row):
            projector.consume(row)
            if row["sourceOperation"] == "ACTION" and row["actorPlayerId"] in slots:
                actions.append(_compact_action(row))

    class InitialObjects:
        def __init__(self, path):
            self.terrain = path.name == "terrain.jsonl.gz"

        def write(self, row):
            if not self.terrain:
                objects.append(_compact_initial_object(row))

        def close(self):
            return {}

    with patch.object(parser, "native_frames", prefix):
        parser.parse_body(source, players, [], Actions(), [], body_offset=offset,
                          retain_raw=False, collect_summary=False)
    body = projector.finish()
    if cutoff is None or body["durationMs"] != cutoff:
        raise AssertionError("Expected extraction to stop at the first sync past the cutoff")
    with patch.object(parser, "JsonlGzipWriter", InitialObjects):
        parser.write_initial_state_stores(header, Path("."))
    digest = parser.file_sha256(source)
    context = parser.build_canonical_manifest(
        path=source, header=header, players=players, body=body,
        terrain_store={"recordCount": 0, "chunks": []}, object_store={"recordCount": 0, "chunks": []},
        fact_store={"recordCount": 0, "chunks": []}, source_hash=digest, parsed_at="", structured_warnings=[],
    )
    bounds = context["initialState"]["map"]
    return {
        "source": {"replaySha256": digest, "extractionRunId": "test-authentic-prefix",
                   "parserVersion": context["versions"]["parserVersion"]},
        "canonicalVersions": context["versions"], "manifest": context, "recordingHeader": compact_header(header),
        "body": body, "economicCommandGaps": projector.economic_command_gaps,
        "initialObjects": objects, "actionEvents": actions,
        "terrainGrid": {"width": bounds["width"], "height": bounds["height"], "tiles": header["map"]["tiles"]},
    }


def sites(result):
    return {row["siteId"]: row for row in result["dockSites"]}


def fishing(result, producer):
    return [row for row in result["dockRequests"] if row["producerInstanceId"] == producer and row["unitId"] == 13]


class RetainedWaterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.four_lakes = original_prefix("aof-test-game-2.aoe2record", 23 * 60_000)

    def test_two_pond_and_forward_dock_witnesses(self):
        positive = project_water_geometry(self.four_lakes, through_ms=19 * 60_000)
        self.assertEqual(positive["window"]["status"], "OBSERVED")
        bodies = positive["geometry"]["components"]
        self.assertEqual(len(bodies), 4)
        self.assertEqual(sorted(row["knownFishLowerBound"] for row in bodies), [18, 21, 22, 23])
        first, second, forward = (sites(positive)[key] for key in ("op-000032608", "op-000145995", "op-000115572"))
        self.assertNotEqual(first["contact"]["componentKey"], second["contact"]["componentKey"])
        self.assertEqual(first["contact"]["componentKey"], forward["contact"]["componentKey"])
        for site, producer, count in ((first, 9028, 9), (second, 9549, 2)):
            self.assertEqual(site["producerAssociation"]["producerInstanceId"], producer)
            self.assertEqual([row["signedAmount"] for row in fishing(positive, producer)], [1] * count)
            self.assertTrue(all(row["attribution"]["siteId"] == site["siteId"] for row in fishing(positive, producer)))
        warship = next(row for row in positive["dockRequests"] if row["sourceEventId"] == "op-000121402")
        self.assertEqual((warship["unitId"], warship["attribution"]["siteId"]), (2626, forward["siteId"]))
        orders = [{**row, "objectInstanceIds": []} for row in self.four_lakes["actionEvents"]]
        self.assertEqual(project_water_geometry({**self.four_lakes, "actionEvents": orders},
                                                through_ms=19 * 60_000), positive)

    def test_signed_multi_selection_stays_one_unallocated_request(self):
        result = project_water_geometry(self.four_lakes, through_ms=23 * 60_000)
        row = next(r for r in result["dockRequests"] if r["sourceEventId"] == "op-000192592")
        self.assertEqual((row["signedAmount"], row["selectedProducerIds"]), (1, [10479, 9036]))
        self.assertEqual(row["attribution"]["status"], "PENDING")

    def test_missing_and_contradictory_evidence_fails_closed(self):
        through = 19 * 60_000
        def project(**changes):
            return project_water_geometry({**self.four_lakes, **changes}, through_ms=through)

        grid = self.four_lakes["terrainGrid"]
        self.assertEqual(project(terrainGrid={**grid, "tiles": grid["tiles"][:-1]})["geometry"]["reason"],
                         "TERRAIN_GRID_INCOMPLETE")
        self.assertEqual(project(economicCommandGaps={"queue": 1000})["window"]["reason"],
                         "COMMAND_COVERAGE_INCOMPLETE")
        self.assertEqual(project(canonicalVersions={"normalizerVersion": "old"})["window"]["reason"],
                         "SOURCE_REVISION_OR_NORMALIZER_UNSUPPORTED")
        anchor = next(row for row in self.four_lakes["actionEvents"] if row["eventId"] == "op-000152459")
        displaced = {**anchor, "position": {"x": 101.5, "y": 95.5}}
        rows = [*self.four_lakes["actionEvents"], displaced]
        result = project(actionEvents=rows)
        self.assertEqual(sites(result)["op-000145995"]["producerAssociation"]["reason"],
                         "DOCK_TARGET_JOIN_CONTRADICTED")
        self.assertTrue(all(row["attribution"]["status"] == "PENDING" for row in fishing(result, 9549)))

    def test_retained_separate_pond_near_miss(self):
        near = original_prefix("aof-test-game-1.aoe2record", 963_949)
        result = project_water_geometry(near, through_ms=963_949)
        first, second = (sites(result)[key] for key in ("op-000031941", "op-000091447"))
        self.assertNotEqual(first["contact"]["componentKey"], second["contact"]["componentKey"])
        self.assertEqual(len(fishing(result, 9214)), 7)
        self.assertEqual(second["producerAssociation"]["reason"], "DOCK_TARGET_JOIN_MISSING")
        self.assertEqual(fishing(result, 9315)[0]["attribution"]["status"], "PENDING")

    def test_retained_same_body_and_out_of_scope_map(self):
        team_islands = original_prefix("water.aoe2record", 20 * 60_000)
        result = project_water_geometry(team_islands, through_ms=20 * 60_000)
        self.assertEqual(len(result["geometry"]["components"]), 1)
        first, second = (sites(result)[key] for key in ("op-000047343", "op-000074323"))
        self.assertEqual(first["contact"]["componentKey"], second["contact"]["componentKey"])
        self.assertEqual(first["producerAssociation"]["producerInstanceId"], 11715)
        self.assertEqual(second["producerAssociation"]["producerInstanceId"], 12124)
        ffa = original_prefix("FFA_diplo.aoe2record", 180_000)
        result = project_water_geometry(ffa, through_ms=180_000)
        self.assertEqual(result["geometry"]["reason"], "MAP_BUILD_OR_START_UNSUPPORTED")
        row = next(r for r in result["dockRequests"] if r["sourceEventId"] == "op-000011785")
        self.assertEqual((row["signedAmount"], row["attribution"]["status"]), (5, "PENDING"))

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
