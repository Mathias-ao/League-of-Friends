import copy
import unittest

from map_presence_v8 import project_map_presence, relic_targeting, MAP_PRESENCE_MODEL_VERSION
from test_map_presence_v4 import CATALOG, participant, initial, action


class MapOrdersTests(unittest.TestCase):
    def orders(self, actions, players=(1, 2), towns=((1, 20, 50), (2, 70, 50), (3, 20, 90))):
        manifest = {"participants": [participant(p) for p in players],
                    "initialState": {"map": {"width": 100, "height": 100}}}
        objects = [initial(f"tc{p}", p, 109, 100 + p, x, y) for p, x, y in towns if p in players]
        return project_map_presence(manifest=manifest, catalog=CATALOG, initial_objects=objects,
                                    build_events=[], wall_events=[], action_events=actions)["1"]["mapOrders"]

    def test_every_command_counts_once_by_zone_and_place(self):
        row = self.orders([
            action("own", 1, 1, "MOVE", 20, 50), action("middle", 1, 2, "MOVE", 45, 55),
            action("theirs", 1, 3, "ORDER", 70, 45), action("behind", 1, 4, "MOVE", 0, 50),
            {**action("wall", 1, 5, "WALL", 20, 50), "endPosition": {"x": 45, "y": 50}},
            action("placeholder", 1, 6, "SPECIAL", -1, -1), action("signal", 1, 7, "FLARE", 70, 50),
            action("other", 2, 8, "MOVE", 45, 50),
        ])
        self.assertEqual((row["home"], row["neutral"], row["enemy"]), (2, 2, 1))
        self.assertEqual(row["cells"], [[-4, 0, 1], [0, 0, 1], [5, 0, 1], [5, 1, 1], [10, -1, 1]])

    def test_far_places_count_on_the_edge_and_the_sum_holds(self):
        row = self.orders([action("far", 1, 1, "MOVE", 99, 99), action("corner", 1, 2, "MOVE", 0, 0)],
                          towns=((1, 20, 50), (2, 30, 50)))
        self.assertEqual(row["cells"], [[-5, -10, 1], [15, 10, 1]])
        self.assertEqual(row["home"] + row["neutral"] + row["enemy"], 2)

    def test_the_opponent_of_highest_progress_gives_the_line(self):
        row = self.orders([action("south", 1, 1, "MOVE", 20, 90)], players=(1, 2, 3))
        self.assertEqual((row["enemy"], row["cells"]), (1, [[10, 0, 1]]))

    def test_without_starting_town_centers_there_is_no_answer(self):
        for towns in (((2, 70, 50),), ((1, 20, 50),)):
            row = self.orders([action("own", 1, 1, "MOVE", 20, 50)], towns=towns)
            self.assertEqual((row["home"], row["cells"]), (None, None))


class RelicTargetingV1Tests(unittest.TestCase):
    def setUp(self):
        self.objects = [initial("relic", 0, 285, 301, 50, 50)]
        self.actions = [
            {**action("p1", 1, 10000, "ORDER", 50, 50, target=301), "operationOrdinal": 10},
            {**action("p2", 2, 10000, "SPECIAL", 50, 50, target=301), "operationOrdinal": 11},
        ]

    def test_successive_targets_do_not_prove_theft_or_transfer(self):
        result = relic_targeting(self.actions, self.objects, {1, 2})
        for player in ("1", "2"):
            row = result[player]
            self.assertEqual(row["uniqueRelicsTouched"], 1)
            self.assertEqual(row["totalRelicCommands"], 1)
            for key in ("inferredRelicsHeldAtEnd", "relicsStolenFromEnemies", "relicsLostToEnemies", "allyTransfersReceived"):
                self.assertIsNone(row[key])
            self.assertEqual(row["transferEvidence"], [])
            self.assertEqual(row["outcomeCoverage"]["status"], "UNAVAILABLE")
            self.assertEqual(row["interactionEvidence"][0]["claim"], "RELIC_TARGETING_COMMAND")
        self.assertEqual(result["2"]["interactionEvidence"][0]["operationOrdinal"], 11)

    def test_duplicate_reordered_commands_are_deterministic(self):
        expected = relic_targeting(self.actions, self.objects, {1, 2})
        self.assertEqual(expected, relic_targeting(list(reversed(self.actions + copy.deepcopy(self.actions))), self.objects, {1, 2}))

    def test_unknown_relic_and_conflicting_event_id(self):
        self.assertEqual(relic_targeting([{**self.actions[0], "targetInstanceId": 999}], self.objects, {1})["1"]["totalRelicCommands"], 0)
        with self.assertRaisesRegex(ValueError, "Conflicting relic evidence"):
            relic_targeting([self.actions[0], {**self.actions[0], "actorPlayerId": 2}], self.objects, {1, 2})

    def test_active_model_replaces_legacy_holder_proxy_and_preserves_geometry(self):
        game = {
            "participants": [participant(1), participant(2)],
            "initialState": {"map": {"width": 100, "height": 100}},
        }
        objects = self.objects + [
            initial("p1-tc", 1, 109, 101, 10, 10),
            initial("p2-tc", 2, 109, 201, 90, 10),
        ]
        result = project_map_presence(
            manifest=game, catalog=CATALOG, initial_objects=objects,
            build_events=[], wall_events=[], action_events=self.actions,
        )
        self.assertEqual(result["1"]["modelVersion"], MAP_PRESENCE_MODEL_VERSION)
        self.assertIsNone(result["1"]["relicControl"]["inferredRelicsHeldAtEnd"])
        self.assertEqual(result["1"]["relicControl"]["uniqueRelicsTouched"], 1)

    def test_castle_build_requests_are_retained_without_forward_filter(self):
        from test_map_presence_v4 import build as builder
        game = {"participants": [participant(1), participant(2)],
                "initialState": {"map": {"width": 100, "height": 100}}}
        objects = [initial("p1-tc", 1, 109, 101, 10, 10),
                   initial("p2-tc", 2, 109, 201, 90, 10)]
        # Close to own TC; existing forwardBuildings should not include this.
        builds = [builder("castle-at-home", 1, 1000, 82, 11, 10),
                  builder("krepost-at-home", 1, 1001, 1251, 12, 10)]
        projected = project_map_presence(manifest=game, catalog=CATALOG,
            initial_objects=objects, build_events=builds, wall_events=[], action_events=[])
        candidate = projected["1"]["castlePlacementCommands"]
        self.assertEqual(candidate["modelVersion"], "AOF_CASTLE_BUILD_COMMAND_SOURCE_V1")
        self.assertEqual([o["sourceEventId"] for o in candidate["evidence"]], ["castle-at-home"])
        self.assertEqual(candidate["evidence"][0]["position"], {"x": 11, "y": 10})
        self.assertEqual(projected["1"]["forwardBuildings"]["count"], 0)
        self.assertEqual(projected["1"]["homeAnchor"]["x"], 10)

    def test_no_relic_commands_still_does_not_prove_no_possession(self):
        row = relic_targeting([], self.objects, {1})["1"]
        self.assertEqual(row["totalRelicCommands"], 0)
        self.assertIsNone(row["inferredRelicsHeldAtEnd"])


if __name__ == "__main__":
    unittest.main()
