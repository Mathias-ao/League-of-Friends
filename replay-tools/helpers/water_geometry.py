"""Internal static water and Dock evidence. Times are recording sync elapsed."""
from __future__ import annotations

from collections import Counter, defaultdict
from hashlib import sha256
import json
import math
import re
from struct import pack

from build_order_classifier import _ids_with_role
from statistics_projector import select_entity_catalog

METHOD_VERSION = "AOF_STATIC_WATER_V1"
PRODUCER_NORMALIZER = "AOF_CANONICAL_NORMALIZER_V1_3"
PARSER_VERSION = "mgz-fast/1.0.0"

# (build, standard map, save, square dimension): core water, land, initial Gaia fish, body count.
SCOPES = {
    (185872, 140, 68.9, 120): ({1, 23}, {9, 12, 27, 100, 110, 113}, {69, 456, 458}, 4),
    (180059, 23, 68.0, 242): ({1, 22, 23}, {17, 56, 83}, {61, 457, 1141, 2625}, 1),
}
BEACH = 2
ORDER_ANCHOR_WINDOW_MS = 60_000
CARDINAL = ((0, 1), (0, -1), (1, 0), (-1, 0))
DIAGONAL = ((1, 1), (1, -1), (-1, 1), (-1, -1))


def _pending(reason):
    return {"status": "PENDING", "reason": reason}


def _position(event):
    position = event.get("position") or {}
    x, y = position.get("x"), position.get("y")
    if all(type(value) in (float, int) and math.isfinite(value) for value in (x, y)):
        return x, y
    return None


def _instance(value):
    return type(value) is int and 0 < value < 0xFFFFFFFF


def _labels(tiles, width, mask, steps):
    """Label row-major tiles by the least tile index in their component."""
    size = len(tiles)
    labels = [-1] * size
    for anchor, terrain in enumerate(tiles):
        if labels[anchor] != -1 or terrain not in mask:
            continue
        labels[anchor] = anchor
        component = [anchor]
        for tile in component:
            x, y = tile % width, tile // width
            for dx, dy in steps:
                other = (y + dy) * width + x + dx
                if 0 <= x + dx < width and 0 <= other < size and labels[other] == -1 and tiles[other] in mask:
                    labels[other] = anchor
                    component.append(other)
    return labels


def _stable_labels(tiles, width, core):
    labels = _labels(tiles, width, core, CARDINAL)
    generous = _labels(tiles, width, core | {BEACH}, CARDINAL + DIAGONAL)
    mapping = {}
    for strict, possible in zip(labels, generous):
        if strict < 0:
            continue
        if mapping.setdefault(possible, strict) != strict:
            return None
    if set(mapping) != {label for label in generous if label >= 0}:
        return None
    return labels, [mapping.get(label, -1) for label in generous]


def _grid_geometry(analysis, source):
    context = analysis["manifest"]
    header = analysis["recordingHeader"]
    settings = context["match"].get("settings") or {}
    map_data = context["initialState"]["map"]
    de = header.get("de") or {}
    width, height = map_data.get("width"), map_data.get("height")
    scope = SCOPES.get((source["gameBuild"], source["mapId"], header.get("save_version"), width))
    if (scope is None or height != width or source["parserVersion"] != PARSER_VERSION
            or settings.get("mapId") != source["mapId"] or de.get("rms_map_id") != source["mapId"]
            or settings.get("gameTypeId") != 0 or map_data.get("rmsModId") or map_data.get("rmsFileName")
            or de.get("data_mod") or de.get("data_mod_id") or (header.get("scenario") or {}).get("filename")
            or (header.get("map") or {}).get("restore_time") != 0):
        return _pending("MAP_BUILD_OR_START_UNSUPPORTED"), None
    grid = analysis.get("terrainGrid") or {}
    rows = grid.get("tiles")
    if ((grid.get("width"), grid.get("height")) != (width, height) or not isinstance(rows, list)
            or len(rows) != width * height or any(
                not isinstance(row, (tuple, list)) or len(row) != 2 or type(row[0]) is not int
                or type(row[1]) is not int or not -128 <= row[0] <= 255 or not 0 <= row[1] <= 255
                for row in rows)):
        return _pending("TERRAIN_GRID_INCOMPLETE"), None
    core, land, fish_types, expected = scope
    tiles = [raw & 255 for raw, _ in rows]
    if set(tiles) - (core | land | {BEACH}):
        return _pending("TERRAIN_TYPE_UNSUPPORTED"), None
    shoreline_types = core | {BEACH}
    if any(elevation != 0 for tile, (_, elevation) in zip(tiles, rows) if tile in shoreline_types):
        return _pending("WATER_ELEVATION_UNSUPPORTED"), None
    labels = _stable_labels(tiles, width, core)
    if labels is None:
        return _pending("CONNECTIVITY_UNRESOLVED"), None
    strict, shoreline = labels
    counts = Counter(index for index in strict if index >= 0)
    if len(counts) != expected:
        return _pending("MAP_GEOMETRY_OUT_OF_SCOPE"), None
    digest = sha256(pack("<II", width, height) + bytes(
        value for tile, (_, elevation) in zip(tiles, rows) for value in (tile, elevation)
    )).hexdigest()
    keys = {anchor: f"{METHOD_VERSION}:{digest}:{anchor}" for anchor in counts}
    objects = analysis["initialObjects"]
    id_counts = Counter(row["payload"].get("instanceId") for row in objects)
    fish = defaultdict(list)
    for row in objects:
        obj = row["payload"]
        identity = obj.get("instanceId")
        if (obj.get("ownerPlayerId") != 0 or obj.get("classId") != 30 or obj.get("objectId") not in fish_types
                or not _instance(identity) or id_counts[identity] != 1):
            continue
        point = _position(row)
        if point and 0 <= point[0] < width and 0 <= point[1] < height:
            anchor = strict[math.floor(point[1]) * width + math.floor(point[0])]
            if anchor >= 0:
                fish[anchor].append({"sourceEventId": row["eventId"], "instanceId": identity,
                                     "objectId": obj["objectId"], "position": list(point)})
    components = [
        {"componentKey": keys[anchor], "anchorTile": [anchor % width, anchor // width],
         "coreTileCount": count, "knownFishLowerBound": len(fish[anchor]), "knownFish": fish[anchor]}
        for anchor, count in sorted(counts.items())
    ]
    return {"status": "INFERRED", "geometrySha256": digest, "components": components}, (
        width, tiles, strict, shoreline, keys)


def _dock_contact(point, geometry):
    if geometry is None:
        return _pending("WATER_GEOMETRY_PENDING")
    if point is None or any(value % 1 != 0.5 for value in point):
        return _pending("DOCK_CENTRE_UNSUPPORTED")
    width, tiles, strict, shoreline, keys = geometry
    x, y = map(math.floor, point)
    if not (2 <= x < width - 2 and 2 <= y < width - 2):
        return _pending("DOCK_FOOTPRINT_OUT_OF_BOUNDS")
    footprint = [row * width + col for row in range(y - 1, y + 2) for col in range(x - 1, x + 2)]
    core = {strict[index] for index in footprint if strict[index] >= 0}
    vicinity = {shoreline[row * width + col]
                for row in range(y - 2, y + 3) for col in range(x - 2, x + 3)
                if shoreline[row * width + col] >= 0}
    if len(core) != 1 or vicinity != core or not any(tiles[index] == BEACH for index in footprint):
        return _pending("DOCK_SHORE_CONTACT_UNRESOLVED")
    return {"status": "INFERRED", "componentKey": keys[next(iter(core))]}


def _dock_sites(body, dock_types, through_ms, geometry):
    sites = {}
    for row in body["buildEvents"]:
        if row.get("buildingId") not in dock_types or not 0 <= row["atMs"] <= through_ms:
            continue
        point = _position({"position": row})
        key = (row["replaySlot"], point, row["sourceEventId"] if point is None else None)
        site = sites.setdefault(key, {
            "siteId": row["sourceEventId"], "replaySlot": row["replaySlot"],
            "position": list(point) if point else None, "placedAtMs": row["atMs"], "placements": [],
            "contact": _dock_contact(point, geometry),
        })
        site["placements"].append({"sourceEventId": row["sourceEventId"], "atMs": row["atMs"]})
    return list(sites.values())


def _orders(analysis, by_actor, through_ms):
    dock_ids = {producer for rows in by_actor.values() for producer in rows}
    target_positions = defaultdict(set)
    anchors = defaultdict(list)
    for row in analysis["actionEvents"]:
        target = row.get("targetInstanceId")
        if (row.get("sourceActionName") == "ORDER" and target in dock_ids
                and 0 <= row["timestampMs"] <= through_ms and _position(row) is not None
                and (row.get("decode") or {}).get("status") in {"partial", "complete"}):
            point = _position(row)
            actor = row["actorPlayerId"]
            target_positions[target].add(point)
            if target in by_actor.get(actor, {}):
                anchors[actor, point].append(row)
    return target_positions, anchors


def _associate(site, candidates, target_positions, site_anchors, initial_ids, conflicting_ids):
    point = tuple(site["position"])
    anchored = defaultdict(list)
    for anchor in site_anchors:
        at = anchor["timestampMs"]
        if any(0 <= at - build["atMs"] <= ORDER_ANCHOR_WINDOW_MS
               and (at, anchor["eventId"]) > (build["atMs"], build["sourceEventId"])
               for build in site["placements"]):
            anchored[anchor["targetInstanceId"]].append(anchor)
    if len(anchored) != 1:
        return _pending("DOCK_TARGET_JOIN_AMBIGUOUS" if anchored else "DOCK_TARGET_JOIN_MISSING")
    producer, anchors = next(iter(anchored.items()))
    if (producer in initial_ids or producer in conflicting_ids
            or target_positions[producer] != {point}
            or (candidates[producer]["atMs"], candidates[producer]["sourceEventId"])
            <= (site["placedAtMs"], site["siteId"])):
        return _pending("DOCK_TARGET_JOIN_CONTRADICTED")
    return {"status": "INFERRED", "producerInstanceId": producer,
            "anchorSourceEventIds": [anchor["eventId"] for anchor in anchors],
            "firstPositiveQueueSourceEventId": candidates[producer]["sourceEventId"]}


def project_water_geometry(analysis, *, through_ms: int):
    """Project one bounded source window. Standalone from Statistics and recognition."""
    if type(through_ms) is not int or through_ms < 0:
        raise ValueError("A nonnegative recording sync deadline is required")
    context = analysis["manifest"]
    header = analysis["recordingHeader"]
    map_data = context["initialState"]["map"]
    retained = analysis["source"]
    source = {"replaySha256": retained.get("replaySha256"), "extractionRunId": retained.get("extractionRunId"),
              "recordingGuid": context["match"].get("guid"), "gameBuild": (header.get("de") or {}).get("build"),
              "mapId": map_data.get("mapId"), "parserVersion": retained.get("parserVersion"),
              "normalizerVersion": analysis["canonicalVersions"].get("normalizerVersion")}
    geometry, grid = _grid_geometry(analysis, source)
    catalog = json.loads(select_entity_catalog({"source": source}).read_text(encoding="utf-8"))
    source["catalogSourceVersion"] = catalog["sourceVersion"]
    body = analysis["body"]
    observed = body.get("durationMs")
    gaps = analysis.get("economicCommandGaps") or {}
    if (type(observed) is not int or observed < through_ms
            or (not body.get("bodyParseComplete") and observed == through_ms)
            or any(type(gaps.get(kind)) is int and gaps[kind] <= through_ms
                   for kind in ("all", "placement", "queue", "production"))):
        window = _pending("COMMAND_COVERAGE_INCOMPLETE")
    elif (source["normalizerVersion"] != PRODUCER_NORMALIZER or not source["extractionRunId"]
          or not re.fullmatch(r"[a-f0-9]{64}", source["replaySha256"] or "")):
        window = _pending("SOURCE_REVISION_OR_NORMALIZER_UNSUPPORTED")
    else:
        window = {"status": "OBSERVED"}
    dock_types = _ids_with_role(catalog, "buildings", "dock")
    fish_ships = _ids_with_role(catalog, "units", "fishing_ship")
    sites = _dock_sites(body, dock_types, through_ms, grid)
    by_actor = defaultdict(dict)
    references = defaultdict(set)
    requests = []
    for row in body["productionEvents"]:
        if not 0 <= row["atMs"] <= through_ms:
            continue
        actor, building = row["replaySlot"], row.get("producerBuildingTypeId")
        dock = building in dock_types
        ids = row["producerObjectIds"] if (row["commandType"] == "DE_QUEUE"
                                           and source["normalizerVersion"] == PRODUCER_NORMALIZER) else []
        for producer in ids:
            if _instance(producer):
                references[producer].add((actor, dock))
        if not dock and row["unitId"] not in fish_ships:
            continue
        amount = row["signedAmount"]
        producer = ids[0] if dock and len(ids) == 1 and _instance(ids[0]) and type(amount) is int else None
        if producer and amount > 0:
            by_actor[actor].setdefault(producer, row)
        requests.append({"sourceEventId": row["sourceEventId"], "replaySlot": actor, "atMs": row["atMs"],
                         "unitId": row["unitId"], "signedAmount": amount, "producerBuildingTypeId": building,
                         "selectedProducerIds": ids, "producerInstanceId": producer})
    target_positions, anchors = _orders(analysis, by_actor, through_ms)
    initial_ids = {row["payload"].get("instanceId") for row in analysis["initialObjects"]}
    conflicts = {producer for producer, values in references.items() if len(values) != 1}
    sites_at = defaultdict(list)
    for site in sites:
        if site["position"]:
            sites_at[tuple(site["position"])].append(site)
    linked = {}
    for site in sites:
        contact = site["contact"]
        if window["status"] == "PENDING":
            association = window.copy()
        elif contact["status"] == "PENDING":
            association = _pending(contact["reason"])
        elif len(sites_at[tuple(site["position"])]) > 1:
            association = _pending("DOCK_SITE_OWNER_AMBIGUOUS")
        else:
            actor, point = site["replaySlot"], tuple(site["position"])
            association = _associate(site, by_actor[actor], target_positions, anchors[actor, point],
                                     initial_ids, conflicts)
        site["producerAssociation"] = association
        if association["status"] == "INFERRED":
            linked[(site["replaySlot"], association["producerInstanceId"])] = site
    for row in requests:
        site = linked.get((row["replaySlot"], row["producerInstanceId"]))
        if site and (row["atMs"], row["sourceEventId"]) > (site["placedAtMs"], site["siteId"]):
            row["attribution"] = {"status": "INFERRED", "siteId": site["siteId"],
                                  "componentKey": site["contact"]["componentKey"]}
        else:
            reason = "DOCK_SITE_JOIN_PENDING" if row["producerInstanceId"] else "DOCK_REQUEST_ALLOCATION_UNRESOLVED"
            row["attribution"] = _pending(reason)
    return {"methodVersion": METHOD_VERSION, "source": source,
            "window": {**window, "clock": "recordingSyncElapsed", "throughMs": through_ms,
                       "observedUntilMs": observed},
            "geometry": geometry, "dockSites": sites, "dockRequests": requests}
