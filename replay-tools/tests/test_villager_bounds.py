"""Bounded Villager request evidence (prep 02a follow-up)."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shared_economic_evidence import WINDOW_MS, _villager_bounds

CATALOG = {"units": {"83": {"roleKeys": ["villager"], "trainTime": 25}, "4": {"roleKeys": ["archer"], "trainTime": 35},
                     "5": {"roleKeys": []}},
           "technologies": {"22": {"researchTime": 25}, "90": {}},
           "buildings": {"109": {"roleKeys": ["town_center"]}}}
TC1, TC2 = 10, 20


def vil(event, at, amount, producers=(TC1,)):
    return {"sourceEventId": event, "atMs": at, "unitId": 83, "signedAmount": amount,
            "producerObjectIds": list(producers), "producerBuildingTypeId": 109}


def tech(at, producers=(TC1,), tech_id=22):
    return {"atMs": at, "technologyId": tech_id, "producerObjectIds": list(producers)}


def bounds(rows, research=()):
    return _villager_bounds(rows, list(research), CATALOG, 1, TC1)


class VillagerBoundsTests(unittest.TestCase):
    def test_single_producer_without_competition_is_exact(self):
        b = bounds([vil("a", 0, 10)])
        self.assertEqual((b["status"], b["lower"], b["upper"]), ("QUALIFIED", 10, 10))

    def test_multi_producer_amount_is_bounded_not_split(self):
        # 2 Villagers at 29:20: one finishes 29:45 on either TC; both only on two TCs.
        b = bounds([vil("a", WINDOW_MS - 40_000, 2, (TC1, TC2))])
        self.assertEqual((b["lower"], b["upper"]), (1, 2))

    def test_competing_research_delays_only_the_lower_bound(self):
        b = bounds([vil("a", WINDOW_MS - 40_000, 1)], [tech(WINDOW_MS - 45_000)])
        self.assertEqual((b["lower"], b["upper"]), (0, 1))

    def test_research_on_other_buildings_is_irrelevant(self):
        b = bounds([vil("a", WINDOW_MS - 40_000, 1)], [tech(WINDOW_MS - 45_000, (99,))])
        self.assertEqual((b["lower"], b["upper"]), (1, 1))

    def test_unknown_competing_duration_or_producer_is_pending(self):
        self.assertEqual(bounds([vil("a", 0, 1)], [tech(0, tech_id=90)])["status"], "PENDING")
        self.assertEqual(bounds([vil("a", 0, 1)], [{"atMs": 0, "technologyId": 22, "producerObjectIds": []}])["status"],
                         "PENDING")
        other = {"sourceEventId": "x", "atMs": 0, "unitId": 5, "signedAmount": 1, "producerObjectIds": [TC1]}
        self.assertEqual(bounds([vil("a", 0, 1), other])["reason"], "COMPETING_WORK_DURATION_UNAVAILABLE")

    def test_cancellation_must_name_one_producer_with_queued_villagers(self):
        b = bounds([vil("a", 0, 3), vil("b", 1000, -2)])
        self.assertEqual((b["lower"], b["upper"]), (1, 1))
        self.assertEqual(bounds([vil("a", 0, 1), vil("b", 60_000, -1)])["reason"], "UNMATCHED_VILLAGER_CANCELLATION")
        self.assertEqual(bounds([vil("a", 0, 2, (TC1, TC2)), vil("b", 1000, -1, (TC1, TC2))])["reason"],
                         "UNMATCHED_VILLAGER_CANCELLATION")

    def test_non_town_center_producer_is_unsupported(self):
        row = vil("a", 0, 1, (TC2,)); row["producerBuildingTypeId"] = 12
        self.assertEqual(bounds([row])["status"], "PENDING")


if __name__ == "__main__":
    unittest.main()
