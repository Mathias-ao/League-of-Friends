"""Opening evidence: each fact with its nearest miss. Synthetic, plus what the genuine corpus already shows."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from deed_evidence import Reading
from helpers.recordings import lowelo, recordings_root
from honour_evidence import project_honour_evidence
from lobby_team_context import statistics_team_context
from opening_evidence import project_opening_evidence
from recorded_events_stream import extract_recorded_events
from statistics_projector import _read_recording, _recording_evidence
from test_deed_evidence import CATALOG
from test_honour_evidence import Game as HonourGame

TC, DOCK, FARM, BARRACKS, VILLAGER, SCOUT, FISHING_SHIP, TRANSPORT = 109, 45, 50, 12, 83, 448, 13, 545
GRASS, WATER, BEACH = 0, 22, 2


class Game(HonourGame):
    """Players 1 and 2 are a team against 3 and 4. A Town Center of player 1 is instance 901 at (20, 20)."""
    terrain = None

    def map(self, *lakes, kind=WATER):
        """Lakes as (x from, x to, y from, y to), on 120 by 120 tiles of grass."""
        self.terrain = self.terrain or [GRASS] * 14_400
        for x0, x1, y0, y1 in lakes:
            for y in range(y0, y1):
                self.terrain[y * 120 + x0:y * 120 + x1] = [kind] * (x1 - x0)
        return self

    def read(self):
        analysis, manifest = super().read()
        if self.terrain:
            analysis["terrainGrid"] = {"width": 120, "height": 120, "tiles": [(kind, 0) for kind in self.terrain]}
        return analysis, manifest

    def object(self, *values):
        super().object(*values)
        return self

    def unload(self, player, seconds, ship, place):
        self.rows.append((seconds * 1000, player, "UNGARRISON", [ship], place, None))
        return self

    def opening(self):
        return self.evidence(project_opening_evidence)

    def own(self, number=1):
        return self.opening()["players"][number - 1]


class ProductionTests(unittest.TestCase):
    def runs(self, game, instance=901):
        row = next(row for row in game.own()["production"] if row["instanceId"] == instance)
        return [(run.get("unitId", run.get("technologyId")), run["count"], run["startMs"], run["endMs"]) for run in row["runs"]]

    def test_one_after_another_and_a_gap_when_nothing_is_ordered(self):
        game = Game().queue(1, 0, VILLAGER, 2, [901], TC).queue(1, 60, VILLAGER, 1, [901], TC)
        self.assertEqual(self.runs(game), [(VILLAGER, 2, 0, 50_000), (VILLAGER, 1, 60_000, 85_000)])

    def test_several_town_centers_share_the_work(self):
        game = Game().queue(1, 100, VILLAGER, 3, [901, 5000], TC)
        self.assertEqual((self.runs(game), self.runs(game, 5000)),
                         ([(VILLAGER, 2, 100_000, 150_000)], [(VILLAGER, 1, 100_000, 125_000)]))

    def test_a_cancelled_unit_is_not_made(self):
        # Slot 1 is the first one waiting, slot 0 the one in training, Shift takes the whole slot.
        base = lambda: Game().queue(1, 0, VILLAGER, 4, [901], TC)
        self.assertEqual(self.runs(base().cancel(1, 10, 901, 1)), [(VILLAGER, 3, 0, 75_000)])
        self.assertEqual(self.runs(base().cancel(1, 10, 901, 1, whole=True)), [(VILLAGER, 1, 0, 25_000)])
        self.assertEqual(self.runs(base().cancel(1, 10, 901, 0)), [(VILLAGER, 0, 0, 10_000), (VILLAGER, 3, 10_000, 85_000)])
        row = base().cancel(1, 10, 901, 5).own()["production"][0]
        self.assertEqual((row["runs"][0]["count"], row["cancelled"], row["unmatchedCancellations"]), (4, 0, 1))

    def test_an_age_up_starts_at_once_and_the_villagers_go_on_afterwards(self):
        game = Game().queue(1, 0, VILLAGER, 3, [901], TC).research(1, 30, 101)
        self.assertEqual(self.runs(game), [(VILLAGER, 1, 0, 25_000), (VILLAGER, 0, 25_000, 30_000), (101, 1, 30_000, 160_000),
                                           (VILLAGER, 1, 160_000, 180_000), (VILLAGER, 1, 180_000, 205_000)])
        self.assertEqual(game.own()["production"][0]["unitsWaitingAtAgeUps"], 1)

    def test_loom_interrupts_the_villager_in_training(self):
        game = Game().queue(1, 0, VILLAGER, 2, [901], TC).research(1, 10, 22)
        self.assertEqual(self.runs(game), [(VILLAGER, 0, 0, 10_000), (22, 1, 10_000, 35_000), (VILLAGER, 1, 35_000, 50_000),
                                           (VILLAGER, 1, 50_000, 75_000)])

    def test_times_are_open_with_a_bonus_a_handicap_or_an_unknown_civilization(self):
        game = Game().queue(1, 0, VILLAGER, 1, [901], TC)
        # Everyone is British here, whose team bonus makes Archery Ranges faster.
        self.assertEqual([game.own()[key] for key in ("timesKnown", "fasterBuildings", "fasterResearch")], [True, [87], False])
        game.civs = {2: 17}  # A mate's Huns make Stables faster, an opponent's do not.
        self.assertEqual((game.own()["fasterBuildings"], game.own(3)["fasterBuildings"]), ([87, 101], [87]))
        game.civs = {1: 8}  # Persian Town Centers are faster by a known rate, which is applied.
        self.assertEqual((self.runs(game)[0][3], game.own()["fasterBuildings"]), (23_810, [DOCK, 87]))
        game.civs = {1: 999}
        self.assertFalse(game.own()["timesKnown"])
        game.civs, game.handicap = {}, 110
        self.assertFalse(game.own()["timesKnown"])

    def test_an_unread_order_is_counted_at_its_building(self):
        rows = Game().queue(1, 0, VILLAGER, 1, [901], TC).queue(1, 5, 99_999, 1, [901], TC).own()["production"]
        self.assertEqual([(row["instanceId"], row["unreadOrders"]) for row in rows], [(901, 1)])

    def test_only_villagers_the_recording_shows_are_seen(self):
        game = Game().queue(1, 0, VILLAGER, 9, [901], TC).order(1, 200, "BUILD", [7101, 7102], (25, 25), FARM).order(
            1, 700, "BUILD", [7102, 7103], (28, 28), FARM).order(1, 710, "MOVE", [7104], (28, 28))
        self.assertEqual([row["count"] for row in game.own()["villagersSeen"] if row["minute"] in (5, 10, 15)], [2, 2, 3])
        # Ordered before anything can be trained: a starting Villager the header left out.
        game.order(1, 5, "MOVE", [7102], (25, 25))
        self.assertEqual([row["count"] for row in game.own()["villagersSeen"] if row["minute"] in (5, 10, 15)], [0, 0, 1])

    def seen(self, game, *minutes):
        return [row["count"] for row in game.own()["villagersSeen"] if row["minute"] in minutes]

    def test_a_later_object_proves_an_earlier_villager(self):
        # Villagers 7101 and 7102 get their first orders at 15:00. By 5:00 something was attacked.
        def game(number):
            return Game().order(3, 300, "ORDER", [6500], (40, 40), number).order(1, 900, "BUILD", [7101, 7102], (25, 25), FARM)
        self.assertEqual([self.seen(game(number), 5, 15) for number in (7100, 7101, 7102, 7103)], [[0, 2], [1, 2], [2, 2], [2, 2]])
        self.assertEqual(game(7103).opening()["villagerProof"], "OBJECT_NUMBERS")

    def test_a_building_that_contradicts_the_numbers_leaves_only_own_orders(self):
        def game(building, placed):
            return Game().order(2, 300, "MOVE", [7103], (40, 40)).order(1, 900, "BUILD", [7101], (25, 25), FARM).build(
                1, placed, BARRACKS, (50, 50)).order(1, 1000, "ORDER", [7101], (50, 50), building)
        for building, placed, proof in ((7090, 302, "OBJECT_NUMBERS"), (7090, 303, "OWN_ORDERS"), (7104, 800, "OBJECT_NUMBERS")):
            result = game(building, placed)
            self.assertEqual((result.opening()["villagerProof"], self.seen(result, 5, 15)), (proof, [2 if proof == "OBJECT_NUMBERS" else 0, 2]))
        # The attacked Villager stood on a Farm and is no building.
        farmer = game(7090, 303).order(1, 1100, "MOVE", [7090], (50, 50))
        self.assertEqual(farmer.opening()["villagerProof"], "OBJECT_NUMBERS")

    def test_who_is_no_new_villager(self):
        game = Game().order(1, 900, "BUILD", [7101, 7102], (25, 25), 1665)
        self.assertEqual(self.seen(game, 15), [0], "a Serjeant builds Donjons too")
        self.assertEqual(self.seen(game.order(1, 910, "BUILD", [7102], (28, 28), FARM), 16), [1])
        # Converted: made by the one who ordered them first.
        both = Game().order(3, 800, "BUILD", [7101], (90, 90), FARM).order(1, 900, "BUILD", [7101], (25, 25), FARM)
        self.assertEqual((self.seen(both, 15), both.own(3)["villagersSeen"][14]["count"]), ([0], 1))
        # A number below another starting object belongs to a starting unit the header left out.
        early = Game().order(1, 900, "BUILD", [7101], (25, 25), FARM)
        early.object(4, SCOUT, 7105, 90, 90)
        self.assertEqual(self.seen(early, 15), [0])

    def test_a_farm_laid_again_is_the_same_site(self):
        game = Game().build(1, 300, FARM, (25, 25)).build(1, 900, FARM, (25, 25)).build(1, 950, FARM, (26, 26)).build(1, 960, FARM, (28, 25))
        self.assertEqual(game.own()["sites"], [{"buildingId": FARM, "placedAtMs": [300_000, 960_000]}])


class UnreadTests(unittest.TestCase):
    def test_a_placement_without_a_position_is_left_out(self):
        for x, y in ((None, None), (float("nan"), 5.0)):
            for project in (project_opening_evidence, project_honour_evidence):
                game = Game().build(1, 300, FARM, (25, 25)).order(1, 400, "ORDER", [128], (60, 60), 4444)
                for kind in (FARM, 84, 276, DOCK, 109):
                    game.body["buildEvents"].append({"replaySlot": 1, "buildingId": kind, "atMs": 200_000, "x": x, "y": y, "sourceEventId": f"u{kind}"})
                game.body["wallEvents"].append({"replaySlot": 1, "buildingId": 72, "atMs": 200_000, "x": x, "y": y, "xEnd": 5, "yEnd": 5, "sourceEventId": "w"})
                self.assertEqual(game.evidence(project)["unreadPlacements"], 6)

    def test_limits(self):
        game = Game()
        self.assertEqual(game.opening()["limits"], [])
        game.body["bodyParseComplete"] = False
        self.assertEqual(game.opening()["limits"], ["INCOMPLETE_RECORDING"])

    def test_a_failing_part_is_left_out_and_the_rest_is_kept(self):
        analysis, manifest = Game().read()
        analysis["recordingHeader"]["gameConditions"] = {}

        def evidence():
            return _recording_evidence(analysis, *_read_recording(analysis, manifest, CATALOG), manifest, CATALOG, {})
        with patch("statistics_projector.project_honour_evidence", side_effect=TypeError("unread")):
            result = evidence()
        self.assertEqual(result["honourEvidence"], {"version": None, "failure": "TypeError"})
        self.assertEqual([result[name]["version"] for name in ("deedEvidence", "openingEvidence")], ["AOF_DEED_EVIDENCE_V1", "AOF_OPENING_EVIDENCE_V1"])
        with patch("statistics_projector.project_warfare_evidence", return_value={"version": "X", "place": float("nan")}):
            result = evidence()
        self.assertEqual(result["warfareEvidence"], {"version": None, "failure": "ValueError"})
        with patch("statistics_projector.Reading", side_effect=KeyError("x")):
            result = evidence()
        self.assertEqual({row["failure"] for row in result.values()}, {"KeyError"})


class DeerTests(unittest.TestCase):
    def game(self, start=(44, 20), worked=(23, 20), scout=True):
        game = Game().object(0, 65, 800, *start, 70).object(1, SCOUT, 700, 18, 18, 12)
        if scout:
            game.order(1, 100, "MOVE", [700], (46, 20)).order(1, 120, "MOVE", [700], (38, 21))
        return game.order(1, 150, "ORDER", [7001], worked, 800)

    def test_a_pushed_deer(self):
        self.assertEqual(self.game().own()["deer"], [{
            "animalInstanceId": 800, "animalId": 65, "startTiles": 24.0, "workedAtMs": 150_000, "workedTiles": 3.0, "farOrders": 0,
            "scoutOrders": 2, "firstScoutOrderAtMs": 100_000, "lastScoutOrderAtMs": 120_000}])

    def test_nearest_misses(self):
        self.assertEqual(self.game(worked=(44, 20)).own()["deer"], [])  # Hunted where it stood.
        self.assertEqual(self.game(start=(26, 20)).own()["deer"], [])  # It was near from the start.
        self.assertEqual(self.game(scout=False).own()["deer"][0]["scoutOrders"], 0)
        self.assertEqual(self.game().order(1, 90, "MOVE", [800], (30, 20)).own()["deer"], [])  # Livestock obeys.
        lured = self.game().order(1, 130, "ORDER", [7001], (43, 20), 800).own()["deer"][0]
        self.assertEqual(lured["farOrders"], 1)


class PressureTests(unittest.TestCase):
    def test_orders_at_an_opponent_count_and_clicks_do_not(self):
        game = Game().object(3, 74, 950, 70, 70, 6)
        for at in (500, 501, 520, 540, 550):
            game.order(1, at, "ORDER", [6001, 6002], (70, 70), 950)
        self.assertEqual(game.own()["pressure"], [{"opponentPlayerId": 3, "startedAtMs": 500_000, "endedAtMs": 550_000,
                                                   "orders": 4, "units": 2, "ordersOnWater": None}])

    def test_the_starting_scout_moves_and_a_mate_do_not_count(self):
        game = Game().object(3, 74, 950, 70, 70, 6).object(2, 74, 951, 40, 40, 6).object(1, SCOUT, 700, 18, 18, 12)
        game.order(1, 500, "ORDER", [700], (70, 70), 950).order(1, 510, "MOVE", [6001], (70, 70)).order(1, 520, "ORDER", [6001], (40, 40), 951)
        self.assertEqual(game.own()["pressure"], [])


class WaterTests(unittest.TestCase):
    PONDS = (30, 40, 30, 40), (60, 70, 60, 70)

    def game(self):
        return Game().object(0, 455, 810, 35, 35, 30).object(0, 455, 811, 65, 65, 30).build(1, 300, DOCK, (29, 35)).build(
            1, 900, DOCK, (59, 65))

    def test_two_ponds_and_who_fishes_there(self):
        game = self.game().map(*self.PONDS).order(1, 400, "ORDER", [7201], (35, 35), 810).order(3, 950, "ORDER", [7301], (65, 65), 811)
        water = game.opening()["water"]
        first, second = (row["waterId"] for row in water["docks"])
        self.assertNotEqual(first, second)
        self.assertEqual([(row["waterTiles"], row["fishAtStart"], [ship["playerId"] for ship in row["fishing"]]) for row in water["bodies"]],
                         [(100, 1, [1]), (100, 1, [3])])

    def test_ponds_joined_by_shallows_or_beach_are_not_apart(self):
        water = self.game().map(*self.PONDS).map((39, 61, 38, 40), (59, 61, 38, 62), kind=BEACH).opening()["water"]
        self.assertEqual(len({row["waterId"] for row in water["docks"]}), 1)

    def test_no_terrain_is_unknown_and_not_dry(self):
        result = self.game().opening()
        self.assertEqual((result["water"], result["landings"], result["terrainKnown"]), (None, None, False))

    def test_attacks_on_fishing(self):
        game = self.game().map(*self.PONDS).order(3, 400, "ORDER", [7301], (35, 35), 810)
        for at in (500, 520, 560):
            game.order(1, at, "ORDER", [6001, 6002], (34, 34), 7301)
        row = game.opening()["water"]["harassment"][0]
        self.assertEqual((row["playerId"], row["opponentPlayerId"], row["orders"], row["units"], row["fishingShipOrders"], row["fishingShips"]),
                         (1, 3, 3, 2, 3, 1))
        mate = self.game().map(*self.PONDS).order(2, 400, "ORDER", [7301], (35, 35), 810).order(1, 500, "ORDER", [6001], (34, 34), 7301)
        self.assertEqual(mate.opening()["water"]["harassment"], [])


class LandingTests(unittest.TestCase):
    def game(self, place=(80, 60), river=True, ship_asked=True):
        game = Game().map(*([(55, 60, 0, 120)] if river else [(55, 60, 0, 50)]))
        if ship_asked:
            game.queue(1, 900, TRANSPORT, 1, [5000], DOCK)
        return game.order(1, 1000, "MOVE", [6001, 6002, 6003], (50, 60)).special(1, 1010, [6001, 6002, 6003], 6100).unload(1, 1060, 6100, place)

    def test_units_carried_over_water(self):
        game = self.game().order(1, 1080, "ORDER", [6001], (100, 100), 903)
        rows = game.opening()["landings"]
        self.assertEqual(len(rows), 1)
        self.assertEqual([rows[0][key] for key in ("playerId", "atMs", "units", "fighters", "homesThere", "ownHomeThere", "attackOrdersAfter")],
                         [1, 1_060_000, 3, 3, [2, 4], False, 1])

    def test_nearest_misses(self):
        self.assertEqual(self.game(place=(52, 40)).opening()["landings"], [])  # Set down on the same shore.
        self.assertEqual(self.game(river=False).opening()["landings"], [])  # The land is joined.
        self.assertEqual(self.game(ship_asked=False).opening()["landings"], [])  # A ram or a tower carries units too.
        empty = Game().map((55, 60, 0, 120)).queue(1, 900, TRANSPORT, 1, [5000], DOCK).unload(1, 1060, 6100, (80, 60))
        self.assertEqual(empty.opening()["landings"], [])


class GenuineTests(unittest.TestCase):
    def evidence(self, path):
        analysis = {}
        with tempfile.TemporaryDirectory() as folder:
            extract_recorded_events(path, Path(folder) / "events.gz", analysis_sink=analysis)
        manifest = statistics_team_context(analysis["manifest"])
        return project_opening_evidence(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG), manifest=manifest, catalog=CATALOG)

    def test_projected_villagers_and_pushed_animals(self):
        result = self.evidence(recordings_root() / "current-188329/3v3.aoe2record")
        self.assertEqual(result["villagerProof"], "OBJECT_NUMBERS")
        for row in result["players"]:
            made = sum(min(run["count"], max(0, (600_000 - run["startMs"]) // run["eachMs"])) for item in row["production"]
                       for run in item["runs"] if run.get("unitId") == VILLAGER)
            seen = next(mark["count"] for mark in row["villagersSeen"] if mark["minute"] == 10)
            # What was ordered and what appeared agree within three Villagers at ten minutes.
            self.assertLessEqual(abs(made - seen), 3)
        zebras = [deer for row in result["players"] for deer in row["deer"] if deer["animalId"] == 1019]
        self.assertGreaterEqual(len(zebras), 9)
        self.assertEqual({deer["farOrders"] for deer in zebras}, {0})
        self.assertEqual(len({row["waterId"] for row in result["water"]["docks"]}), 4)

    def test_no_water_and_no_scout_push(self):
        result = self.evidence(lowelo() / "2v2_arena_elo500-800.aoe2record")
        self.assertEqual((result["water"], result["landings"]), (None, None))
        self.assertEqual({deer["animalId"] for row in result["players"] for deer in row["deer"]}, {48})


if __name__ == "__main__":
    unittest.main()
