import unittest

from living_history_statistics import ECONOMY_MS, project_living_history_statistics


def project(queue, gaps=None):
    manifest = {"participants": [{"playerId": 1}]}
    body = {"durationMs": ECONOMY_MS + 5, "bodyParseComplete": True, "productionEvents": queue,
            "researchEvents": [], "wallEvents": [], "buildEvents": []}
    catalog = {"units": {"38": {"roleKeys": ["land_military", "cavalry"],
                               "cost": {"Food": 60, "Gold": 75}}}, "buildings": {}, "technologies": {}}
    return project_living_history_statistics(manifest, body, catalog, {"1": {}}, gaps or {})["participants"][0]


def order(code, clock, signed):
    return {"replaySlot": 1, "sourceEventId": code, "atMs": clock, "unitId": 38,
            "signedAmount": signed, "requestedAmountPositive": max(0, signed) if signed is not None else None}


class LivingHistoryStatisticsTests(unittest.TestCase):
    def test_exact_cutoff_and_signed_requests(self):
        row = project([order("a", 600_000, 3), order("b", 600_001, -1), order("c", ECONOMY_MS, 1),
                       order("d", ECONOMY_MS + 1, 2)])
        self.assertTrue(row["requestCoverage"])
        self.assertTrue(row["requestCoverage30"])
        self.assertEqual(row["earlyCommitment"], {"total": 405, "military": 405})
        self.assertEqual(sorted((r["interval"], r["by30"], r["quantity"]) for r in row["militaryRequests"]),
                         [(1, True, 3), (3, False, 2), (3, True, 1)])

    def test_later_command_gap_does_not_remove_30_minute_opportunity(self):
        row = project([order("a", 10, 4), order("bad", ECONOMY_MS + 1, None)],
                      {"production": ECONOMY_MS + 1, "queue": ECONOMY_MS + 1})
        self.assertFalse(row["requestCoverage"])
        self.assertTrue(row["requestCoverage30"])
        self.assertEqual(row["militaryRequests"][0]["quantity"], 4)
        self.assertIsNone(row["earlyCommitment"])
