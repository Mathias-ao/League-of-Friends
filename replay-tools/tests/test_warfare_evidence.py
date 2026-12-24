"""Warfare evidence: each fact with its nearest miss. Synthetic, plus what the genuine corpus already shows."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from deed_evidence import Reading
from helpers.recordings import recordings_root
from lobby_team_context import statistics_team_context
from recorded_events_stream import extract_recorded_events
from test_deed_evidence import CATALOG
from test_opening_evidence import Game as OpeningGame
from warfare_evidence import project_warfare_evidence

ARMY, FOES = [6001, 6002, 6003], [6101, 6102]
CASTLE, FARM, MARKET, MONASTERY, RELIC, KING, MONUMENT, CART = 82, 50, 84, 104, 285, 434, 826, 8001


class Game(OpeningGame):
    """Players 1 and 2 are a team against 3 and 4. Bases: 1 (20, 20), 2 (100, 20), 3 (20, 100), 4 (100, 100)."""

    def war(self):
        return self.evidence(lambda analysis, reading, **_: project_warfare_evidence(analysis, reading))


class ForwardTests(unittest.TestCase):
    def game(self, place=(24, 96), kind=CASTLE, **options):
        return Game(**options).build(1, 1000, kind, place).fight(1, 1100, 1140, ARMY, (22, 98), target=903).fight(
            3, 1120, 1130, FOES, (24, 95), name="DE_ATTACK_MOVE")

    def test_a_contested_forward_castle(self):
        row, = self.game().order(3, 1135, "ORDER", FOES, (24, 96), 5000).war()["forwardBuildings"]
        self.assertEqual([row[key] for key in ("playerId", "buildingId", "atMs", "basePlayerId", "attackOrdersAtBuilding")],
                         [1, CASTLE, 1_000_000, 3, 1])
        self.assertEqual(row["ownAttacks"], [{"startedAtMs": 1_100_000, "endedAtMs": 1_140_000, "orders": 5, "units": 3}])
        self.assertEqual(row["opposingAttacks"], [{"startedAtMs": 1_120_000, "endedAtMs": 1_135_000, "orders": 3, "units": 2, "playerIds": [3]}])

    def test_nearest_misses(self):
        for game in (self.game(place=(60, 60)), self.game(place=(24, 22)), self.game(place=(98, 22)), self.game(kind=FARM)):
            self.assertEqual(game.war()["forwardBuildings"], [])  # No man's land, the own base, a mate's base, no military building.
        # The same ground placed twice is one building. Fighting before it stood, or far from it, is not about it.
        game = Game().fight(3, 900, 950, FOES, (24, 95), name="DE_ATTACK_MOVE").build(1, 1000, CASTLE, (24, 96)).build(1, 1001, CASTLE, (25, 96))
        row, = game.fight(1, 1100, 1140, ARMY, (22, 40), name="DE_ATTACK_MOVE").war()["forwardBuildings"]
        self.assertEqual((row["ownAttacks"], row["opposingAttacks"]), ([], []))


class EconomicTests(unittest.TestCase):
    def test_strikes_on_villagers_trade_and_buildings(self):
        game = Game().build(3, 300, FARM, (30, 90)).order(3, 310, "ORDER", [7203], (30, 90), 5100)
        game.build(4, 400, MARKET, (90, 90)).order(4, 410, "ORDER", [7204], (90, 90), 5200).order(3, 420, "ORDER", [CART], (90, 90), 5200)
        game.order(1, 1000, "ORDER", ARMY, (30, 91), 7003).order(1, 1010, "ORDER", ARMY, (30, 90), 5100).order(1, 1020, "ORDER", ARMY, (60, 90), CART)
        game.order(3, 1015, "ORDER", FOES, (31, 92), 6001).order(1, 1200, "ORDER", ARMY, (30, 91), 7003)
        first, second = game.war()["economicStrikes"]
        self.assertEqual({key: first[key] for key in ("playerId", "victimPlayerId", "orders", "villagerOrders", "tradeOrders", "buildingOrders", "places", "answeringOrders")},
                         {"playerId": 1, "victimPlayerId": 3, "orders": 3, "villagerOrders": 1, "tradeOrders": 1, "buildingOrders": 1, "places": 2, "answeringOrders": 1})
        self.assertEqual((second["orders"], second["answeringOrders"]), (1, 0))

    def test_soldiers_moves_and_a_mates_workers_do_not_count(self):
        game = Game().order(3, 500, "MOVE", FOES, (30, 90)).build(2, 300, FARM, (90, 30))
        game.order(1, 1000, "ORDER", ARMY, (30, 90), 6101).order(1, 1010, "MOVE", ARMY, (30, 90)).order(1, 1020, "ORDER", ARMY, (90, 30), 7002)
        self.assertEqual(game.war()["economicStrikes"], [])


class ActivityTests(unittest.TestCase):
    def test_blocks_of_five_minutes(self):
        game = Game().order(1, 100, "ORDER", ARMY, (20, 100), 903).order(1, 110, "ORDER", ARMY[:1], (100, 100), 904).order(
            1, 700, "ORDER", ARMY, (20, 100), 903).order(1, 710, "MOVE", ARMY, (20, 100))
        self.assertEqual(game.war()["activity"][0], {"playerId": 1, "blocks": [
            {"fromMinute": 0, "attackOrders": 2, "units": 3, "opponentPlayerIds": [3, 4], "places": 2},
            {"fromMinute": 10, "attackOrders": 1, "units": 3, "opponentPlayerIds": [3], "places": 1}]})

    def test_the_king_and_the_monument(self):
        game = Game().object(3, KING, 950, 22, 98, 59).object(0, MONUMENT, 960, 60, 60, 3)
        game.order(1, 500, "ORDER", ARMY, (22, 98), 950).order(1, 600, "MOVE", ARMY, (62, 60)).order(4, 610, "DE_ATTACK_MOVE", FOES, (60, 62)).order(
            2, 620, "MOVE", [6201], (90, 60)).order(2, 630, "BUILD", [7100], (61, 61), FARM)
        result = game.war()
        self.assertEqual([(row["kingInstanceId"], row["ownerPlayerId"], row["playerId"], row["attacks"][0]["orders"]) for row in result["kingAttacks"]], [(950, 3, 1, 1)])
        self.assertEqual([(row["playerId"], row["stretches"][0]["attackOrders"]) for row in result["monuments"][0]["presence"]], [(1, 0), (4, 1)])


class RelicTests(unittest.TestCase):
    def game(self):
        return Game().object(0, RELIC, 970, 50, 50).build(1, 900, MONASTERY, (24, 24)).order(1, 910, "ORDER", [7001], (24, 24), 5300)

    def steps(self, game):
        return [(step["kind"], step["playerId"], step["unitInstanceId"], step["monasteryPlayerId"]) for relic in game.war()["relics"] for step in relic["steps"]]

    def test_from_the_relic_to_the_monastery(self):
        game = self.game().order(1, 1000, "ORDER", [6301], (50, 50), 970).order(1, 1005, "ORDER", [6301], (50, 50), 970).order(
            1, 1050, "MOVE", [6301], (30, 30)).order(1, 1060, "ORDER", [6301], (24, 24), 5300).order(1, 1100, "ORDER", [6301], (24, 24), 5300)
        self.assertEqual(self.steps(game), [("RELIC_ORDER", 1, 6301, None), ("MONASTERY_ORDER", 1, 6301, 1)])
        attack, = game.order(3, 1200, "ORDER", FOES, (24, 24), 5300).war()["monasteryAttacks"]
        self.assertEqual((attack["ownerPlayerId"], attack["playerId"], attack["attacks"][0]["orders"]), (1, 3, 1))

    def test_nearest_misses(self):
        self.assertEqual(self.steps(self.game().order(1, 1060, "ORDER", [6301], (24, 24), 5300)), [])  # Never sent to a relic.
        other = self.game().order(1, 1000, "ORDER", [6301], (50, 50), 970).order(1, 1060, "ORDER", [6302], (24, 24), 5300)
        self.assertEqual(self.steps(other), [("RELIC_ORDER", 1, 6301, None)])  # Another unit went home.
        self.assertEqual(self.game().order(3, 1200, "ORDER", FOES, (24, 24), 5300).war()["monasteryAttacks"], [])  # No relic was sent there.


class SharedTests(unittest.TestCase):
    def test_unlocked_teams_are_marked_and_an_ally_is_no_victim(self):
        game = Game(unlocked=True).order(1, 500, "ORDER", ARMY, (20, 100), 903)
        result = game.war()
        self.assertEqual((result["relations"], result["activity"][0]["blocks"][0]["attackOrders"]), ("RECORDED_STANCES", 1))
        self.assertEqual(Game().order(1, 500, "ORDER", ARMY, (100, 20), 902).war()["activity"][0]["blocks"], [])


class GenuineTests(unittest.TestCase):
    def test_forward_donjons_and_relics(self):
        analysis = {}
        with tempfile.TemporaryDirectory() as folder:
            extract_recorded_events(recordings_root() / "current-188329/Warlock_Ndk_T90Official.aoe2record", Path(folder) / "events.gz", analysis_sink=analysis)
        manifest = statistics_team_context(analysis["manifest"])
        result = project_warfare_evidence(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG))
        self.assertGreaterEqual(sum(row["buildingId"] == 79 and bool(row["opposingAttacks"]) for row in result["forwardBuildings"]), 4)
        steps = [step for relic in result["relics"] for step in relic["steps"] if step["kind"] == "MONASTERY_ORDER"]
        self.assertGreaterEqual(len(steps), 3)
        self.assertTrue(all(step["monasteryPlayerId"] == step["playerId"] for step in steps))


if __name__ == "__main__":
    unittest.main()
