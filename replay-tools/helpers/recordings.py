"""Private test data, outside the processor and worker image."""
import os
from pathlib import Path


def recordings_root():
    root = Path(os.environ.get("AOF_RECORDINGS_DIR") or Path(__file__).resolve().parents[2] / ".aof-recordings")
    if not root.is_dir():
        raise FileNotFoundError(f"Missing private recordings at {root}. Set AOF_RECORDINGS_DIR to the aof-recordings checkout")
    return root.resolve()


def fixtures():
    return recordings_root() / "fixtures"
