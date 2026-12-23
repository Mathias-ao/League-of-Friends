"""Private test data, outside the processor and worker image."""
import os
from pathlib import Path


def recordings_root():
    root = Path(os.environ.get("AOF_RECORDINGS_DIR") or Path(__file__).resolve().parents[2] / ".aof-recordings")
    if not root.is_dir():
        raise FileNotFoundError(f"Missing private recordings at {root}. Set AOF_RECORDINGS_DIR to the aof-recordings checkout")
    return root.resolve()


def lowelo():
    return recordings_root() / "current-188329-lowelo"


PINS = {
    "1v1": ("current-188329-lowelo/1v1_arabia_elo900.aoe2record",
            "8765ba9bdb4f3f3506ddf6a0229f76d697aeaca7a9bc6001da69a22ab78fa64f"),
    "2v2": ("current-188329-lowelo/2v2_arena_elo500-800.aoe2record",
            "dc9b46e42b1ad9d2422552ebf5640ba6dde5ee1fa3ff9e99ea7f13003d099f1c"),
    "4v4": ("current-188329-lowelo/4v4_arabia_elo600-700.aoe2record",
            "f79920ebecbb6eaac2047bc8ff704ee561526cb5f4eda22df363ff88c627ceeb"),
    "3v3": ("current-188329-lowelo/3v3_arabia_elo600-800.aoe2record",
            "cef669fe7d3b107edbdd43670a7a9d1f2483094151143833019e8627537efa05"),
    "FFA": ("current-188329/FFA_diplo_nomad_1.aoe2record",
            "813c38aca8c2203609e0ab7acac559cbb4fe3ecda4c518623e4f701c67f8bcaf"),
}

SOCIAL_PINS = {key: value for key, value in PINS.items() if key != "FFA"}
