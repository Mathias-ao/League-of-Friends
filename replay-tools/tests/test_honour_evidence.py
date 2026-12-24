"""Honour evidence: each fact with its nearest miss. Synthetic, plus what the genuine corpus already shows."""
import copy
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from building_sites import BuildingSites
from deed_evidence import Reading
from helpers.recordings import lowelo, recordings_root
from honour_evidence import project_honour_evidence
from lobby_team_context import statistics_team_context
import parse_replay
from canonical_stream import ExactReader, native_frames
from recorded_events_stream import extract_recorded_events
from test_deed_evidence import ALLY, CATALOG, ENEMY, HOMES, Game as DeedGame
from test_elimination_evidence import storable
from unit_selections import named_units

CASTLE, MARKET, WONDER, BARRACKS, KING, CART, MINING_CAMP, FARM = 82, 84, 276, 12, 434, 128, 584, 50


class Game(DeedGame):
    def __init__(self, **options):
        super().__init__(**options)
        self.extra, self.handicap = [], 100

    def build(self, player, seconds, kind, place, builder=7000):
        return self.order(player, seconds, "BUILD", [builder + player], place, kind)

    def seen(self, player, seconds, instance, place):
        """An own order that names the building at its exact centre."""
        return self.order(player, seconds, "ORDER", [7000 + player], place, instance)

    def queue(self, player, seconds, unit, amount, buildings, kind):
        self.extra.append(("productionEvents", player, seconds, {"unitId": unit, "signedAmount": amount, "producerObjectIds": list(buildings),
            "requestedAmountPositive": max(0, amount) if type(amount) is int else None, "producerBuildingTypeId": kind}))
        self.rows.append((seconds * 1000, player, "DE_QUEUE", list(buildings), None, len(self.extra) - 1))
        return self

    def research(self, player, seconds, technology, building=901):
        self.extra.append(("researchEvents", player, seconds, {"technologyId": technology, "producerObjectIds": [building]}))
        self.rows.append((seconds * 1000, player, "RESEARCH", [building], None, len(self.extra) - 1))
        return self

    def wall(self, player, seconds, start, end):
        self.body["wallEvents"].append({"replaySlot": player, "buildingId": 72, "atMs": seconds * 1000, "sourceEventId": f"w{seconds}",
                                        "x": start[0], "y": start[1], "xEnd": end[0], "yEnd": end[1]})
        return self

    def cancel(self, player, seconds, building, slot, whole=False):
        self.rows.append((seconds * 1000, player, "SPECIAL", [building], None, (260 if whole else 4, slot)))
        return self

    def special(self, player, seconds, units, target):
        self.rows.append((seconds * 1000, player, "SPECIAL", list(units), None, target))
        return self

    def evidence(self, project=project_honour_evidence):
        analysis, manifest = self.read()
        for event in analysis["actionEvents"]:
            name = event["sourceActionName"]
            if name in ("DE_QUEUE", "RESEARCH"):
                key, player, seconds, values = self.extra[event["targetInstanceId"]]
                self.body[key].append({"replaySlot": player, "atMs": seconds * 1000, "sourceEventId": event["eventId"], **values})
                event["targetInstanceId"] = None
            if name in ("SPECIAL", "GATHER_POINT"):
                event["payload"] = {"order_id": 5, "target_id": event["targetInstanceId"]}
                if isinstance(event["targetInstanceId"], tuple):
                    event["payload"] = dict(zip(("order_id", "slot_id"), event["targetInstanceId"]))
                    event["targetInstanceId"] = -1
        analysis["recordingHeader"]["gameConditions"] = {"players": [
            {"replaySlot": p, "handicapPercent": {"value": self.handicap}} for p in HOMES]}
        before = copy.deepcopy(analysis)
        result = project(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG), manifest=manifest, catalog=CATALOG)
        assert analysis == before and storable(result)
        return result

    def player(self, number=1):
        return self.evidence()["players"][number - 1]


class BuildingTests(unittest.TestCase):
    def building(self, game, instance):
        return next(row for row in game.player()["buildings"] if row["instanceId"] == instance)

    def test_a_castle_is_proven_by_training_from_it(self):
        game = Game().build(1, 1200, CASTLE, (80, 80)).build(1, 1300, CASTLE, (20, 40)).seen(1, 1210, 5000, (80, 80))
        game.queue(1, 1500, 11, 2, [5000], CASTLE).fight(1, 1600, 1650, [6001, 6002], (90, 90)).fight(1, 1400, 1450, [6001], (90, 90))
        row = self.building(game, 5000)
        self.assertEqual((row["siteBasis"], row["firstUsedAtMs"], row["units"][0]["amount"]), ("EXACT", 1_500_000, 2))
        # Only orders after it was in use and close by count as fighting from it.
        self.assertEqual((row["attacksNear"]["attackOrders"], row["attacksNear"]["objects"]), (6, 2))
        far = Game().build(1, 1200, CASTLE, (80, 80)).queue(1, 1500, 11, 2, [5000], CASTLE).fight(1, 1600, 1650, [6001], (40, 40))
        self.assertEqual(self.building(far, 5000)["attacksNear"]["orders"], 0)

    def test_an_unused_castle_is_not_listed(self):
        self.assertEqual(Game().build(1, 1200, CASTLE, (80, 80)).player()["buildings"], [])

    def test_two_possible_sites_stay_open(self):
        game = Game().build(1, 1200, CASTLE, (80, 80)).build(1, 1201, CASTLE, (20, 40)).queue(1, 1500, 11, 1, [5000], CASTLE)
        row = self.building(game, 5000)
        self.assertEqual((row["siteBasis"], row["siteSourceEventId"], row["candidateSites"]), (None, None, 2))
        # The other one is known, so only one is left.
        game.seen(1, 1210, 5001, (20, 40))
        self.assertEqual(self.building(game, 5000)["siteBasis"], "ONLY_SITE")

    def test_numbers_between_two_known_buildings(self):
        game = Game().build(1, 100, BARRACKS, (30, 30)).build(1, 200, BARRACKS, (31, 40)).build(1, 300, BARRACKS, (32, 50)).build(
            1, 400, FARM, (10, 10)).build(1, 150, FARM, (12, 10))
        game.seen(1, 410, 5010, (12, 10)).seen(1, 411, 5030, (10, 10)).seen(1, 412, 5025, (32, 50))
        game.queue(1, 500, 74, 1, [5020], BARRACKS)
        row = self.building(game, 5020)
        self.assertEqual(row["siteBasis"], "NUMBER_ORDER")

    def test_a_shared_queue_is_not_divided(self):
        game = Game().build(1, 100, BARRACKS, (30, 30)).queue(1, 500, 74, 3, [5000, 5001], BARRACKS)
        self.assertEqual([(row["units"][0]["amount"], row["units"][0]["shared"]) for row in game.player()["buildings"]], [(0, 3), (0, 3)])

    def test_starting_town_center_deleted(self):
        game = Game().order(1, 200, "DELETE", [901], None).order(2, 210, "DELETE", [5555], None)
        first, second = game.evidence()["players"][:2]
        self.assertEqual(first["deletedBuildings"], [{"instanceId": 901, "buildingId": 109, "atMs": 200_000, "starting": True}])
        self.assertEqual(second["deletedBuildings"], [])


class RequestTests(unittest.TestCase):
    def test_ages_use_the_last_click_and_the_civilization(self):
        game = Game().research(1, 500, 101).research(1, 520, 101).research(2, 500, 101).research(3, 500, 101).research(4, 3590, 101)
        game.civs = {2: 29, 3: 8}  # Malay and Persians.
        ages = [row["ages"][0] for row in game.evidence()["players"]]
        self.assertEqual([row["arrivalAtMs"] for row in ages], [650_000, 578_313, 623_810, 3_720_000])
        self.assertEqual((ages[0]["requests"], ages[3]["reached"]), (2, False))
        # A mate's Portuguese team bonus leaves it open too. The other team keeps its times.
        game.civs[2] = 24
        ages = [row["ages"][0]["arrivalAtMs"] for row in game.evidence()["players"]]
        self.assertEqual([time is None for time in ages], [True, True, False, False])
        game.civs[2] = 29
        for unknown in (24, 999):  # Portuguese: the bonus text leaves it open. An unknown civilization is never standard.
            game.civs[1] = unknown
            self.assertIsNone(game.player()["ages"][0]["arrivalAtMs"])
        game.civs[1], game.handicap = 1, 110
        self.assertIsNone(game.player()["ages"][0]["arrivalAtMs"])

    def test_research_counts_as_done_only_if_the_game_goes_on(self):
        rows = Game().research(1, 100, 408).research(1, 3599, 22).player()["research"]
        self.assertEqual([(row["technologyId"], row["done"]) for row in rows], [(408, True), (22, False)])

    def test_research_waits_for_its_building_and_a_cancelled_one_is_gone(self):
        rows = Game().research(1, 100, 22).research(1, 101, 8).research(1, 200, 280).cancel(1, 210, 901, 0).player()
        self.assertEqual([(row["technologyId"], row["doneByAtMs"]) for row in rows["research"]], [(22, 125_000), (8, 150_000)])
        self.assertEqual(rows["cancellations"], [{"technologyId": 280, "atMs": 210_000}])

    def test_an_age_up_waits_for_loom_and_keeps_it(self):
        row = Game().queue(1, 480, 83, 3, [901], 109).research(1, 490, 22).research(1, 495, 101).player()
        # Loom went before the Villagers. The one in training, 15 seconds short, may have been finished first.
        self.assertEqual([row["ages"][0][key] for key in ("startsAtMs", "arrivalAtMs", "mayStartLaterMs")], [515_000, 645_000, 15_000])
        self.assertEqual(row["research"][0]["doneByAtMs"], 530_000)
        late = Game().research(1, 3599, 8).research(1, 3599, 22).player()["research"]
        self.assertEqual([(tech["technologyId"], tech["doneByAtMs"], tech["done"]) for tech in late], [(8, 3_624_000, False), (22, 3_649_000, False)])

    def test_a_technology_the_catalogue_lacks_is_listed_without_a_time(self):
        player = Game().research(1, 100, 99_999, 5000).player()
        self.assertEqual(player["research"], [{"technologyId": 99_999, "requestedAtMs": 100_000, "requests": 1, "doneByAtMs": None, "done": None}])

    def test_a_cancelled_age_never_came(self):
        # A building only that age allows shows that something else was cancelled.
        used = Game().research(1, 500, 101).cancel(1, 510, 901, 0).build(1, 700, 87, (30, 30)).player()["ages"][0]
        self.assertEqual((used["firstUseAtMs"], used["unclearCancellation"]), (700_000, True))
        self.assertEqual(Game().research(1, 500, 101).cancel(1, 510, 901, 0).player()["ages"], [])
        # The unit in training held slot 0 when the age-up was clicked, so this cancels the unit.
        held = Game().queue(1, 490, 83, 1, [901], 109).research(1, 500, 101).cancel(1, 502, 901, 0).build(1, 640, 87, (30, 30))
        row = held.player()["ages"][0]
        self.assertEqual((row["arrivalAtMs"], row["mayStartLaterMs"], row["firstUseAtMs"]), (630_000, 15_000, 640_000))
        # Slot 1 may have been the age-up waiting behind that unit.
        unclear = Game().queue(1, 490, 83, 1, [901], 109).research(1, 500, 101).cancel(1, 502, 901, 1).player()["ages"][0]
        self.assertEqual((unclear["unclearCancellation"], unclear["firstUseAtMs"]), (True, None))


class EconomyTests(unittest.TestCase):
    def test_the_windows_and_gold_without_carts(self):
        game = Game().build(1, 600, MARKET, (20, 30)).queue(1, 1300, CART, 2, [5000], MARKET).queue(1, 1310, 38, 2, [5001], 101)
        game.queue(1, 1320, 38, -1, [5001], 101).build(1, 1330, MARKET, (20, 30))
        for n in range(4):
            game.object(0, 66, 800 + n, 60 + n, 20, 10)
        game.build(1, 1000, MINING_CAMP, (58, 20)).build(1, 1400, MINING_CAMP, (58, 20)).build(1, 1400, MINING_CAMP, (20, 60))
        early, middle, late = game.player()["economy"]
        self.assertEqual((early["minute"], early["tradeCartRequests"], early["remoteGoldZones"], early["goldInfluencePercent"]), (20, 0, 1, 100.0))
        # Two Knights less one cancelled at 75 gold. Trade Carts, a retried site and a camp without gold add nothing.
        self.assertEqual((middle["tradeCartRequests"], middle["tradeCartsFeasible"], middle["goldCommittedWithoutTradeCarts"]), (2, 2, 75))
        self.assertEqual((middle["marketSites"], middle["remoteGoldZones"], middle["remoteZones"], late["minute"]), (1, 1, 2, 45))

    def test_no_window_past_the_end(self):
        game = Game()
        game.body["durationMs"] = 25 * 60_000
        self.assertEqual([row["minute"] for row in game.player()["economy"]], [20])

    def test_walls_count_each_tile_once_and_know_their_half(self):
        rows = Game().wall(1, 100, (10, 30), (19, 30)).wall(1, 110, (15, 30), (24, 30)).wall(1, 120, (10, 30), (12, 30)).wall(
            1, 130, (90, 90), (94, 90)).player()["walls"]
        self.assertEqual([(row["newTiles"], row["newTilesInOwnHalf"]) for row in rows], [(10, 10), (5, 5), (5, 0)])


class TradeTests(unittest.TestCase):
    def game(self, **options):
        return Game(**options).build(1, 100, MARKET, (10, 10)).build(2, 100, MARKET, (110, 10)).seen(2, 110, 5002, (110, 10)).seen(1, 111, 5001, (10, 10))

    def test_carts_follow_the_gather_point(self):
        game = self.game().queue(1, 200, CART, 4, [5001], MARKET).order(1, 210, "GATHER_POINT", [5001], (110, 10), 5002).queue(1, 220, CART, 3, [5001], MARKET)
        row, = game.player()["trade"]
        self.assertEqual((row["units"], row["partnerPlayerId"], row["distanceTiles"], row["allied"], row["basis"]), (3, 2, 100.0, True, "GATHER_POINT"))

    def test_own_market_or_a_changed_gather_point_is_no_route(self):
        game = self.game().order(1, 210, "GATHER_POINT", [5001], (110, 10), 5002).order(1, 215, "GATHER_POINT", [5001], (12, 30), None)
        self.assertEqual(game.queue(1, 220, CART, 3, [5001], MARKET).player()["trade"], [])
        game = self.game().order(1, 210, "GATHER_POINT", [5001], (10, 10), 5001).queue(1, 220, CART, 3, [5001], MARKET)
        self.assertEqual(game.player()["trade"], [])

    def test_direct_orders_count_each_cart_once_as_new(self):
        rows = self.game().order(1, 300, "ORDER", [6001, 6002], (110, 10), 5002).order(1, 400, "ORDER", [6002, 6003], (110, 10), 5002).player()["trade"]
        self.assertEqual([(row["units"], row["newUnits"]) for row in rows], [(2, 2), (2, 1)])

    def test_a_partner_who_is_not_a_mutual_ally_is_marked(self):
        game = self.game(unlocked=True).stance(1, 2, 20, ALLY).order(1, 210, "GATHER_POINT", [5001], (110, 10), 5002)
        self.assertFalse(game.queue(1, 220, CART, 3, [5001], MARKET).player()["trade"][0]["allied"])


class MapTests(unittest.TestCase):
    def scout(self, *orders, auto=None):
        game = Game()
        game.object(1, 448, 950, 20, 25)
        for seconds, place in orders:
            game.order(1, seconds, "MOVE", [950], place)
        if auto:
            game.order(1, auto, "DE_AUTOSCOUT", [950], None)
        found = game.player()["scouting"]
        return found["automaticFromMs"], next((row for row in found["bases"] if row["playerId"] == 3), None)

    def test_the_scout_has_to_get_there(self):
        # 75 tiles to (20, 100), 53 to the edge of the base, at 1.2 tiles a second.
        _, row = self.scout((10, (20, 100)))
        self.assertEqual((row["scoutOrderedAtMs"], row["scoutArrivalAtMs"], row["scoutNearArrivalAtMs"]), (10_000, 54_167, 60_833))

    def test_an_order_called_back_is_no_arrival(self):
        _, row = self.scout((10, (20, 100)), (20, (20, 30)))
        self.assertEqual((row["scoutOrderedAtMs"], row["scoutArrivalAtMs"]), (10_000, None))

    def test_after_automatic_scouting_nothing_is_claimed(self):
        self.assertEqual(self.scout((40, (20, 100)), auto=5)[0], 5000)
        self.assertIsNone(self.scout((40, (20, 100)), auto=5)[1]["scoutArrivalAtMs"])

    def test_another_unit_first(self):
        game = Game().order(1, 5, "MOVE", [6001], (20, 100))
        game.object(1, 448, 950, 20, 25)
        row = game.order(1, 10, "MOVE", [950], (20, 100)).player()["scouting"]["bases"][0]
        self.assertLess(row["otherOrderedAtMs"], row["scoutOrderedAtMs"])

    def test_ground_is_the_line_between_orders_and_counts_once(self):
        game = Game().order(1, 10, "MOVE", [6001], (0, 0)).order(1, 20, "MOVE", [6001], (99, 0)).order(1, 30, "MOVE", [6001], (0, 0))
        game.order(1, 1201, "MOVE", [6001], (0, 119))
        marks = {row["minute"]: row for row in game.player()["ground"]}
        self.assertEqual((marks[20]["crossedPercent"], marks[30]["crossedPercent"]), (round(100 * 100 / 14400, 2), round(100 * 219 / 14400, 2)))
        self.assertGreater(marks[20]["nearPercent"], 5)


class KingAndWonderTests(unittest.TestCase):
    def test_a_king_sent_into_an_allys_castle(self):
        game = Game().build(2, 100, CASTLE, (110, 10)).seen(2, 110, 5002, (110, 10))
        game.object(1, KING, 951, 20, 22)
        game.object(2, KING, 952, 100, 22)
        result = game.special(1, 300, [951], 5002).special(2, 310, [952], 5002).special(1, 320, [6001], 5002).order(1, 400, "MOVE", [951], (20, 20)).evidence()
        row, = result["kingShelterOrders"]
        self.assertEqual((row["playerId"], row["hostPlayerId"], row["buildingId"], row["allied"], row["nextKingOrderAtMs"]), (1, 2, CASTLE, True, 400_000))
        self.assertEqual([(row["playerId"], row["lastOrderAtMs"]) for row in result["kings"]], [(1, 400_000), (2, 310_000)])

    def test_a_wonder_order_with_its_builders_attackers_and_deletion(self):
        game = Game().build(1, 1000, WONDER, (30, 30)).order(1, 1010, "ORDER", [7101, 7102], (30, 30), 5005)
        game.order(3, 1500, "ORDER", [6001], (30, 30), 5005).order(2, 1510, "ORDER", [7200], (30, 30), 5005).order(1, 1600, "DELETE", [5005], None)
        row, = game.evidence()["wonders"]
        self.assertEqual((row["unitsOrderedToBuild"], row["lastBuildOrderAtMs"], row["deletedAtMs"]), (3, 1_010_000, 1_600_000))
        self.assertEqual([attack["playerId"] for attack in row["attackOrders"]], [3])
        self.assertNotIn("completed", row)


class GenuineTests(unittest.TestCase):
    def evidence(self, path):
        analysis = {}
        with tempfile.TemporaryDirectory() as folder:
            extract_recorded_events(path, Path(folder) / "events.gz", analysis_sink=analysis)
        manifest = statistics_team_context(analysis["manifest"])
        result = project_honour_evidence(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG), manifest=manifest, catalog=CATALOG)
        self.assertTrue(storable(result))
        return analysis, result

    def test_trade_routes_and_byte_shifted_unit_lists(self):
        path = lowelo() / "2v2_blackforrest_elo400-800.aoe2record"
        analysis, result = self.evidence(path)
        routes = {(p["playerId"], row["partnerPlayerId"]) for p in result["players"] for row in p["trade"]}
        self.assertEqual(routes, {(1, 3), (2, 4), (3, 1), (4, 2)})
        self.assertTrue(all(row["allied"] and row["distanceTiles"] > 50 for p in result["players"] for row in p["trade"]))
        events, checked = {event["operationOrdinal"]: event for event in analysis["actionEvents"]}, 0
        with path.open("rb") as source:
            parse_replay.parse_header(source)
            parse_replay.meta(ExactReader(source, path.stat().st_size))
            for ordinal, (kind, _, _, _, raw, _) in enumerate(native_frames(source, path.stat().st_size)):
                event = events.get(ordinal)
                if kind == "ACTION" and event and event["sourceActionName"] in {"GATHER_POINT", "SPECIAL", "UNGARRISON"}:
                    count = len(event["objectInstanceIds"])
                    units = [int.from_bytes(raw[-4 - 4 * n:-4 * n or None], "little") for n in range(count, 0, -1)]
                    self.assertEqual(named_units(event), tuple(unit for unit in units if unit != 0xFFFFFFFF))
                    checked += 1
        self.assertGreater(checked, 400)

    def test_gold_influence_equals_the_published_share(self):
        from statistics_projector import project_statistics_from_analysis
        analysis, _ = self.evidence(recordings_root() / "current-188329/T90Official_CC.aoe2record")
        statistics = project_statistics_from_analysis(analysis)
        for player, row in zip(statistics["honourEvidence"]["players"], statistics["participants"]):
            last = player["economy"][-1]
            placed = [b for b in analysis["body"]["buildEvents"] if b["atMs"] > last["minute"] * 60_000]
            self.assertAlmostEqual(last["goldInfluencePercent"], row["mapPresence"]["goldControl"]["controlSharePercent"], delta=.01 if not placed else 15)


if __name__ == "__main__":
    unittest.main()
