"""Offline 185872 regression harness only. Never copied into the worker image."""
from hashlib import sha256
import os
from pathlib import Path
import sys
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "replay-tools"))
import recording_version

# Exact blobs in 2d04ec6adbe871d156c108a4351448efeb08f4e6, never a build-wide exception.
PINS = {
    "3f2ee71756017332182620ee9f273e249b3fe6bc61222637df26bb7a84d400ef",  # 1v1_t90-deak.aoe2record
    "f4122159245f2374ba90989501869b0f0609f2741144d9723feb6cabba631763",  # 1v1_t90-dobb.aoe2record
    "350b41c28ca9660185c3d67ecb2c11686ee7a52acf259ab5ff0510f450adc109",  # 1v1_t90-hack.aoe2record
    "ca2adc2e65bd09631438ef2508f91a1368d24eca93d1c3d25f53b622cd72c7ab",  # 1v1_t90-resi.aoe2record
    "b80aec98153eaacb92e14a7759e209d21218858f306551eb5c14b6c432b0ad05",  # 2v2_arabia.aoe2record
    "74e6f5e3dbcaaeb008a487c9c0d3a47da30ab28ed728817388260d29893aeddb",  # 2v2_chaos.aoe2record
    "e4d5126dc074bbb00893c991040b80bda19f0a45201654a920931e495d2b6931",  # 2v2_nomad.aoe2record
    "ad3d7716d8e6a52f73997812a281f1e158bd181f482fdafe8d0c5e8617d6d2d7",  # 4v4_arabia.aoe2record
    "d86ba4dfafdc430d9c125f75ca20e90dee41e27c5e207edbd5561058e41531b8",  # FFA_7.aoe2record
}


def regression_only(path):
    if sha256(path.read_bytes()).hexdigest() not in PINS:
        raise ValueError("Expected an exact pinned build-185872 regression fixture")


if __name__ == "__main__":
    if os.environ.get("K_SERVICE"):
        raise SystemExit("Local regression only")
    with patch.object(recording_version, "require_current", regression_only):
        if sys.argv[1:] == ["serve"]:
            if (os.environ.get("FUNCTIONS_EMULATOR") != "true"
                    or os.environ.get("AOF_REPLAY_WORKER_BIND", "127.0.0.1") != "127.0.0.1"
                    or not os.environ.get("AOF_REPLAY_WORKER_AUTH_TOKEN")):
                raise SystemExit("Authenticated loopback emulator required")
            from upload_worker import main
        else:
            from helpers.benchmark_upload_critical_path import main
        main()
