"""Extract Gate and Palisade Gate foundation costs from a local game data file.

The pinned primary tech tree prices only one placement orientation of each gate
(487 Gate, 792 Palisade Gate). Recordings place the other orientations by their
own object IDs, which no pinned public source prices. This reads the game's own
data file (empires2_x2_p1.dat) with genieutils-py 0.1.2 and records, for every
gate-class object a Villager can place, its base cost and construction linkage.

The file is not committed. The extract is accepted only when the file reproduces
every explicit cost of the pinned build-exact catalogue (units, buildings and
technologies), which ties it to that build's game data. Costs are taken from the
data file only; never from names.

Build identity is read directly from the same install's game executable, which
embeds its build string ("<file version> <build> Retail ..."); the extract is
refused unless that build equals the catalogue's referenceGameBuild.

Usage: python -I scripts/extract-gate-foundation-costs.py <dat> <catalogue.json> <out.json> <AoE2DE_s.exe>
"""
from __future__ import annotations

import hashlib
import json
import re
import sys

from genieutils.datfile import DatFile

PARSER = "genieutils-py==0.1.2"
GATE_CLASS = 39
VILLAGER = 118
RESOURCES = {0: "Food", 1: "Wood", 2: "Stone", 3: "Gold"}


def listed(costs) -> dict[str, int]:
    """Every listed amount, whatever its deduction flag. Town Center stone is
    stored with flag 0 and the pinned source counts it, so the cross-check
    compares listed amounts. Gate foundation costs must all carry flag 1."""
    return {RESOURCES[c.type]: c.amount for c in costs if c.type in RESOURCES and c.amount}


def flags(costs) -> list[int]:
    return sorted({c.flag for c in costs if c.type in RESOURCES and c.amount})


def install_build(exe_path: str) -> dict:
    raw = open(exe_path, "rb").read()
    found = set(re.findall(rb"(\d+\.\d+\.\d+\.\d+) (\d{6}) Retail [ -~]{0,60}", raw))
    if len(found) != 1:
        raise SystemExit(f"expected one embedded build string, found {len(found)}")
    (version, build), = found
    text = re.search(re.escape(version + b" " + build) + rb" Retail [ -~]{0,60}", raw).group(0).decode("ascii")
    return {"executable": "AoE2DE_s.exe", "sha256": hashlib.sha256(raw).hexdigest(),
            "embeddedBuildString": text, "gameBuild": int(build), "fileVersion": version.decode("ascii")}


def main(dat_path: str, catalogue_path: str, out_path: str, exe_path: str) -> None:
    raw = open(dat_path, "rb").read()
    data = DatFile.parse(dat_path)
    catalogue = json.load(open(catalogue_path, encoding="utf-8"))
    install = install_build(exe_path)
    if install["gameBuild"] != catalogue["referenceGameBuild"]:
        raise SystemExit(f"install is build {install['gameBuild']}, catalogue is {catalogue['referenceGameBuild']}")
    gaia = data.civs[0]
    checked, mismatches = 0, []
    for section in ("units", "buildings", "technologies"):
        for key, row in catalogue[section].items():
            if not isinstance(row.get("cost"), dict):
                continue
            expected = {k: v for k, v in row["cost"].items() if v}
            if section == "technologies":
                tech = data.techs[int(key)]
                got = listed(tech.resource_costs)
            else:
                unit = gaia.units[int(key)]
                got = listed(unit.creatable.resource_costs) if unit and unit.creatable else None
            checked += 1
            if got != expected:
                mismatches.append({"section": section, "id": int(key), "catalogue": expected, "gameData": got})
    foundations = {}
    for unit_id, unit in enumerate(gaia.units):
        if unit is None or unit.class_ != GATE_CLASS or not unit.creatable or not unit.building:
            continue
        if not any(loc.unit_id == VILLAGER for loc in unit.creatable.train_locations):
            continue
        per_civ = {json.dumps(listed(c.units[unit_id].creatable.resource_costs), sort_keys=True)
                   for c in data.civs if c.units[unit_id] is not None}
        part = gaia.units[unit.building.stack_unit_id] if unit.building.stack_unit_id >= 0 else None
        foundations[str(unit_id)] = {
            "id": unit_id, "internalName": unit.name, "cost": listed(unit.creatable.resource_costs),
            "deductionFlags": flags(unit.creatable.resource_costs),
            "sameCostInEveryCivilization": len(per_civ) == 1,
            "disappearsWhenBuilt": unit.building.disappears_when_built == 1,
            "builtPartId": unit.building.stack_unit_id,
            "builtPartPlaceable": bool(part and part.creatable and any(
                loc.unit_id == VILLAGER for loc in part.creatable.train_locations)),
        }
    out = {
        "schemaVersion": "AOF_GATE_FOUNDATION_GAME_DATA_V1",
        "source": {"file": "resources/_common/dat/empires2_x2_p1.dat", "sha256": hashlib.sha256(raw).hexdigest(),
                   "datVersion": data.version, "parser": PARSER,
                   "catalogue": catalogue["sourceVersion"], "referenceGameBuild": catalogue["referenceGameBuild"],
                   "install": install},
        "catalogueCostCheck": {"checked": checked, "mismatches": mismatches},
        "foundations": foundations,
    }
    with open(out_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps(out, indent=2, sort_keys=True) + "\n")
    print(f"checked {checked} catalogue costs, {len(mismatches)} mismatches, {len(foundations)} placeable gate objects")


if __name__ == "__main__":
    main(*sys.argv[1:5])
