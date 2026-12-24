"""Authentic canonical compatibility acceptance; not production ingestion.

Uses the existing canonical exporter/projector once for the pinned 1v1. Keep only
the verified statistics for emulator reads; never commit recordings or player names.

The canonical path reads the orders as recorded. The published statistics read corrected input
(statistics_input.py), so `uncorrected` is their ledger with only that correction off: the same as canonical.
"""
import gzip
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from parse_replay import build_payload
from recorded_events_stream import extract_recorded_events, load_analysis
from statistics_projector import project_statistics, project_statistics_from_analysis

with tempfile.TemporaryDirectory(prefix="aof-social-canonical-") as tmp:
    root = Path(tmp)
    build_payload(Path(sys.argv[1]), root / "canonical")
    statistics = project_statistics(root / "canonical", validate=False)
    events = root / "events.gz"
    metadata = extract_recorded_events(Path(sys.argv[1]), events)
    analysis = load_analysis(events, metadata, include_terrain_grid=True)
    with patch("statistics_projector.corrected_input", side_effect=ValueError("off")):
        uncorrected = project_statistics_from_analysis(analysis)
    assert "inputVersion" not in uncorrected["scope"]
    # Minimal lossless social input; source/facts/Pair Social Evidence unchanged.
    def select(statistics):
        return {**{k: statistics[k] for k in ("statisticsProjectionVersion", "source", "matchFacts", "pairSocialEvidence")},
                "participants": [{"playerId": p["playerId"]} for p in statistics["participants"]]}
    selected = {"canonical": select(statistics), "uncorrected": select(uncorrected)}
    target = Path(sys.argv[2]); target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(gzip.compress(json.dumps(selected, separators=(",", ":")).encode()))
