"""Producer-side cost attestation: PR #260 / spec 08 section 5.4 safeguards."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cost_attestation import COMPLETE, INCOMPLETE, catalogue_selection, project_cost_attestation

CATALOG = {
    "units": {"4": {"cost": {"Wood": 25, "Gold": 45}}, "1260": {"cost": {}},
              "1252": {"cost": {"Food": 0, "Gold": 0}}},
    "technologies": {"22": {"cost": {"Food": 100}}, "90": {}},
    "buildings": {"12": {"cost": {"Wood": 175}}, "72": {"cost": {"Stone": 6}},
                  "659": {"name": "Gate (Horizontal Closed)"}},
}


def row(event_id, at_ms, **fields):
    return {"sourceEventId": event_id, "atMs": at_ms, "replaySlot": 1, **fields}


def body(**extra):
    base = {
        "productionEvents": [row("p1", 1000, unitId=4, signedAmount=5, requestedAmountPositive=5),
                             row("p2", 2000, unitId=4, signedAmount=-1, requestedAmountPositive=0)],
        "researchEvents": [row("r1", 3000, technologyId=22)],
        "buildEvents": [row("b1", 4000, buildingId=12),
                        row("b2", 1_500_000, buildingId=12)],
        "wallEvents": [row("w1", 5000, buildingId=72, x=1, y=1, xEnd=3, yEnd=1)],
    }
    for key, rows in extra.items():
        base[key] = base[key] + rows
    return base


class CostAttestationTests(unittest.TestCase):
    def test_complete_windows_reconcile_every_positive_request(self):
        result = project_cost_attestation(body(), 1, CATALOG, 1_200_000, 2_000_000)
        early, whole = result["early"], result["whole"]
        self.assertEqual(early["status"], COMPLETE)
        self.assertEqual(early["positiveRequests"], 4)
        self.assertEqual(early["coveredTotal"], 5 * 70 + 100 + 175 + 3 * 6)
        self.assertEqual(whole["positiveRequests"], 5)
        self.assertEqual(whole["coveredTotal"], early["coveredTotal"] + 175)
        self.assertEqual(whole["unknownCostEntities"], [])

    def test_empty_missing_or_label_only_costs_are_unknown_not_free(self):
        for key, extra in (
            ("productionEvents", row("x", 10, unitId=1260, signedAmount=1, requestedAmountPositive=1)),
            ("researchEvents", row("x", 10, technologyId=90)),
            ("buildEvents", row("x", 10, buildingId=659)),
            ("buildEvents", row("x", 10, buildingId=999999)),
        ):
            with self.subTest(key=key, extra=extra):
                whole = project_cost_attestation(body(**{key: [extra]}), 1, CATALOG, 1_200_000, 2_000_000)["whole"]
                self.assertEqual(whole["status"], INCOMPLETE)
                self.assertEqual(whole["unknownCost"], 1)

    def test_explicit_all_zero_cost_is_sourced_free_and_adds_nothing(self):
        plain = project_cost_attestation(body(), 1, CATALOG, 1_200_000, 2_000_000)["whole"]
        extra = row("x", 10, unitId=1252, signedAmount=2, requestedAmountPositive=2)
        whole = project_cost_attestation(body(productionEvents=[extra]), 1, CATALOG, 1_200_000, 2_000_000)["whole"]
        self.assertEqual(whole["status"], COMPLETE)
        self.assertEqual((whole["covered"], whole["sourcedFree"], whole["unknownCost"]), (plain["covered"] + 1, 1, 0))
        self.assertEqual(whole["coveredTotal"], plain["coveredTotal"])

    def test_only_free_requests_are_not_complete(self):
        only = {"productionEvents": [row("x", 10, unitId=1252, signedAmount=1, requestedAmountPositive=1)],
                "researchEvents": [], "buildEvents": [], "wallEvents": []}
        self.assertEqual(project_cost_attestation(only, 1, CATALOG, 1_200_000, 2_000_000)["whole"]["status"], INCOMPLETE)

    def test_invalid_identity_clock_or_quantity_is_counted_not_skipped(self):
        for key, extra in (
            ("productionEvents", row("x", 10, unitId=4, signedAmount=2, requestedAmountPositive=1)),
            ("productionEvents", row("x", None, unitId=4, signedAmount=1, requestedAmountPositive=1)),
            ("researchEvents", row("p1", 10, technologyId=22)),
            ("buildEvents", row("x", 2_000_001, buildingId=12)),
            ("buildEvents", row("", 10, buildingId=12)),
            ("wallEvents", row("x", 10, buildingId=72, x=None, y=1, xEnd=3, yEnd=1)),
        ):
            with self.subTest(key=key, extra=extra):
                whole = project_cost_attestation(body(**{key: [extra]}), 1, CATALOG, 1_200_000, 2_000_000)["whole"]
                self.assertEqual(whole["status"], INCOMPLETE)
                self.assertEqual(whole["invalid"], 1)

    def test_no_positive_requests_is_not_complete(self):
        empty = {key: [] for key in ("productionEvents", "researchEvents", "buildEvents", "wallEvents")}
        self.assertEqual(project_cost_attestation(empty, 1, CATALOG, 1_200_000, 2_000_000)["early"]["status"], INCOMPLETE)

    def test_selection_records_build_exact_fallback_and_override(self):
        with tempfile.TemporaryDirectory() as temporary:
            exact, other = Path(temporary, "exact.json"), Path(temporary, "other.json")
            exact.write_text("{}")
            other.write_text("[]")
            catalogs = {188329: exact}
            self.assertEqual(catalogue_selection(exact, False, catalogs, 188329)["mode"], "BUILD_EXACT")
            self.assertEqual(catalogue_selection(exact, True, catalogs, 188329)["mode"], "EXPLICIT_OVERRIDE")
            self.assertEqual(catalogue_selection(other, False, catalogs, 188328)["mode"], "HISTORICAL_FALLBACK")
            self.assertEqual(catalogue_selection(other, False, catalogs, "188329")["sourceGameBuild"], None)


if __name__ == "__main__":
    unittest.main()
