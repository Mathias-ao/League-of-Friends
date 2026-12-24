"""Narrow, native-only supplements for Living History's temporal measurements."""
from collections import Counter

from military_statistics import _broad_military_spend, _is_military_unit, _player_events
from resource_commitment import project_resource_commitment
from cost_attestation import project_cost_attestation

VERSION = "AOF_LIVING_HISTORY_STATISTICS_V1"
EARLY_MS = 1_200_000
INTERVAL_MS = 600_000
ECONOMY_MS = 1_800_000
REQUEST_SECTIONS = {
    "buildEvents": ("buildings", "buildingId"),
    "wallEvents": ("buildings", "buildingId"),
    "researchEvents": ("technologies", "technologyId"),
    "productionEvents": ("units", "unitId"),
}


def _covered(rows, entities, identity, duration):
    seen = set()
    for row in rows:
        event_id, clock, raw_id = row.get("sourceEventId"), row.get("atMs"), row.get(identity)
        if (not isinstance(event_id, str) or not event_id or event_id in seen
                or type(clock) is not int or clock < 0 or clock > duration
                or type(raw_id) is not int or str(raw_id) not in entities):
            return False
        seen.add(event_id)
    return True


def _queue_covered(rows, catalog, duration):
    return _covered(rows, catalog["units"], "unitId", duration) and all(
        type(row.get("signedAmount")) is int and
        row.get("requestedAmountPositive") == max(0, row["signedAmount"]) for row in rows)


AGE_EVIDENCE_VERSION = "AOF_AGE_EVIDENCE_V1"
AGE_EVIDENCE_KINDS = (("productionEvents", "unit", "unitId"), ("researchEvents", "technology", "technologyId"),
                      ("buildEvents", "building", "buildingId"), ("wallEvents", "building", "buildingId"))


def _age_evidence(rows, complete):
    """Earliest positive request clock per entity. A request can only be issued
    once its age is reached; Functions maps entities to the civilization's ages
    using the pinned tree table. Incomplete request coverage is reported, never
    filled in."""
    first = {}
    for key, kind, field in AGE_EVIDENCE_KINDS:
        for row in rows[key]:
            if key == "productionEvents" and (type(row.get("signedAmount")) is not int or row["signedAmount"] <= 0):
                continue
            clock, raw_id = row.get("atMs"), row.get(field)
            if type(clock) is int and type(raw_id) is int:
                first[kind, raw_id] = min(first.get((kind, raw_id), clock), clock)
    return {"version": AGE_EVIDENCE_VERSION, "complete": complete,
            "firstRequests": [{"kind": kind, "id": raw_id, "atMs": clock}
                              for (kind, raw_id), clock in sorted(first.items())]}


def project_living_history_statistics(manifest, body, catalog, map_presence, gaps, *, observed=None):
    """`observed` holds every recorded request. One cancelled later still proves its age."""
    duration = body["durationMs"]
    body_complete = body.get("bodyParseComplete") is True and gaps is not None
    names = tuple(REQUEST_SECTIONS)
    early_body = {key: [row for row in body[key]
                       if type(row.get("atMs")) is int and 0 <= row["atMs"] <= EARLY_MS]
                  for key in names}
    early_costs = project_resource_commitment(manifest=manifest, body=early_body, catalog=catalog)
    participants = []
    for player in manifest["participants"]:
        slot = player["playerId"]
        rows = {key: [row for row in body[key] if row.get("replaySlot") == slot] for key in names}
        coverage = {key: body_complete and _covered(rows[key], catalog[section], field, duration)
                    for key, (section, field) in REQUEST_SECTIONS.items()}
        known_actions = body_complete and gaps.get("all") is None
        production = rows["productionEvents"]
        early_production = [row for row in production
                            if type(row.get("atMs")) is not int or row["atMs"] <= ECONOMY_MS]
        queue_covered = known_actions and gaps.get("production") is None and _queue_covered(production, catalog, duration)
        queue_early_covered = (body_complete and duration >= ECONOMY_MS and
                               all(gaps.get(key, ECONOMY_MS + 1) > ECONOMY_MS for key in ("all", "production")) and
                               _queue_covered(early_production, catalog, duration))
        queue = Counter()
        for row in production if queue_covered else early_production if queue_early_covered else ():
            if row["signedAmount"] > 0 and _is_military_unit(
                    catalog, row["unitId"], row.get("producerBuildingTypeId")):
                clock = row["atMs"]
                queue[row["unitId"], clock // INTERVAL_MS, clock <= ECONOMY_MS] += row["signedAmount"]
        rooms = map_presence[str(slot)].get("buildingSectors", {})
        sector_ids = {row.get("sourceEventId") for row in rooms.get("evidence", [])}
        placements_covered = (known_actions and gaps.get("placement") is None and coverage["buildEvents"]
                              and all(row["sourceEventId"] in sector_ids for row in rows["buildEvents"]))
        costs = None
        if (queue_covered and all(coverage.values()) and gaps.get("queue") is None and gaps.get("wall") is None
                and gaps.get("placement") is None and duration >= EARLY_MS
                and all(all(type(row.get(key)) in (int, float) for key in ("x", "y", "xEnd", "yEnd"))
                        for row in rows["wallEvents"])):
            early = {name: _player_events(early_body[key], slot)
                     for name, key in zip(("builds", "walls", "research", "production"), names)}
            early_military = _broad_military_spend(catalog=catalog, **early)
            commitment = early_costs[str(slot)]
            if not (commitment["coverage"]["unpricedRequestCommands"] or early_military["unpricedMilitaryCommandAmount"]):
                costs = {"total": commitment["resourcesCommitted"]["total"],
                         "military": early_military["resources"]}
        participants.append({"replaySlot": slot, "strategicPlacementCoverage": placements_covered,
                             "requestCoverage": queue_covered, "requestCoverage30": queue_early_covered,
                             "earlyCommitment": costs,
                             "costAttestation": project_cost_attestation(body, slot, catalog, EARLY_MS, duration),
                             "ageEvidence": _age_evidence(
                                 {key: [row for row in (observed or body)[key] if row.get("replaySlot") == slot] for key in names}, bool(
                                 queue_covered and all(coverage.values()) and gaps.get("queue") is None
                                 and gaps.get("placement") is None and gaps.get("wall") is None)),
                             "militaryRequests": [{"unitId": unit, "interval": interval, "by30": by30,
                                                   "quantity": quantity}
                                                  for (unit, interval, by30), quantity in sorted(queue.items())]})
    return {"version": VERSION, "observedUntilMs": duration, "participants": participants}
