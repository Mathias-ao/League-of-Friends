"""What a Game earned must not change with a worker release (owner, 24 December 2026).

Relationships and Reputation keep each Game's worker answer. When a kept answer is lost, or a Game is corrected, today's
worker grades the stored statistics again and must give the same grades. This guard covers what decides them. The proof is
`replay-lab/compare_grading.py`, which CI runs on genuine Games read by an earlier approved worker.

If this test fails, the grading method changed. Then do not just update the digest:
- a change that gives every earlier Game the same grades (such as a refactor) may update it, once `compare_grading.py` passes for the earlier
  approved workers;
- any other change is a new method. Keep the old one callable, let Functions choose the method by the processor that read
  the Game, and use the new one for new processors only. Regrading earlier Games is an owner decision.
"""
from hashlib import sha256
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from skirmish_detector import SKIRMISH_MIN_WINDOW_MS

GRADING = ("int_c1_preview.py", "int_c1_wiring_test.json", "int_c2a_preview.py", "int_c2b_progression.py", "social_v1_context.py",
           "social_v1_contract.py", "social_v1_inference.py", "social_v1_metric_grade_candidates.py", "social_v1_source_grades.py",
           "social_v1_source_measurements.py", "statistics_direct_shared.py",
           # The stored events that are graded, and the shape of the answer.
           "recorded_events_stream.py", "../contracts/social-v1/shared.schema.json")
DIGEST = "2ebd5494bfc48e4421567067a052f29850ee9fe8946577f5a3c76efb979cc2c0"


class GradingMethodTests(unittest.TestCase):
    def test_the_method_that_graded_earlier_games_is_unchanged(self):
        digest = sha256(f"shortest skirmish {SKIRMISH_MIN_WINDOW_MS}".encode())
        for name in GRADING:
            digest.update(name.encode() + b"\0" + (ROOT / name).read_bytes().replace(b"\r\n", b"\n") + b"\0")
        self.assertEqual(digest.hexdigest(), DIGEST)


if __name__ == "__main__":
    unittest.main()
