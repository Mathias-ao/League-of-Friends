"""Bounded Villager request evidence (prep 02a follow-up)."""
from pathlib import Path
import sys
import itertools
import random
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

    def test_competing_work_assumes_no_duration_and_zeroes_its_component(self):
        # Research early enough that any nominal duration would finish long before
        # 30:00 still gives lower 0: no competing-work duration is assumed.
        b = bounds([vil("a", 0, 3)], [tech(0)])
        self.assertEqual((b["lower"], b["upper"], b["lowerUnsupportedComponents"]), (0, 3, 1))
        # A separate component without competing work keeps its own lower bound.
        b = bounds([vil("a", 0, 3), vil("b", 0, 2, (TC2,))], [tech(0)])
        self.assertEqual((b["lower"], b["upper"], b["lowerUnsupportedComponents"]), (2, 5, 1))

    def test_research_on_other_buildings_is_irrelevant(self):
        b = bounds([vil("a", WINDOW_MS - 40_000, 1)], [tech(WINDOW_MS - 45_000, (99,))])
        self.assertEqual((b["lower"], b["upper"]), (1, 1))

    def test_competing_work_without_producer_is_pending_and_other_units_zero_the_lower_bound(self):
        self.assertEqual(bounds([vil("a", 0, 1)], [{"atMs": 0, "technologyId": 22, "producerObjectIds": []}])["status"],
                         "PENDING")
        for amount in (1, -1):
            other = {"sourceEventId": "x", "atMs": 0, "unitId": 5, "signedAmount": amount, "producerObjectIds": [TC1]}
            b = bounds([vil("a", 0, 1), other])
            self.assertEqual((b["status"], b["lower"], b["upper"]), ("QUALIFIED", 0, 1))

    def test_cancellation_must_name_one_producer_with_queued_villagers(self):
        b = bounds([vil("a", 0, 3), vil("b", 1000, -2)])
        self.assertEqual((b["lower"], b["upper"]), (1, 3))
        self.assertEqual(bounds([vil("a", 0, 1), vil("b", 60_000, -2)])["reason"], "UNMATCHED_VILLAGER_CANCELLATION")
        self.assertEqual(bounds([vil("a", 0, 2, (TC1, TC2)), vil("b", 1000, -1, (TC1, TC2))])["reason"],
                         "UNMATCHED_VILLAGER_CANCELLATION")

    def test_non_town_center_producer_is_unsupported(self):
        row = vil("a", 0, 1, (TC2,)); row["producerBuildingTypeId"] = 12
        self.assertEqual(bounds([row])["status"], "PENDING")


def exact(rows, research):
    """Every per-Villager and per-research producer assignment under the event
    model: FIFO per Town Center in command order, nominal durations, and a
    cancellation removing that producer's latest unfinished Villagers."""
    items = sorted([(r["atMs"], i, "v", r) for i, r in enumerate(rows)] +
                   [(r["atMs"], len(rows) + i, "t", r) for i, r in enumerate(research)], key=lambda x: x[:2])
    choices = []
    for _, _, kind, r in items:
        if kind == "t":
            choices.append([(p,) for p in r["producerObjectIds"]])
        elif r["signedAmount"] > 0:
            choices.append(list(itertools.product(r["producerObjectIds"], repeat=r["signedAmount"])))
        else:
            choices.append([tuple(r["producerObjectIds"])])
    results = []
    for combo in itertools.product(*choices):
        tail, done, work, ok = {}, {}, {}, True
        for (at, _, kind, r), pick in zip(items, combo):
            if kind == "t":
                tail[pick[0]] = max(tail.get(pick[0], 0), at) + 25_000
                work.setdefault(pick[0], []).append(tail[pick[0]])
            elif r["signedAmount"] > 0:
                for p in pick:
                    tail[p] = max(tail.get(p, 0), at) + 25_000
                    done.setdefault(p, []).append(tail[p])
            else:
                p, pend = pick[0], sorted(e for e in done.get(pick[0], []) if e > at)
                if -r["signedAmount"] > len(pend):
                    ok = False
                    break
                for e in pend[r["signedAmount"]:]:
                    done[p].remove(e)
                tail[p] = max([at, *done[p], *work.get(p, [])])
        if ok:
            results.append(sum(e <= WINDOW_MS for ends in done.values() for e in ends))
    return results


class VillagerBoundsSoundnessTests(unittest.TestCase):
    def test_reviewer_counterexample(self):
        w = WINDOW_MS
        rows = [vil("a", w - 113_000, 1, (TC1, TC2)), vil("b", w - 109_000, 3, (TC1, TC2)), vil("c", w - 64_000, 1)]
        b, values = bounds(rows), exact(rows, [])
        self.assertLessEqual(b["lower"], min(values))
        self.assertGreaterEqual(b["upper"], max(values))

    def test_bounds_contain_every_assignment_on_random_cases(self):
        rng, checked = random.Random(260), 0
        for _ in range(3000):
            rows, research = [], []
            for i in range(rng.randint(1, 4)):
                producers = rng.choice([(TC1,), (TC2,), (TC1, TC2), (TC2, 30), (TC1, TC2, 30)])
                amount = rng.choice([1, 1, 2, 3, -1])
                if amount < 0:
                    producers = producers[:1]
                rows.append(vil(f"e{i}", WINDOW_MS - rng.randint(0, 200_000), amount, producers))
            for _ in range(rng.randint(0, 2)):
                research.append(tech(WINDOW_MS - rng.randint(0, 200_000), rng.choice([(TC1,), (TC2,), (TC1, TC2)])))
            rows.sort(key=lambda r: r["atMs"])
            b = bounds(rows, research)
            values = exact(rows, research)
            if b["status"] != "QUALIFIED" or not values:
                continue
            checked += 1
            self.assertLessEqual(b["lower"], min(values), (rows, research))
            self.assertGreaterEqual(b["upper"], max(values), (rows, research))
        self.assertGreater(checked, 1500)



def nominal(rows, research=()):
    return _villager_bounds(rows, list(research), CATALOG, 1, TC1, nominal_workload=True)


class NominalWorkloadModelTests(unittest.TestCase):
    def test_competing_work_occupies_its_producer_for_its_nominal_duration(self):
        b = nominal([vil("a", WINDOW_MS - 40_000, 1)], [tech(WINDOW_MS - 45_000)])
        self.assertEqual((b["version"], b["lower"], b["upper"]), ("AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1", 0, 1))
        b = nominal([vil("a", 0, 3)], [tech(0)])
        self.assertEqual((b["lower"], b["upper"]), (3, 3))

    def test_unknown_duration_or_cancelled_competing_unit_is_pending(self):
        self.assertEqual(nominal([vil("a", 0, 1)], [tech(0, tech_id=90)])["reason"], "COMPETING_WORK_DURATION_UNAVAILABLE")
        other = {"sourceEventId": "x", "atMs": 0, "unitId": 4, "signedAmount": -1, "producerObjectIds": [TC1]}
        self.assertEqual(nominal([vil("a", 0, 1), other])["reason"], "COMPETING_WORK_CANCELLATION_UNVERIFIED")

    def test_nominal_bounds_contain_every_assignment_of_the_model(self):
        rng, checked = random.Random(261), 0
        for _ in range(3000):
            rows, research = [], []
            for i in range(rng.randint(1, 4)):
                producers = rng.choice([(TC1,), (TC2,), (TC1, TC2), (TC2, 30), (TC1, TC2, 30)])
                amount = rng.choice([1, 1, 2, 3, -1])
                if amount < 0:
                    producers = producers[:1]
                rows.append(vil(f"e{i}", WINDOW_MS - rng.randint(0, 200_000), amount, producers))
            for _ in range(rng.randint(0, 2)):
                research.append(tech(WINDOW_MS - rng.randint(0, 200_000), rng.choice([(TC1,), (TC2,), (TC1, TC2)])))
            rows.sort(key=lambda r: r["atMs"])
            b, values = nominal(rows, research), exact(rows, research)
            if b["status"] != "QUALIFIED" or not values:
                continue
            checked += 1
            self.assertLessEqual(b["lower"], min(values), (rows, research))
            self.assertGreaterEqual(b["upper"], max(values), (rows, research))
            self.assertGreaterEqual(b["lower"], bounds(rows, research)["lower"])
        self.assertGreater(checked, 1500)


if __name__ == "__main__":
    unittest.main()
