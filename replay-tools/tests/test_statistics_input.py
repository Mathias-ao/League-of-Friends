"""The input of the published statistics: each correction with its nearest miss. Synthetic, plus genuine Games."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from economy_statistics import _tc_activity_gaps
from helpers.recordings import lowelo, recordings_root
from honour_evidence import age_used_later
from living_history_statistics import _age_evidence
from opening_statistics import project_opening_statistics
from recorded_events_stream import extract_recorded_events, load_analysis
from resource_commitment import project_resource_commitment
from statistics_input import corrected_input
from statistics_projector import project_statistics_from_analysis
from test_honour_evidence import CATALOG, Game as HonourGame

TC, HOUSE, VILLAGER, FEUDAL, CASTLE_AGE, LOOM = 109, 70, 83, 101, 102, 22
FRANKS, MALAY, PORTUGUESE = 2, 29, 24


class Game(HonourGame):
    def corrected(self):
        """(corrected input, raw body)"""
        raw = {}
        for key in ("productionEvents", "researchEvents"):
            self.body[key] = []

        def project(analysis, reading, *, manifest, catalog):
            raw["body"] = analysis["body"]
            raw["input"] = corrected_input(analysis, reading, manifest, age_used_later(reading))
            return []
        self.evidence(project)
        return raw["input"], raw["body"]

    def civilization(self, player, civilization):
        self.civs[player] = civilization
        return self

    def amounts(self):
        return [row["signedAmount"] for row in self.corrected()[0][1]["productionEvents"]]

    def technologies(self):
        return [row["technologyId"] for row in self.corrected()[0][1]["researchEvents"]]

    def opening(self, number=1):
        (_, body, manifest), _ = self.corrected()
        return project_opening_statistics(manifest=manifest, body=body, catalog=CATALOG, initial_objects=self.objects,
                                          observed_until_ms=body["durationMs"])[str(number)]


class UnitTests(unittest.TestCase):
    def test_a_unit_list_is_the_one_that_was_ordered(self):
        game = Game().order(1, 10, "MOVE", [5001, 5002], (30, 30)).order(1, 11, "DE_ATTACK_MOVE", [5001, 5002], (31, 30))
        (events, _, _), _ = game.corrected()
        self.assertEqual([event["objectInstanceIds"] for event in events], [[5001, 5002], [5001, 5002]])
        self.assertNotEqual(game.read()[0]["actionEvents"][0]["objectInstanceIds"], [5001, 5002])  # As stored.


class CancellationTests(unittest.TestCase):
    def queue(self, amount=5):
        return Game().queue(1, 0, VILLAGER, amount, [901], TC)

    def test_cancelled_units_come_off_the_order_they_came_from(self):
        self.assertEqual(self.queue().amounts(), [5])
        self.assertEqual(self.queue().cancel(1, 10, 901, 1).amounts(), [4])
        two = self.queue().queue(1, 5, 448, 2, [901], TC)
        self.assertEqual(two.amounts(), [5, 2])
        self.assertEqual(two.cancel(1, 10, 901, 2, whole=True).amounts(), [5])

    def test_a_cancellation_that_matches_nothing_takes_nothing(self):
        self.assertEqual(self.queue().cancel(1, 10, 901, 7).amounts(), [5])
        # The first Villager is out after 25 seconds.
        self.assertEqual(self.queue(1).cancel(1, 30, 901, 0).amounts(), [1])

    def test_a_cancelled_technology_is_gone_and_a_second_request_stands(self):
        self.assertEqual(Game().research(1, 100, LOOM).cancel(1, 110, 901, 0).technologies(), [])
        self.assertEqual(Game().research(1, 100, LOOM).cancel(1, 110, 901, 0).research(1, 200, LOOM).technologies(), [LOOM])
        self.assertEqual(Game().research(1, 100, LOOM).cancel(1, 140, 901, 0).technologies(), [LOOM])  # Done after 25 seconds.

    def test_a_cancelled_age_up_never_came_unless_it_was_used(self):
        cancelled = Game().research(1, 500, FEUDAL).cancel(1, 510, 901, 0)
        self.assertIsNone(cancelled.opening()["ageUp"]["feudal"]["ageUpAtMs"])
        cancelled.build(1, 700, 87, (30, 30))
        self.assertEqual(cancelled.opening()["ageUp"]["feudal"]["clickAtMs"], 500_000)

    def test_a_cancelled_request_still_proves_the_age(self):
        """Hand Cart can only be asked for in the Castle Age, whatever happens to it then."""
        (_, body, _), raw = Game().research(1, 1200, 249).cancel(1, 1210, 901, 0).corrected()
        self.assertEqual(body["researchEvents"], [])
        self.assertEqual([row["technologyId"] for row in raw["researchEvents"]], [249])
        self.assertTrue(_age_evidence({**{key: [] for key in ("productionEvents", "buildEvents", "wallEvents")},
                                       "researchEvents": raw["researchEvents"]}, True)["firstRequests"])


class AgeTests(unittest.TestCase):
    def feudal(self, civilization, ally=FRANKS):
        return Game().civilization(1, civilization).civilization(2, ally).build(1, 100, HOUSE, (24, 24)).research(1, 500, FEUDAL)

    def test_the_time_is_the_civilizations_own(self):
        self.assertEqual(self.feudal(FRANKS).opening()["ageUp"]["feudal"]["ageUpAtMs"], 630_000)
        malay = self.feudal(MALAY).opening()["ageUp"]["feudal"]
        self.assertLess(malay["ageUpAtMs"], 630_000)
        self.assertEqual(malay["ageUpAtMs"], 500_000 + malay["researchDurationMs"])

    def test_research_under_way_in_that_building_goes_first(self):
        self.assertEqual(self.feudal(FRANKS).research(1, 490, LOOM).opening()["ageUp"]["feudal"]["ageUpAtMs"], 645_000)

    def test_an_unknown_time_is_pending_never_the_standard_one(self):
        for game in (self.feudal(PORTUGUESE), self.feudal(FRANKS, ally=PORTUGUESE)):
            opening = game.opening()
            self.assertEqual([opening["ageUp"]["feudal"][key] for key in ("clickAtMs", "ageUpAtMs", "researchDurationMs")], [500_000, None, None])
            for key in ("wallTilesBeforeFeudal", "housesBeforeFeudal"):
                self.assertEqual((opening[key]["count"], opening[key]["boundary"]), (None, "feudal_age_up_time_unknown"))
            # Nobody asked for the Castle Age, so the whole Game counts.
            self.assertEqual(opening["wallStyle"]["label"], "open")
            castle = game.research(1, 900, CASTLE_AGE).opening()["wallStyle"]
            self.assertIsNone(castle["label"])
        self.assertEqual(self.feudal(FRANKS).opening()["housesBeforeFeudal"]["count"], 1)
        # An enemy's bonus reaches nobody.
        self.assertEqual(self.feudal(FRANKS).civilization(3, PORTUGUESE).opening()["ageUp"]["feudal"]["ageUpAtMs"], 630_000)

    def test_a_pause_next_to_an_age_up_of_unknown_length_is_unknown(self):
        for civilization, known in ((FRANKS, True), (PORTUGUESE, False)):
            game = self.feudal(civilization).queue(1, 700, VILLAGER, 1, [901], TC)
            (_, body, manifest), _ = game.corrected()
            gaps = _tc_activity_gaps(body["productionEvents"], body["researchEvents"], civ_id=civilization, catalog=CATALOG,
                                     participant=manifest["participants"][0])
            self.assertEqual([gaps["longestGapMs"] is not None, gaps["gapCountOver30s"] is not None], [known, known])
            boundary = project_resource_commitment(manifest=manifest, body=body, catalog=CATALOG)["1"]["ageBoundaries"]["feudalAgeUpAtMs"]
            self.assertEqual(boundary is not None, known)


@unittest.skipUnless(recordings_root().is_dir(), "aof-recordings checkout required")
class GenuineTests(unittest.TestCase):
    def test_the_correction_is_labelled_and_a_failure_keeps_the_recording(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "events.gz"
            metadata = extract_recorded_events(lowelo() / "1v1_arabia_elo900.aoe2record", path)
            analysis = load_analysis(path, metadata, include_terrain_grid=True)
            stored = json.dumps(analysis["body"])
            result = project_statistics_from_analysis(analysis)
            with patch("statistics_projector.corrected_input", side_effect=KeyError("x")):
                raw = project_statistics_from_analysis(analysis)
        self.assertEqual(json.dumps(analysis["body"]), stored)
        self.assertEqual((result["scope"]["inputVersion"], raw["scope"].get("inputVersion")), ("AOF_STATISTICS_INPUT_V2", None))
        # What was recorded stays recorded.
        for key in ("matchFacts", "gameConditions", "commandEvidence", "openingEvidence", "honourEvidence", "warfareEvidence"):
            self.assertEqual(result[key], raw[key])
        villagers = [[row["economy"]["villagersTrained"]["count"] for row in source["participants"]] for source in (raw, result)]
        self.assertTrue(all(new <= old for old, new in zip(*villagers)) and villagers[0] != villagers[1])


if __name__ == "__main__":
    unittest.main()
