"""Source-linked command evidence for one bounded economy window.

Existing Statistics supply the clock, catalog, events and starting objects.
This optional native layer is consumed internally after source/context admission.
"""
from collections import defaultdict, deque
import math

from economy_statistics_v5 import _is_house
from map_presence import _is_town_center, home_town_center
from map_presence_v5 import (
    EXPANSION_CLUSTER_LINK_TILES, EXPANSION_HOME_RADIUS_MAP_FRACTION,
    _cluster_indices, _expansion_building_kind,
)
from opening_statistics import (
    BASE_HOUSE_POP_SUPPORT, CIV_HUNS, CIV_INCAS, CIV_POLES,
    FOLWARK_BUILDING_ID, INCA_HOUSE_POP_SUPPORT, POLISH_FOLWARK_POP_SUPPORT,
    _roles, _standard_starting_villagers, _villager_train_ms,
)

VERSION = "AOF_SHARED_ECONOMIC_EVIDENCE_V1"
WINDOW_MS = 30 * 60_000
REMOTE_KINDS = {"town_center", "mill", "lumber_camp", "mining_camp", "market", "feitoria"}


def _pending(reason):
    return {"status": "PENDING", "value": None, "reason": reason, "sourceEventIds": []}


def _qualified(value, ids):
    return {"status": "QUALIFIED", "value": value, "reason": None,
            "sourceEventIds": sorted(set(ids))}


def _point(x, y, width, height):
    if (type(x) in (int, float) and type(y) in (int, float)
            and math.isfinite(x) and math.isfinite(y) and 0 <= x < width and 0 <= y < height):
        return x, y
    return None


def _timed_rows(rows, slot):
    selected = {}
    for row in rows:
        if row.get("replaySlot") != slot:
            continue
        at = row.get("atMs")
        if type(at) is not int or at < 0:
            return None
        if at > WINDOW_MS:
            continue
        code = row.get("sourceEventId")
        if not isinstance(code, str) or not code or (code in selected and row != selected[code]):
            return None
        selected[code] = row
    # CompactProjector retains original operation order, including equal clocks.
    return list(selected.values())


def _plausible_villagers(rows, research, catalog, civ, initial_producer):
    if civ is None:
        return _pending("CIVILIZATION_UNVERIFIED")
    if rows is None or research is None:
        return _pending("QUEUE_CLOCK_OR_IDENTITY_UNVERIFIED")
    duration = _villager_train_ms(civ, catalog)
    if not any("villager" in unit.get("roleKeys", []) and type(unit.get("trainTime")) in (float, int)
               and unit["trainTime"] > 0 for unit in catalog["units"].values()):
        return _pending("VILLAGER_TRAINING_TIME_UNAVAILABLE")
    villager_rows, other_work = [], list(research)
    for row in rows:
        unit = row.get("unitId")
        if type(unit) is not int or str(unit) not in catalog["units"]:
            return _pending("UNCLASSIFIED_PRODUCTION_COMMAND")
        if "villager" in _roles(catalog, "units", unit):
            villager_rows.append(row)
        elif row.get("signedAmount") != 0:
            other_work.append(row)
    queues = defaultdict(deque)
    credited = 0
    evidence = []
    requested_producers = set()
    for row in villager_rows:
        producers = row.get("producerObjectIds") or []
        amount = row.get("signedAmount")
        if (len(producers) != 1 or type(producers[0]) is not int or producers[0] < 0
                or type(amount) is not int or abs(amount) > 500):
            return _pending("VILLAGER_QUEUE_QUANTITY_OR_PRODUCER_UNVERIFIED")
        producer = producers[0]
        building = row.get("producerBuildingTypeId")
        if building is not None and not _is_town_center(catalog, building):
            return _pending("VILLAGER_QUEUE_PRODUCER_TYPE_UNSUPPORTED")
        if producer != initial_producer and not _is_town_center(catalog, building):
            return _pending("VILLAGER_QUEUE_PRODUCER_TYPE_UNSUPPORTED")
        queue = queues[producer]
        at = row["atMs"]
        while queue and queue[0] < at:
            queue.popleft()
            credited += 1
        if amount < 0:
            if -amount > len(queue):
                return _pending("UNMATCHED_VILLAGER_CANCELLATION")
            for _ in range(-amount):
                queue.pop()
        else:
            for _ in range(amount):
                queue.append((queue[-1] if queue else at) + duration)
        if amount:
            evidence.append(row["sourceEventId"])
            requested_producers.add(producer)
    if requested_producers:
        for row in other_work:
            producers = row.get("producerObjectIds") or []
            if (not producers or any(type(p) is not int or p < 0 for p in producers)
                    or not requested_producers.isdisjoint(producers)):
                # The command stream does not reliably establish the duration
                # or remaining time of competing Town Center work.
                return _pending("COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED")
    credited += sum(end <= WINDOW_MS for queue in queues.values() for end in queue)
    return _qualified(credited, evidence)


BOUNDS_VERSION = "AOF_VILLAGER_REQUEST_BOUNDS_V1"
NOMINAL_WORKLOAD_VERSION = "AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1"


def _duration_ms(catalog, section, field, raw_id):
    value = ((catalog.get(section) or {}).get(str(raw_id)) or {}).get(field)
    return float(value) * 1000 if type(value) in (int, float) and value > 0 else None


def _villager_bounds(rows, research, catalog, civ, initial_producer, nominal_workload=False):
    """Bounds on qualified Villager requests by 30:00 (prep 02a follow-up).

    Same nominal-work request model as _plausible_villagers: a request counts
    when its modeled completion, at the civilization's nominal Villager train
    time in FIFO order on its producer, falls by 30:00. This is a definition of
    qualified requests, not a claim about Villagers actually trained.

    The command stream does not split one amount across several selected Town
    Centers. The bounds cover every admissible assignment without choosing one.
    Competing research or units on a requested Town Center have no verified
    duration, so no duration is assumed for them: they are ignored by the upper
    bound (which only adds completions) and their whole component contributes
    0 to the lower bound. Anything unclassifiable stays Pending.

    With nominal_workload (a separate, explicitly defined model, version
    NOMINAL_WORKLOAD_VERSION), competing research and units on a requested Town
    Center are part of the model: each occupies its producer for its nominal
    catalogue duration, by definition. This is a counting rule for qualified
    requests, not a claim that actual work took that long. Unknown durations and
    cancelled competing units stay Pending."""
    if civ is None:
        return _pending("CIVILIZATION_UNVERIFIED")
    if rows is None or research is None:
        return _pending("QUEUE_CLOCK_OR_IDENTITY_UNVERIFIED")
    villager_ms = _villager_train_ms(civ, catalog)
    events, villager_producers = [], set()
    for order, row in enumerate(rows):
        unit = row.get("unitId")
        if type(unit) is not int or str(unit) not in catalog["units"]:
            return _pending("UNCLASSIFIED_PRODUCTION_COMMAND")
        producers, amount = row.get("producerObjectIds") or [], row.get("signedAmount")
        if (not producers or any(type(p) is not int or p < 0 for p in producers)
                or type(amount) is not int or abs(amount) > 500):
            return _pending("PRODUCTION_QUANTITY_OR_PRODUCER_UNVERIFIED")
        if "villager" in _roles(catalog, "units", unit):
            building = row.get("producerBuildingTypeId")
            if not _is_town_center(catalog, building) and not (
                    building is None and producers == [initial_producer]):
                return _pending("VILLAGER_QUEUE_PRODUCER_TYPE_UNSUPPORTED")
            if amount < 0 and len(producers) != 1:
                return _pending("UNMATCHED_VILLAGER_CANCELLATION")
            events.append((row["atMs"], order, "villager", sorted(set(producers)), amount, row["sourceEventId"]))
            villager_producers.update(producers)
        elif amount > 0:
            duration = _duration_ms(catalog, "units", "trainTime", unit) if nominal_workload else None
            events.append((row["atMs"], order, "work", sorted(set(producers)), amount, duration))
        elif amount < 0:
            events.append((row["atMs"], order, "cancel_work", sorted(set(producers)), amount, None))
    for order, row in enumerate(research):
        producers = row.get("producerObjectIds") or []
        if not producers or any(type(p) is not int or p < 0 for p in producers):
            return _pending("COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED")
        duration = (_duration_ms(catalog, "technologies", "researchTime", row.get("technologyId"))
                    if nominal_workload else None)
        events.append((row["atMs"], len(rows) + order, "work", sorted(set(producers)), 1, duration))
    events.sort(key=lambda e: (e[0], e[1]))
    # Town Centers linked by any shared Villager command form one component.
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for _, _, kind, producers, _, _ in events:
        if kind == "villager":
            for q in producers[1:]:
                parent[find(q)] = find(producers[0])
    lower = upper = unsupported = 0
    for root in {find(q) for q in villager_producers}:
        members = {q for q in villager_producers if find(q) == root}
        mine = [e for e in events if not members.isdisjoint(e[3])]
        # Upper: pooled list scheduling on len(members) identical producers,
        # ignoring eligibility, competing work and cancellations. Each relaxation
        # can only add completions, and earliest-free assignment in arrival order
        # is optimal for equal-duration jobs with release times.
        free = [0.0] * len(members)
        for at, _, kind, _, amount, _ in mine:
            if kind == "villager" and amount > 0:
                for _ in range(amount):
                    i = min(range(len(free)), key=free.__getitem__)
                    free[i] = max(free[i], at) + villager_ms
                    upper += free[i] <= WINDOW_MS
        # Lower: one queue serializing every Villager on any member. Each modeled
        # completion is no later than here (each producer's queue is a subset of
        # this one), and each cancelled Villager removes at most one counted
        # completion. With competing work on a member, no duration is assumed
        # and the component contributes 0.
        competing = any(kind != "villager" for _, _, kind, _, _, _ in mine)
        tail, counted, cancelled, queued = 0.0, 0, 0, defaultdict(int)
        for at, _, kind, producers, amount, extra in mine:
            if kind == "cancel_work" and nominal_workload:
                return _pending("COMPETING_WORK_CANCELLATION_UNVERIFIED")
            if kind == "work" and nominal_workload:
                if extra is None:
                    return _pending("COMPETING_WORK_DURATION_UNAVAILABLE")
                tail = max(tail, at) + extra * amount
                continue
            if kind != "villager":
                continue
            if amount > 0:
                for q in producers:
                    queued[q] += amount
                for _ in range(amount):
                    tail = max(tail, at) + villager_ms
                    counted += tail <= WINDOW_MS
            else:
                if -amount > queued[producers[0]]:
                    return _pending("UNMATCHED_VILLAGER_CANCELLATION")
                queued[producers[0]] += amount
                cancelled -= amount
        if competing and not nominal_workload:
            unsupported += 1
        else:
            lower += max(0, counted - cancelled)
    ids = [e[5] for e in events if e[2] == "villager" and e[4]]
    return {"status": "QUALIFIED", "version": NOMINAL_WORKLOAD_VERSION if nominal_workload else BOUNDS_VERSION,
            "lower": lower,
            "upper": upper, "lowerUnsupportedComponents": unsupported, "reason": None,
            "sourceEventIds": sorted(set(ids))}


def _sites(rows, catalog, width, height, condition):
    if rows is None:
        return None
    sites = {}
    for row in rows:
        raw_id = row.get("buildingId")
        if type(raw_id) is not int or str(raw_id) not in catalog["buildings"]:
            return None
        kind = condition(raw_id)
        if kind is None:
            continue
        point = _point(row.get("x"), row.get("y"), width, height)
        if point is None:
            return None
        sites.setdefault(point, []).append((kind, row["sourceEventId"]))
    return sites


def project_shared_economic_evidence(manifest, body, catalog, initial_objects, map_presence, command_gaps):
    bounds = (manifest.get("initialState") or {}).get("map") or {}
    width, height = bounds.get("width"), bounds.get("height")
    timed = body.get("bodyParseComplete") is True and body.get("durationMs", 0) >= WINDOW_MS
    participants = []
    for player in manifest["participants"]:
        slot = player["playerId"]
        civ = (player.get("civilization") or {}).get("rawId")
        civ = civ if type(civ) is int and civ > 0 else None
        witnesses = map_presence[str(slot)]["startingTownCenters"]["objects"]
        home_index = 0 if len(witnesses) == 1 else home_town_center(
            [((w["position"] or {}).get("x", math.inf), (w["position"] or {}).get("y", math.inf)) for w in witnesses],
            player.get("startPosition"))
        tc = {} if home_index is None else witnesses[home_index]
        dims = type(width) is int and type(height) is int and width > 0 and height > 0
        pos = tc.get("position") or {}
        home = _point(pos.get("x"), pos.get("y"), width, height) if dims else None
        anchor_id = tc.get("sourceEventId")
        villagers = [row for row in initial_objects if row.get("payload", {}).get("ownerPlayerId") == slot
                     and "villager" in _roles(catalog, "units", row["payload"].get("objectId"))]
        ids = [row.get("eventId") for row in villagers]
        instances = [row["payload"].get("instanceId") for row in villagers]
        # Header object search is partial. Accept a matching observed standard
        # roster only. Never substitute the earlier civilization floor.
        starting = _qualified(len(ids), ids) if (civ is not None
            and len(ids) == _standard_starting_villagers(civ)
            and all(isinstance(code, str) and code for code in ids)
            and len(set(ids)) == len(ids) and all(type(i) is int and i >= 0 for i in instances)
            and len(set(instances)) == len(instances)) else _pending("STARTING_VILLAGER_HEADER_COVERAGE")
        anchor = _qualified({"x": home[0], "y": home[1]}, [anchor_id]) if (
            home is not None and isinstance(anchor_id, str) and anchor_id
        ) else _pending("INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED")
        counts = {key: _pending("OBSERVED_CLOCK_OR_BODY_INCOMPLETE") for key in
                  ("plausibleNetVillagerRequests", "additionalTownCenterSites",
                   "nominalAdditionalHousingCapacity", "remoteEconomicClusters",
                   "homeEconomicClusters", "uniqueEconomicPlacements")}
        bounds = nominal = _pending("OBSERVED_CLOCK_OR_BODY_INCOMPLETE")
        if timed:
            unresolved = command_gaps is None or command_gaps.get("all", WINDOW_MS + 1) <= WINDOW_MS
            build_gap = unresolved or command_gaps.get("placement", WINDOW_MS + 1) <= WINDOW_MS
            queue_gap = unresolved or command_gaps.get("queue", WINDOW_MS + 1) <= WINDOW_MS
            build = None if build_gap else _timed_rows(body["buildEvents"], slot)
            if queue_gap:
                counts["plausibleNetVillagerRequests"] = _pending("QUEUE_COMMAND_COVERAGE")
                bounds = nominal = _pending("QUEUE_COMMAND_COVERAGE")
            else:
                nominal = _villager_bounds(
                    _timed_rows(body["productionEvents"], slot), _timed_rows(body["researchEvents"], slot),
                    catalog, civ, tc.get("objectInstanceId"), nominal_workload=True)
                bounds = _villager_bounds(
                    _timed_rows(body["productionEvents"], slot), _timed_rows(body["researchEvents"], slot),
                    catalog, civ, tc.get("objectInstanceId"))
                counts["plausibleNetVillagerRequests"] = _plausible_villagers(
                    _timed_rows(body["productionEvents"], slot), _timed_rows(body["researchEvents"], slot),
                    catalog, civ, tc.get("objectInstanceId"))
            if not dims:
                counts.update({key: _pending("PLACEMENT_MAP_BOUNDS_UNVERIFIED") for key in counts
                               if key != "plausibleNetVillagerRequests"})
            else:
                town_sites = _sites(build, catalog, width, height,
                                    lambda raw: True if _is_town_center(catalog, raw) else None)
                economy_sites = _sites(build, catalog, width, height,
                                       lambda raw: kind if (kind := _expansion_building_kind(catalog, raw))
                                       in REMOTE_KINDS else None)
                counts["uniqueEconomicPlacements"] = (
                    _pending("ECONOMIC_PLACEMENT_COVERAGE") if economy_sites is None else
                    _qualified(len(economy_sites), [e for site in economy_sites.values() for _, e in site]))
                if home is None or not anchor_id:
                    counts["additionalTownCenterSites"] = _pending("INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED")
                    counts["remoteEconomicClusters"] = _pending("INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED")
                    counts["homeEconomicClusters"] = _pending("INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED")
                else:
                    if town_sites is None:
                        counts["additionalTownCenterSites"] = _pending("TOWN_CENTER_PLACEMENT_COVERAGE")
                    else:
                        town_sites.pop(home, None)
                        counts["additionalTownCenterSites"] = _qualified(
                            len(town_sites), [anchor_id, *(e for site in town_sites.values() for _, e in site)])
                    if economy_sites is None:
                        counts["remoteEconomicClusters"] = _pending("ECONOMIC_PLACEMENT_COVERAGE")
                        counts["homeEconomicClusters"] = _pending("ECONOMIC_PLACEMENT_COVERAGE")
                    else:
                        radius = round(EXPANSION_HOME_RADIUS_MAP_FRACTION * min(width, height), 2)
                        inside, outside = [], []
                        for point in economy_sites:
                            (inside if math.dist(home, point) < radius else outside).append(point)
                        for key, positions in (("homeEconomicClusters", inside), ("remoteEconomicClusters", outside)):
                            clusters = _cluster_indices([{"x": x, "y": y} for x, y in positions],
                                                        EXPANSION_CLUSTER_LINK_TILES)
                            counts[key] = _qualified(len(clusters), [
                                anchor_id, *(e for p in positions for _, e in economy_sites[p]),
                            ])

                def capacity(raw):
                    if civ == CIV_POLES and raw == FOLWARK_BUILDING_ID:
                        return POLISH_FOLWARK_POP_SUPPORT
                    if _is_house(catalog, raw):
                        return INCA_HOUSE_POP_SUPPORT if civ == CIV_INCAS else BASE_HOUSE_POP_SUPPORT
                    return None

                housing = _sites(build, catalog, width, height, capacity)
                if civ is None or civ == CIV_HUNS:
                    counts["nominalAdditionalHousingCapacity"] = _pending(
                        "CIVILIZATION_UNVERIFIED" if civ is None else "CIVILIZATION_HAS_NO_HOUSE_REQUIREMENT")
                elif housing is None:
                    counts["nominalAdditionalHousingCapacity"] = _pending("HOUSING_PLACEMENT_COVERAGE")
                else:
                    counts["nominalAdditionalHousingCapacity"] = _qualified(
                        sum(max(v for v, _ in site) for site in housing.values()),
                        [e for site in housing.values() for _, e in site])
        participants.append({"replaySlot": slot, "civilizationRawId": civ, "measures": {
            "startingVillagers": starting, "startingTownCenter": anchor, **counts,
        }, "villagerRequestBounds": bounds, "villagerRequestNominalWorkloadBounds": nominal})
    return {"version": VERSION, "windowMs": WINDOW_MS, "observedUntilMs": body["durationMs"],
            "participants": participants}
