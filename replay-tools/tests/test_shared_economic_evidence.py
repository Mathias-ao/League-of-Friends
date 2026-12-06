import unittest

from canonical_projector import CompactProjector
from shared_economic_evidence import WINDOW_MS, project_shared_economic_evidence


UNIT = {"roleKeys": ["villager"], "trainTime": 25}
CATALOG = {"units": {"83": UNIT}, "buildings": {
    "109": {"name": "Town Center", "roleKeys": ["town_center"]},
    "70": {"name": "House", "roleKeys": ["house"]},
    "68": {"name": "Mill", "roleKeys": ["mill"]},
    "50": {"name": "Farm", "roleKeys": ["farm"]},
}}


def build(code, kind, x, y, at=10):
    return {"sourceEventId": code, "replaySlot": 1, "atMs": at,
            "buildingId": kind, "x": x, "y": y}


def request(code, amount, at, producers=(42,)):
    return {"sourceEventId": code, "replaySlot": 1, "atMs": at,
            "unitId": 83, "producerObjectIds": list(producers),
            "producerBuildingTypeId": 109, "signedAmount": amount}


def project(*, civ=4, window=WINDOW_MS, builds=(), queue=(), actions=(), villagers=3, home=True):
    manifest = {"initialState": {"map": {"width": 120, "height": 120}},
                "participants": [{"playerId": 1, "civilization": {"rawId": civ}}]}
    projector = CompactProjector({1})
    for ordinal, (name, actor, at, status, producers) in enumerate(actions):
        projector.consume({"sourceOperation": "ACTION", "sourceActionName": name,
                           "payload": {"technology_id": 22} if name == "RESEARCH" else {},
                           "decode": {"status": status}, "actorPlayerId": actor,
                           "timestampMs": at, "eventId": f"action-{ordinal}",
                           "eventType": "command", "objectInstanceIds": producers})
    body = {**projector.finish(), "durationMs": window,
            "productionEvents": list(queue), "buildEvents": list(builds)}
    objects = [{"eventId": f"initial-{index}", "payload": {
        "ownerPlayerId": 1, "instanceId": index, "objectId": 83},
    } for index in range(villagers)]
    presence = {"1": {"startingTownCenters": {"objects": [
        {"sourceEventId": "home", "position": {"x": 20, "y": 20}, "objectInstanceId": 42}
    ] if home else []}}}
    return project_shared_economic_evidence(
        manifest, body, CATALOG, objects, presence, projector.economic_command_gaps,
    )["participants"][0]["measures"]


class SharedEconomicEvidenceTests(unittest.TestCase):
    def test_unknown_command_before_cutoff_is_not_a_qualified_zero(self):
        unknown = ("ERROR", None, WINDOW_MS - 1, "unknown_action", [])
        output = project(actions=[unknown])
        self.assertEqual(output["startingVillagers"]["status"], "QUALIFIED")
        self.assertEqual(output["startingTownCenter"]["status"], "QUALIFIED")
        for key in ("plausibleNetVillagerRequests", "additionalTownCenterSites",
                    "nominalAdditionalHousingCapacity", "remoteEconomicClusters"):
            self.assertEqual(output[key]["status"], "PENDING", key)
        after = project(actions=[("ERROR", None, WINDOW_MS + 1, "unknown_action", [])])
        self.assertEqual(after["additionalTownCenterSites"]["value"], 0)

    def test_recognized_unattributed_commands_only_block_relevant_measures(self):
        output = project(actions=[("BUILD", None, 10, "partial", [])],
                         queue=[request("villager", 1, 25)])
        self.assertEqual(output["additionalTownCenterSites"]["status"], "PENDING")
        self.assertEqual(output["plausibleNetVillagerRequests"]["value"], 1)
        output = project(actions=[("QUEUE", None, 10, "partial", [])],
                         builds=[build("town", 109, 52, 50)])
        self.assertEqual(output["plausibleNetVillagerRequests"]["status"], "PENDING")
        self.assertEqual(output["additionalTownCenterSites"]["value"], 1)

    def test_competing_town_center_work_near_cutoff_is_pending(self):
        queue = [request("villager", 1, WINDOW_MS - 25_000)]
        loom = ("RESEARCH", 1, WINDOW_MS - 26_000, "partial", [42])
        output = project(queue=queue, actions=[loom], builds=[build("town", 109, 52, 50)])
        self.assertEqual(output["plausibleNetVillagerRequests"]["reason"],
                         "COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED")
        self.assertEqual(output["additionalTownCenterSites"]["value"], 1)
        other_producer = ("RESEARCH", 1, WINDOW_MS - 26_000, "partial", [44])
        self.assertEqual(project(queue=queue, actions=[other_producer])[
            "plausibleNetVillagerRequests"]["value"], 1)

    def test_net_queue_cancellation_and_latest_possible_finish(self):
        rows = [request("early", 3, 10), request("cancel", -1, 15),
                request("last-plausible", 1, WINDOW_MS - 25_000),
                request("impossible", 5, WINDOW_MS - 2_000),
                request("after", 90, WINDOW_MS + 1)]
        result = project(queue=rows)
        self.assertEqual(result["plausibleNetVillagerRequests"]["value"], 3)
        self.assertNotIn("after", result["plausibleNetVillagerRequests"]["sourceEventIds"])

    def test_unqualified_queue_and_partial_start_do_not_block_sites(self):
        result = project(queue=[request("ambiguous", 3, 20, (42, 43))], villagers=1,
                         builds=[build("town", 109, 52, 50)])
        self.assertEqual(result["plausibleNetVillagerRequests"]["status"], "PENDING")
        self.assertEqual(result["startingVillagers"]["status"], "PENDING")
        self.assertEqual(result["additionalTownCenterSites"]["value"], 1)

    def test_spatial_deduplication_home_and_civilization_opportunity(self):
        rows = [build("starting-site", 109, 20, 20), build("new", 109, 70, 60),
                build("repeat-tc", 109, 70, 60), build("house", 70, 91, 91),
                build("same-house-site", 70, 91, 91), build("cluster-mill", 68, 72, 60),
                build("second-cluster", 68, 20, 50), build("home-mill", 68, 25, 25),
                build("farm-only", 50, 93, 93), build("late-mill", 68, 99, 99, WINDOW_MS + 1)]
        output = project(builds=rows, civ=21)
        self.assertEqual(output["additionalTownCenterSites"]["value"], 1)
        self.assertEqual(output["nominalAdditionalHousingCapacity"]["value"], 10)
        self.assertEqual(output["remoteEconomicClusters"]["value"], 2)
        self.assertEqual(project(builds=rows, civ=17)["nominalAdditionalHousingCapacity"]["reason"],
                         "CIVILIZATION_HAS_NO_HOUSE_REQUIREMENT")
        self.assertEqual(project(builds=rows, home=False)["remoteEconomicClusters"]["status"], "PENDING")

    def test_partial_clock_does_not_remove_starting_context(self):
        output = project(window=WINDOW_MS - 1)
        self.assertEqual(output["startingVillagers"]["value"], 3)
        self.assertEqual(output["startingTownCenter"]["value"], {"x": 20, "y": 20})
        self.assertEqual(output["nominalAdditionalHousingCapacity"]["status"], "PENDING")

    def test_settlement_uses_matching_cluster_rules_and_unique_placements(self):
        rows = [build("home-a", 68, 20, 20), build("home-repeat", 68, 20, 20),
                build("home-b", 68, 23, 20), build("home-separate", 68, 6, 20),
                build("remote-a", 109, 52, 50), build("remote-b", 68, 58, 50),
                build("remote-separate", 68, 90, 90), build("house", 70, 32, 32),
                build("farm", 50, 20, 25), build("late", 68, 21, 21, WINDOW_MS + 1)]
        output = project(builds=rows, villagers=1)
        self.assertEqual(output["uniqueEconomicPlacements"]["value"], 6)
        self.assertEqual(output["homeEconomicClusters"]["value"], 2)
        self.assertEqual(output["remoteEconomicClusters"]["value"], 2)
        self.assertNotIn("late", output["uniqueEconomicPlacements"]["sourceEventIds"])
        self.assertEqual(project(builds=rows, home=False)["uniqueEconomicPlacements"]["value"], 6)
        self.assertEqual(project(builds=rows, home=False)["homeEconomicClusters"]["status"], "PENDING")
