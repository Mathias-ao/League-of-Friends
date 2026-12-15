"""Producer age evidence for automatic military opportunity sets."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from living_history_statistics import _age_evidence


class AgeEvidenceTests(unittest.TestCase):
    def test_earliest_positive_request_per_entity(self):
        rows = {
            "productionEvents": [{"atMs": 900, "unitId": 4, "signedAmount": 2},
                                 {"atMs": 500, "unitId": 4, "signedAmount": 1},
                                 {"atMs": 100, "unitId": 38, "signedAmount": -1}],
            "researchEvents": [{"atMs": 300, "technologyId": 101}],
            "buildEvents": [{"atMs": 700, "buildingId": 104}],
            "wallEvents": [{"atMs": 200, "buildingId": 72}],
        }
        result = _age_evidence(rows, True)
        self.assertEqual(result["version"], "AOF_AGE_EVIDENCE_V1")
        self.assertTrue(result["complete"])
        self.assertEqual(result["firstRequests"], [
            {"kind": "building", "id": 72, "atMs": 200}, {"kind": "building", "id": 104, "atMs": 700},
            {"kind": "technology", "id": 101, "atMs": 300}, {"kind": "unit", "id": 4, "atMs": 500}])

    def test_incomplete_coverage_is_reported(self):
        empty = {key: [] for key in ("productionEvents", "researchEvents", "buildEvents", "wallEvents")}
        self.assertFalse(_age_evidence(empty, False)["complete"])


if __name__ == "__main__":
    unittest.main()
