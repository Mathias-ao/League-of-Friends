"""Deed evidence: each fact with its nearest miss. Synthetic, plus the shape of genuine team and diplomacy Games."""
import copy
import itertools
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from canonical_io import read_json
from deed_evidence import Reading, project_deed_evidence
from helpers.recordings import lowelo, recordings_root
from lobby_team_context import statistics_team_context
from map_presence import _home_anchors
from raid_detector import detect_raids
from recorded_events_stream import extract_recorded_events
from statistics_projector import ENTITY_CATALOG_188329
from test_elimination_evidence import storable
from test_unit_selections import stored

CATALOG = read_json(ENTITY_CATALOG_188329)
HOMES = {1: (20, 20), 2: (100, 20), 3: (20, 100), 4: (100, 100)}
ALLY, NEUTRAL, ENEMY = 0, 1, 3
MINUTE = 60_000


class Game:
    """Four players in the corners. Fixed teams are 1 and 2 against 3 and 4."""

    def __init__(self, unlocked=False):
        self.rows, self.objects, self.ids = [], [], itertools.count(1)
        raw = {str(p): [0, *(1 if p == q else 3 if unlocked else 2 if (p < 3) == (q < 3) else 4 for q in HOMES)] for p in HOMES}
        self.settings = {"lockTeams": not unlocked, "initialDiplomacyRaw": raw}
        self.teams = {p: 1 if unlocked else 2 if p < 3 else 3 for p in HOMES}
        self.body = {key: [] for key in ("buildEvents", "productionEvents", "researchEvents", "diplomacyEvents",
                                         "tributeEvents", "resignations")}
        self.body.update(bodyParseComplete=True, durationMs=60 * MINUTE)
        self.body["wallEvents"] = []
        self.gaps, self.fees, self.civs = {}, {}, {}
        for player, (x, y) in HOMES.items():
            self.object(player, 109, 900 + player, x, y, 80)

    def object(self, owner, kind, instance, x, y, category=70):
        self.objects.append({"eventId": f"initial-{instance}", "position": {"x": x, "y": y}, "payload": {
            "ownerPlayerId": owner, "objectId": kind, "classId": category, "instanceId": instance}})

    def order(self, player, seconds, name, units, place, target=None):
        self.rows.append((seconds * 1000, player, name, units, place, target))
        return self

    def fight(self, player, start, end, units, place, target=None, name="DE_ATTACK_MOVE"):
        for seconds in range(start, end + 1, 10):
            self.order(player, seconds, "ORDER" if target else name, units, place, target)
        return self

    def stance(self, player, other, seconds, mode):
        self.rows.append((seconds * 1000, player, "GAME", [], None, (other, mode)))
        return self

    def read(self):
        events = []
        self.body["diplomacyEvents"] = []
        for at, player, name, units, place, target in sorted(self.rows, key=lambda row: row[0]):
            number = len(events) + 1
            if name == "GAME":
                self.body["diplomacyEvents"].append({"replaySlot": player, "targetReplaySlot": target[0], "atMs": at,
                    "diplomacyMode": target[1], "operationOrdinal": number, "sourceEventId": f"op-{number}"})
                target = None
            if name == "BUILD":
                self.body["buildEvents"].append({"replaySlot": player, "buildingId": target, "atMs": at,
                                                 "x": place[0], "y": place[1], "sourceEventId": f"op-{number}"})
                target = None
            events.append({"eventId": f"op-{number}", "operationOrdinal": number, "timestampMs": at, "actorPlayerId": player,
                           "sourceActionName": name, "objectInstanceIds": stored(name, units), "targetInstanceId": target,
                           "position": place and {"x": place[0], "y": place[1]}, "decode": {"status": "complete"}})
        analysis = {"actionEvents": events, "initialObjects": self.objects, "body": self.body, "tributeFeeRates": self.fees,
                    "economicCommandGaps": self.gaps, "recordingHeader": {"map": {"restore_time": 0}}}
        manifest = statistics_team_context({"source": {"gameBuild": 188329}, "match": {"settings": self.settings},
            "initialState": {"map": {"width": 120, "height": 120}},
            "participants": [{"playerId": p, "lobbyTeamId": self.teams[p], "civilization": {"rawId": self.civs.get(p, 1)}} for p in HOMES]})
        return analysis, manifest

    def run(self):
        analysis, manifest = self.read()
        events = analysis["actionEvents"]
        raids = detect_raids(manifest=manifest, catalog=CATALOG, initial_objects=self.objects,
                             build_events=self.body["buildEvents"], action_events=events)
        before = copy.deepcopy(analysis)
        result = project_deed_evidence(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG), raid_statistics=raids)
        assert analysis == before and storable(result)
        return result

    def attack(self):
        rows = self.run()["attacks"]
        assert len(rows) == 1, rows
        return rows[0]


def units(start, count):
    return list(range(start, start + count))


ARMY, HELP = units(5000, 24), units(6000, 16)


class AttackTests(unittest.TestCase):
    def serious(self):
        return Game().fight(3, 600, 700, ARMY, (22, 22))

    def test_size_duration_and_steps(self):
        row = self.serious().attack()
        self.assertEqual((row["attackerPlayerId"], row["victimPlayerId"], row["endedAtMs"] - row["startedAtMs"]), (3, 1, 100_000))
        self.assertEqual((row["objects"], row["attackingObjects"], row["attackOrders"]), (24, 24, 11))
        self.assertEqual(row["steps"][0], {"atMs": 600_000, "orders": 1, "attackOrders": 1, "newObjects": 24})
        self.assertEqual(sum(step["newObjects"] for step in row["steps"]), 24)
        self.assertIsNone(row["ownerStruckHereBeforeAtMs"])

    def test_walking_through_is_no_attack(self):
        self.assertEqual(Game().fight(3, 600, 700, ARMY, (22, 22), name="MOVE").run()["attacks"], [])
        self.assertEqual(Game().fight(3, 600, 700, ARMY, (60, 60)).run()["attacks"], [])
        self.assertEqual(Game().fight(2, 600, 700, ARMY, (22, 22)).run()["attacks"], [])

    def test_moves_count_apart_from_attack_orders(self):
        row = Game().fight(3, 600, 700, ARMY, (22, 22), name="MOVE").order(3, 650, "ATTACK_GROUND", [5000], (22, 22)).attack()
        self.assertEqual((row["objects"], row["attackingObjects"], row["attackOrders"]), (24, 1, 1))

    def test_one_unit_counts_once_whatever_the_command(self):
        row = Game().order(3, 600, "MOVE", ARMY, (22, 22)).order(3, 605, "PATROL", ARMY, (22, 22)).order(
            3, 610, "ORDER", ARMY, (20, 20), 901).attack()
        self.assertEqual((row["objects"], row["patrolOrders"]), (24, 1))

    def test_a_repeated_order_keeps_the_army_and_a_villager_is_no_soldier(self):
        game = Game().order(3, 600, "MOVE", ARMY, (22, 22)).order(3, 640, "MOVE", [], (23, 22)).order(
            3, 645, "DE_ATTACK_MOVE", [5000], (23, 22)).order(3, 646, "BUILD", [7000], (24, 22), 79).order(
            3, 647, "DE_ATTACK_MOVE", [7000], (24, 22))
        row = game.attack()
        self.assertEqual((row["orders"], row["objects"]), (3, 24))

    def test_a_long_pause_makes_two_attacks(self):
        self.assertEqual(len(self.serious().fight(3, 760, 800, ARMY, (22, 22)).run()["attacks"]), 1)
        self.assertEqual(len(self.serious().fight(3, 761, 800, ARMY, (22, 22)).run()["attacks"]), 2)

    def test_the_owner_struck_first_there(self):
        game = self.serious().order(3, 500, "PATROL", ARMY, (60, 60)).order(1, 580, "ORDER", [5500], (24, 24), 5000)
        self.assertEqual(game.attack()["ownerStruckHereBeforeAtMs"], 580_000)
        elsewhere = self.serious().order(3, 500, "PATROL", ARMY, (60, 60)).order(1, 580, "ORDER", [5500], (60, 60), 5000)
        self.assertIsNone(elsewhere.attack()["ownerStruckHereBeforeAtMs"])

    def test_a_target_nobody_ever_selected_is_unread_not_an_attack(self):
        result = Game().fight(3, 600, 700, ARMY, (22, 22), target=8888).run()
        self.assertEqual((result["attacks"], result["unreadAttacks"][0]["unreadTargetOrders"]), ([], 11))

    def test_a_base_between_two_owners_has_no_victim(self):
        game = Game().order(4, 10, "BUILD", [7000], (24, 20), 621)
        self.assertEqual(game.fight(3, 600, 700, ARMY, (22, 20)).run()["attacks"], [])


class SupportTests(unittest.TestCase):
    def support(self, *steps, change=lambda game: None):
        game = Game().fight(3, 600, 700, ARMY, (22, 22))
        for step in steps:
            game.fight(*step[:5], **(step[5] if len(step) > 5 else {}))
        change(game)
        row, = game.attack()["support"]
        self.assertEqual((row["playerId"], row["allied"]), (2, True))
        return row

    def test_a_force_sent_from_outside(self):
        row = self.support((2, 400, 400, HELP, (90, 20)), (2, 630, 690, HELP, (22, 24)))
        self.assertEqual((row["objectsFromOutside"], row["objectsStationed"], row["lastAtMs"] - row["firstAtMs"]), (16, 0, 60_000))
        self.assertEqual((row["attackOrders"], row["ordersOnSharedGround"], row["steps"][0]["newObjects"]), (7, 0, 16))

    def test_stationed_units_and_late_help_do_not_count(self):
        row = self.support((2, 400, 400, HELP, (24, 20)), (2, 630, 690, HELP, (22, 24)))
        self.assertEqual((row["objectsFromOutside"], row["objectsStationed"]), (0, 16))
        row = self.support((2, 710, 760, HELP, (22, 24)))
        self.assertEqual((row["orders"], row["objects"], row["firstAtMs"]), (0, 0, None))

    def test_units_never_ordered_before(self):
        self.assertEqual(self.support((2, 630, 690, HELP, (22, 24)))["objectsFromOutside"], 16)
        gathered = self.support((2, 630, 690, HELP, (22, 24)),
                                change=lambda game: game.order(2, 300, "GATHER_POINT", [902], (24, 24)))
        self.assertEqual((gathered["objectsFromOutside"], gathered["objectsOfUnknownOrigin"]), (0, 16))

    def test_shared_ground_and_tribute_are_marked(self):
        def change(game):
            game.order(2, 60, "BUILD", [7100], (30, 30), 621)
            game.body["tributeEvents"] = [
                {"sourceEventId": f"t{at}", "atMs": at * 1000, "replaySlot": 2, "targetReplaySlot": 1, "wood": 0.0,
                 "food": 100.0, "gold": 0.0, "stone": 0.0} for at in (599, 650)]
        # The attack must fall in the first player's base alone, so it comes from the far side.
        game = Game().fight(3, 600, 700, ARMY, (12, 12))
        change(game)
        game.fight(2, 630, 690, HELP, (20, 20))
        row, = game.attack()["support"]
        self.assertEqual((row["ordersOnSharedGround"], row["tributeSourceEventIds"]), (7, ["t650"]))

    def test_an_ally_who_did_nothing_is_a_recorded_zero(self):
        row = self.support(change=lambda game: game.body["resignations"].append({"replaySlot": 2, "atMs": 500_000}))
        self.assertEqual((row["orders"], row["tributeSourceEventIds"], row["leftAtMs"]), (0, [], 500_000))

    def test_help_just_outside_the_attack_is_never_a_plain_zero(self):
        quiet = self.support()
        self.assertEqual(quiet["around"], {"ordersBefore": 0, "lastBeforeAtMs": None, "ordersAfter": 0, "firstAfterAtMs": None,
                                           "ordersOnOverlappingGround": 0, "tributesBefore": 0, "tributesAfter": 0})
        late = self.support((2, 705, 705, HELP, (22, 24)), (2, 550, 550, HELP, (22, 24)))
        self.assertEqual((late["orders"], late["around"]["firstAfterAtMs"], late["around"]["lastBeforeAtMs"]), (0, 705_000, 550_000))
        far = self.support((2, 821, 821, HELP, (22, 24)), (2, 479, 479, HELP, (22, 24)))
        self.assertEqual((far["around"]["ordersBefore"], far["around"]["ordersAfter"]), (0, 0))
        game = Game().order(2, 60, "BUILD", [7100], (50, 20), 621).fight(3, 600, 700, ARMY, (12, 12)).fight(2, 640, 660, HELP, (35, 20))
        row, = game.attack()["support"]
        self.assertEqual((row["orders"], row["around"]["ordersOnOverlappingGround"]), (0, 3))

    def test_an_ally_whose_army_once_clicked_a_tree_still_helped(self):
        def row(clicks, name="DE_ATTACK_MOVE", start=640):
            game = Game().fight(3, 600, 700, ARMY, (22, 22))
            game.object(0, 349, 820, 60, 25, 10)
            for at in range(clicks):
                game.order(2, 100 + 60 * at, "ORDER", HELP, (60, 25), 820)
            support, = game.fight(2, start, start + 60, HELP, (22, 24), name=name).attack()["support"]
            return support
        for clicks in (0, 1):
            self.assertEqual((row(clicks)["orders"], row(clicks)["objects"], row(clicks)["unclearOrders"]), (7, 16, 0))
        # Only moved there: nothing shows soldiers, and nothing rules them out. "No help" may not be claimed.
        self.assertEqual((row(1, "MOVE")["orders"], row(1, "MOVE")["unclearOrders"]), (0, 7))
        self.assertEqual(row(1, "MOVE", start=705)["unclearOrders"], 7)
        self.assertEqual((row(0, "MOVE")["orders"], row(0, "MOVE")["unclearOrders"]), (7, 0))

    def test_what_a_unit_is(self):
        def kind(*orders):
            game = Game()
            game.object(0, 349, 820, 60, 25, 10)
            game.object(0, 349, 822, 61, 25, 10)
            game.object(0, 455, 821, 60, 60, 30)
            game.object(2, 448, 710, 98, 22, 12)
            game.object(3, 74, 950, 70, 70, 6)
            for at, (name, target) in enumerate(orders):
                game.order(2, 100 + at, name, [8100], (60, 25), target)
            analysis, manifest = game.read()
            return Reading(analysis, manifest=manifest, catalog=CATALOG).kinds.get(8100)
        tree, other, fish, foe = ("ORDER", 820), ("ORDER", 822), ("ORDER", 821), ("ORDER", 950)
        patrol, move, build = ("PATROL", None), ("MOVE", None), ("BUILD", 50)
        for expected, orders in (
                (None, [move]), (None, [move, foe]), ("villager", [tree]), ("villager", [patrol, build]), ("fishing", [fish]),
                ("fighter", [tree, tree, patrol]), ("fighter", [tree, foe, foe]), ("fighter", [fish, patrol]),
                ("unclear", [tree, foe]), ("unclear", [tree, other, patrol])):
            self.assertEqual(kind(*orders), expected, orders)

    def test_an_unread_command_limits_the_whole_game(self):
        game = Game()
        game.gaps = {"all": 5000}
        self.assertEqual(game.run()["coverage"]["limits"], ["INCOMPLETE_RECORDING"])
        self.assertEqual(Game().run()["coverage"]["limits"], [])


class NeighbourTests(unittest.TestCase):
    def test_a_neighbour_who_comes_to_help_is_told_apart_from_an_attacker(self):
        game = Game(unlocked=True).fight(3, 600, 700, ARMY, (22, 22), target=901).fight(2, 630, 690, HELP, (22, 24))
        attacker, neighbour = game.run()["attacks"]
        self.assertEqual((attacker["attackerPlayerId"], attacker["targetedOrders"], attacker["othersFighting"]), (3, 11, [2]))
        self.assertEqual((neighbour["attackerPlayerId"], neighbour["targetedOrders"], neighbour["othersFighting"]), (2, 0, [3]))
        # The attacker may have given patrol orders only.
        patrol = Game(unlocked=True).fight(3, 600, 700, ARMY, (22, 22), name="PATROL").fight(2, 630, 690, HELP, (22, 24)).run()["attacks"]
        self.assertEqual([(row["attackerPlayerId"], row["othersFighting"]) for row in patrol], [(2, [3])])


class AllianceTests(unittest.TestCase):
    def allied(self, ends=30 * 60, mode=ENEMY):
        """1 and 2 are allied from 1:00. 2 breaks it."""
        game = Game(unlocked=True).stance(1, 2, 30, ALLY).stance(2, 1, 60, ALLY)
        return game.stance(2, 1, ends, mode) if ends else game

    def one(self, game):
        row, = game.run()["alliances"]
        return row

    def test_who_completed_and_who_broke_it(self):
        row = self.one(self.allied())
        self.assertEqual((row["playerIds"], row["fromMs"], row["untilMs"], row["completedByPlayerId"]), ([1, 2], 60_000, 1_800_000, 2))
        self.assertEqual((row["break"]["byPlayerId"], row["break"]["newStance"], row["break"]["otherStance"]), (2, "ENEMY", "ALLY"))
        self.assertEqual(self.one(self.allied(mode=NEUTRAL))["break"]["newStance"], "NEUTRAL")

    def test_one_sided_ally_is_no_alliance(self):
        self.assertEqual(Game(unlocked=True).stance(1, 2, 30, ALLY).run()["alliances"], [])
        self.assertEqual(Game().run()["alliances"], [])

    def test_a_truce_is_not_acted_on_but_a_common_enemy_is(self):
        self.assertEqual(self.one(self.allied())["actedOn"], [])
        war = self.allied().fight(1, 600, 640, ARMY, (22, 98)).fight(2, 900, 940, HELP, (22, 98))
        found, = self.one(war)["actedOn"]
        self.assertEqual((found["kind"], found["thirdPlayerId"], found["atMs"]), ("COMMON_ENEMY", 3, 900_000))
        alone = self.allied().fight(1, 600, 640, ARMY, (22, 98)).fight(2, 900, 940, HELP, (98, 98))
        self.assertEqual(self.one(alone)["actedOn"], [])

    def test_help_and_tribute_inside_the_alliance(self):
        game = self.allied().fight(3, 600, 700, ARMY, (22, 22)).fight(2, 630, 690, HELP, (22, 24))
        game.body["tributeEvents"] = [{"sourceEventId": f"t{at}", "atMs": at * 1000, "replaySlot": 1, "targetReplaySlot": 2,
                                       "wood": 5.0, "food": 0.0, "gold": 0.0, "stone": 0.0} for at in (50, 800)]
        self.assertEqual([(row["kind"], row["byPlayerId"]) for row in self.one(game)["actedOn"]], [("DEFENCE", 2), ("TRIBUTE", 1)])

    def test_a_force_in_the_breakers_base_before_the_break(self):
        side = self.one(self.allied().fight(1, 1700, 1750, ARMY, (98, 22), name="MOVE"))["break"]["other"]
        self.assertEqual((side["playerId"], side["intoBaseBefore"]["objects"], side["attacksOnOwnBaseBefore"]), (1, 24, []))
        early = self.one(self.allied().fight(1, 1100, 1150, ARMY, (98, 22), name="MOVE"))["break"]["other"]
        self.assertEqual(early["intoBaseBefore"]["objects"], 0)
        # An enemy was attacking there, so the force may have come to help.
        helped = self.one(self.allied().fight(1, 1700, 1750, ARMY, (98, 22)).fight(3, 1690, 1760, HELP, (98, 22)))["break"]
        self.assertEqual(len(helped["breaker"]["attacksOnOwnBaseBefore"]), 1)

    def test_strikes_after_the_break_and_a_restored_alliance(self):
        row = self.one(self.allied().fight(2, 1900, 1940, ARMY, (22, 22)))["break"]
        self.assertEqual((row["breaker"]["firstStrikeAfterAtMs"], row["breaker"]["strikesAfter"], len(row["breaker"]["attacksAfter"])),
                         (1_900_000, 5, 1))
        self.assertEqual((row["other"]["strikesAfter"], row["alliedAgainAtMs"]), (0, None))
        again = self.allied().stance(2, 1, 1830, ALLY).fight(2, 1900, 1940, ARMY, (22, 22)).run()["alliances"]
        self.assertEqual((len(again), again[0]["break"]["alliedAgainAtMs"], again[0]["break"]["breaker"]["strikesAfter"]), (2, 1_830_000, 0))

    def test_leaving_the_game_ends_an_alliance_without_a_break(self):
        game = self.allied()
        game.body["resignations"].append({"replaySlot": 1, "atMs": 1_200_000})
        self.assertEqual((self.one(game)["untilMs"], self.one(game)["break"]), (1_200_000, None))

    def test_unread_stances_are_named(self):
        game = self.allied()
        game.settings["initialDiplomacyRaw"]["3"] = [0, 9, 3, 1, 3]
        self.assertEqual(game.run()["coverage"]["limits"], ["UNREAD_STARTING_STANCE"])
        self.assertEqual(self.allied(mode=2).run()["coverage"]["limits"], ["UNREAD_STANCE_COMMAND"])


class TributeAndHomeTests(unittest.TestCase):
    def test_amount_and_fee_are_kept_apart_and_empty_rows_dropped(self):
        game = Game()
        game.body["tributeEvents"] = [
            {"sourceEventId": "a", "atMs": 1, "replaySlot": 1, "targetReplaySlot": 2, "wood": 800.0, "food": 0.0, "gold": 0.0, "stone": 0.0},
            {"sourceEventId": "b", "atMs": 1, "replaySlot": 1, "targetReplaySlot": 3, "wood": 0.0, "food": 0.0, "gold": 0.0, "stone": 0.0},
            {"sourceEventId": "c", "atMs": 1, "replaySlot": 1, "targetReplaySlot": 2, "wood": 1.0, "food": 0.0, "gold": 0.0, "stone": 0.0}]
        game.fees = {"a": [0.30000001192092896] * 4}
        first, second = game.run()["tributes"]
        self.assertEqual((first["amounts"]["wood"], first["feeRates"]["wood"], second["feeRates"]["wood"]), (800.0, .3, None))

    def test_home_among_several_starting_town_centers(self):
        game = Game()
        game.object(1, 109, 950, 40, 40)
        def home(start):
            manifest = {"participants": [{"playerId": 1, "startPosition": start}]}
            anchor = _home_anchors(manifest, CATALOG, game.objects)[1]
            return anchor["x"], anchor["y"]
        self.assertEqual(home({"x": 40.0, "y": 40.0}), (40, 40))
        # Not on a Town Center, or unread: the midpoint, exactly as before.
        self.assertEqual(home({"x": 38.0, "y": 40.0}), (30, 30))
        self.assertEqual(home(None), (30, 30))


class GenuineShapeTests(unittest.TestCase):
    def evidence(self, path):
        analysis = {}
        with tempfile.TemporaryDirectory() as folder:
            extract_recorded_events(path, Path(folder) / "events.gz", analysis_sink=analysis)
        manifest = statistics_team_context(analysis["manifest"])
        raids = detect_raids(manifest=manifest, catalog=CATALOG, initial_objects=analysis["initialObjects"],
                             build_events=analysis["body"]["buildEvents"], action_events=analysis["actionEvents"])
        result = project_deed_evidence(analysis, Reading(analysis, manifest=manifest, catalog=CATALOG), raid_statistics=raids)
        self.assertTrue(storable(result))
        return analysis, result

    def test_team_game(self):
        analysis, result = self.evidence(recordings_root() / "current-188329/3v3.aoe2record")
        long = [row for row in result["attacks"] if row["endedAtMs"] - row["startedAtMs"] >= 60_000]
        self.assertEqual((len(result["attacks"]), sum(row["objects"] >= 20 for row in long),
                          sum(row["attackingObjects"] >= 20 for row in long)), (48, 10, 7))
        self.assertTrue(all(len(row["support"]) == 2 for row in result["attacks"]))
        self.assertEqual((result["coverage"]["limits"], result["alliances"]), ([], []))
        self.assertEqual(result["coverage"]["relations"], "LOCKED_TEAMS")
        # One start position per player, exactly on the one Town Center.
        for zone in result["baseZones"]:
            if zone["source"] == "initial_town_center":
                start = analysis["startPositions"][zone["playerId"]]
                self.assertEqual((start["x"], start["y"]), (zone["x"], zone["y"]))

    def test_tribute_fee(self):
        _, result = self.evidence(lowelo() / "2v2_blackforrest_elo400-800.aoe2record")
        self.assertEqual([sorted(set(row["feeRates"].values())) for row in result["tributes"]], [[.3], [.2]])


if __name__ == "__main__":
    unittest.main()
