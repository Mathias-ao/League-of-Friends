"""Producer-side cost-coverage attestation for Living History Prosperous-Militarist.

PR #260 boundary: zero unpriced counters do not prove cost coverage, and the
consumer cannot see which catalogue the producer selected. This module records,
inside the same immutable statistics artifact, (1) the catalogue the projector
actually selected and how, and (2) per observation window, the coverage of every
positive request that enters the resource-commitment numerator or denominator.

A request is covered only when its entity exists in the selected catalogue with
an explicit, non-empty, numeric base cost. A cost whose listed amounts are all
zero is sourced as free (for example Cartography in primary data) and counted in
sourcedFree; it still contributes nothing to the total. Missing entities, a
missing or empty cost (for example Tracking) and invalid identities, clocks or
quantities are counted as unknown. Gate foundation variants are priced in the
188329 catalogue from that build's own game data (fieldProvenance cost
'game_data'; see scripts/extract-gate-foundation-costs.py); in catalogues
without that extract they stay unknown. Costs are never inferred from names.
"""
from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from opening_statistics import _line_tiles
from resource_commitment import RESOURCE_NAMES

VERSION = "AOF_COST_ATTESTATION_V1"
COMPLETE = "COMPLETE_OBSERVED_POSITIVE_REQUEST_COVERAGE"
INCOMPLETE = "INCOMPLETE"
KINDS = (
    ("productionEvents", "units", "unitId"),
    ("researchEvents", "technologies", "technologyId"),
    ("buildEvents", "buildings", "buildingId"),
    ("wallEvents", "buildings", "buildingId"),
)


def catalogue_selection(selected: Path, override: bool, build_catalogs: dict[int, Path],
                        source_build: Any) -> dict[str, Any]:
    exact = build_catalogs.get(source_build) if type(source_build) is int else None
    if override:
        mode = "EXPLICIT_OVERRIDE"
    elif exact is not None and Path(selected) == exact:
        mode = "BUILD_EXACT"
    else:
        mode = "HISTORICAL_FALLBACK"
    return {"mode": mode, "sourceGameBuild": source_build if type(source_build) is int else None,
            "sha256": hashlib.sha256(Path(selected).read_bytes()).hexdigest()}


def _explicit_cost(catalog: dict[str, Any], section: str, raw_id: Any) -> float | None:
    item = (catalog.get(section) or {}).get(str(raw_id))
    raw = item.get("cost") if isinstance(item, dict) else None
    if not isinstance(raw, dict) or not raw or any(key not in RESOURCE_NAMES for key in raw):
        return None
    if any(type(value) not in (int, float) or value < 0 for value in raw.values()):
        return None
    return float(sum(raw.values()))


def _window(rows_by_kind: dict[str, list[dict[str, Any]]], catalog: dict[str, Any],
            lower: int, upper: int, duration: int) -> dict[str, Any]:
    counts = {"positiveRequests": 0, "covered": 0, "sourcedFree": 0, "unknownCost": 0, "invalid": 0}
    by_kind: dict[str, int] = {}
    unknown_entities: set[str] = set()
    total = 0.0
    seen: set[str] = set()
    for key, section, field in KINDS:
        for row in rows_by_kind.get(key, []):
            clock = row.get("atMs")
            if type(clock) is int and lower <= clock <= duration and clock > upper:
                continue
            event_id, raw_id = row.get("sourceEventId"), row.get(field)
            valid = (isinstance(event_id, str) and event_id and event_id not in seen
                     and type(clock) is int and lower <= clock <= duration and type(raw_id) is int)
            if key == "productionEvents":
                signed = row.get("signedAmount")
                if not (type(signed) is int and row.get("requestedAmountPositive") == max(0, signed)):
                    valid = False
                elif signed <= 0:
                    # Non-positive queue changes are not requests; they are not priced.
                    if valid:
                        seen.add(event_id)
                    continue
                multiplier = signed
            elif key == "wallEvents":
                coordinates = [row.get(name) for name in ("x", "y", "xEnd", "yEnd")]
                tiles = (len(set(_line_tiles(*coordinates)))
                         if all(type(value) in (int, float) for value in coordinates) else 0)
                if tiles <= 0:
                    valid = False
                multiplier = tiles
            else:
                multiplier = 1
            if not valid:
                counts["invalid"] += 1
                continue
            seen.add(event_id)
            counts["positiveRequests"] += 1
            by_kind[key] = by_kind.get(key, 0) + 1
            cost = _explicit_cost(catalog, section, raw_id)
            if cost is None:
                counts["unknownCost"] += 1
                unknown_entities.add(f"{section}:{raw_id}")
                continue
            counts["covered"] += 1
            if cost == 0:
                counts["sourcedFree"] += 1
            total += cost * multiplier
    complete = (counts["positiveRequests"] > 0 and counts["covered"] == counts["positiveRequests"]
                and counts["unknownCost"] == 0 and counts["invalid"] == 0 and total > 0)
    value = int(total) if total.is_integer() else round(total, 3)
    return {"status": COMPLETE if complete else INCOMPLETE, **counts,
            "positiveRequestsByKind": by_kind, "coveredTotal": value,
            "unknownCostEntities": sorted(unknown_entities)}


def project_cost_attestation(body: dict[str, Any], slot: int, catalog: dict[str, Any],
                             early_ms: int, duration: int) -> dict[str, Any]:
    rows = {key: [row for row in body.get(key, []) if row.get("replaySlot") == slot]
            for key, _, _ in KINDS}
    return {"early": _window(rows, catalog, 0, min(early_ms, duration), duration),
            "whole": _window(rows, catalog, 0, duration, duration)}
