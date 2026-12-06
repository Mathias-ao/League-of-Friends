import unittest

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


def project(*, civ=4, window=WINDOW_MS, builds=(), queue=(), villagers=3, home=True):
    manifest = {"initialState": {"map": {"width": 120, "height": 120}},
                "participants": [{"playerId": 1, "civilization": {"rawId": civ}}]}
    body = {"durationMs": window, "bodyParseComplete": True,
            "productionEvents": list(queue), "buildEvents": list(builds)}
    objects = [{"eventId": f"initial-{index}", "payload": {
        "ownerPlayerId": 1, "instanceId": index, "objectId": 83},
    } for index in range(villagers)]
    presence = {"1": {"startingTownCenters": {"objects": [
        {"sourceEventId": "home", "position": {"x": 20, "y": 20}, "objectInstanceId": 42}
    ] if home else []}}}
    return project_shared_economic_evidence(manifest, body, CATALOG, objects, presence)["participants"][0]["measures"]


class SharedEconomicEvidenceTests(unittest.TestCase):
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
