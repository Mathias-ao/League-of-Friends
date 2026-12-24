"""Recorded facts behind Distinctions, records, the composites and the Trophies.

Measurements only: times, counts and places, so every bar and window can be retuned from
stored evidence. A request is what a player ordered. A building counts as finished once
the recording shows it in use. Never claimed: a finished Wonder, a relic held, trade income,
a King's death or how a special victory was won.

Placements with their enemy progress are in mapPresence.buildingSectors, relic orders in
mapPresence.relicControl, alliances, tributes and attacks in deedEvidence.
"""
from __future__ import annotations

from collections import defaultdict
import math

import map_presence as presence
import map_presence_v4 as progress
from building_sites import building_id
from deed_evidence import AREA_ATTACKS, RELIC, _force, _steps
from map_presence_v5 import EXPANSION_CLUSTER_LINK_TILES, _cluster_indices, _expansion_zones
from opening_statistics import _line_tiles
from unit_kinds import TRADE
from unit_selections import point_of

VERSION = "AOF_HONOUR_EVIDENCE_V1"
AGES = (("feudal", 101), ("castle", 102), ("imperial", 103))
# Buildings only that age allows. A Town Center is left out: one civilization builds a second in the Feudal Age.
AGE_BUILDINGS = ({84, 87, 101, 103}, {49, 82, 104, 209}, {WONDER := 276})
VILLAGER, KING, MARKET, TRADE_CART = 83, 434, 84, 128
TRADE_TARGETS = {MARKET, 45}
STARTING_SCOUTS = {448: 1.2, 751: 1.1, 1755: 1.45}  # Dark Age speed in tiles per second.
CASTLES = {82, 1251, 1665}
KEPT_DELETIONS = {109, WONDER} | CASTLES
GARRISON_ORDER = 5
NEAR_CASTLE_TILES = 20.0
NEAR_BASE_TILES = 14.0
ROUTE_RADIUS_TILES = 6
GROUND_MINUTES = (5, 10, 15, 20, 30)
ECONOMY_MINUTES = (20, 30, 45)
MINUTE = 60_000


def _first_uses(own, builds, row):
    """When the player placed a building only this age allows, or asked for the next age."""
    kinds, following = dict(zip((101, 102, 103), zip(AGE_BUILDINGS, (102, 103, None))))[row["technologyId"]]
    return [build["atMs"] for build in builds if build["buildingId"] in kinds and build["atMs"] > row["atMs"]] + [
        later["atMs"] for later in own.ages if later["technologyId"] == following]


def age_used_later(reading):
    """Whether a player used an age after its age-up seemed cancelled: something else was cancelled then."""
    owners = {id(own): player for player, own in reading.production.items()}
    return lambda own, row: bool(_first_uses(
        own, [build for build in reading.builds if build["replaySlot"] == owners[id(own)]], row))


def _ages(own, builds, end):
    """The age-ups that stood. Unknown time for a civilization whose bonus text leaves it open, with a
    Portuguese ally, and with a handicap, which changes every speed.

    `mayStartLaterMs`: a unit still in training can have held it up. `firstUseAtMs`: the first building of that age.
    """
    result = []
    for age, technology in AGES:
        row = next((row for row in own.ages if row["technologyId"] == technology), None)
        if row is None:
            continue
        used = _first_uses(own, builds, row)
        # Used later without another click: the cancellation must have been for something else.
        if row["cancelledAtMs"] is not None and not used:
            continue
        time = own.age_times.get(technology)
        arrival = None if time is None else row["startsAtMs"] + time
        result.append({"age": age, "requestedAtMs": row["atMs"], "startsAtMs": row["startsAtMs"], "requests": row["requests"], "researchMs": time,
                       "arrivalAtMs": arrival, "mayStartLaterMs": row["mayStartLaterMs"],
                       "unclearCancellation": row["unclearCancellation"] or row["cancelledAtMs"] is not None,
                       "firstUseAtMs": min(used, default=None),
                       "reached": None if arrival is None else arrival <= end, "sourceEventId": row["sourceEventId"]})
    return result


def _research(own, research, end):
    """Every technology that was not cancelled, once.

    `doneByAtMs` waits for the unit in training and the research ordered before it, so it is the latest it can finish.
    """
    counts, stood = defaultdict(int), own.technologies()
    for row in research:
        counts[row["technologyId"]] += 1
    unknown = [{"technologyId": technology, "requestedAtMs": at, "requests": counts[technology], "doneByAtMs": None, "done": None}
               for technology, at in own.unknown.items()]
    return sorted([*unknown, *({"technologyId": technology, "requestedAtMs": item["askedAtMs"], "requests": counts[technology],
                    "doneByAtMs": item["end"] + item["holdMs"] if own.known else None,
                    "done": item["end"] + item["holdMs"] <= end if own.known else None}
                   for technology, item in stood.items())], key=lambda row: (row["requestedAtMs"], row["technologyId"] or 0))


def _buildings(player, production, research, garrisons, starting, sites, rows, reading):
    used = {}

    def use(instance, kind, at):
        row = used.setdefault(instance, {"kind": None, "first": at, "last": at, "units": {}, "research": 0})
        row["kind"] = row["kind"] or kind
        row["last"] = at
        return row

    events = sorted([(row["atMs"], 0, row) for row in production] + [(row["atMs"], 1, row) for row in research]
                    + [(at, 2, instance) for at, instance in garrisons], key=lambda item: item[:2])
    for at, sort, row in events:
        if sort == 2:
            known = starting.get(row) or (building_id(sites.exact[row]["buildingId"]) if row in sites.exact else None)
            if known is not None or row in used:
                use(row, known, at)
            continue
        for instance in row["producerObjectIds"]:
            entry = use(instance, starting.get(instance) or (row.get("producerBuildingTypeId") if sort == 0 else None), at)
            if sort:
                entry["research"] += 1
            elif row["requestedAmountPositive"]:
                unit = entry["units"].setdefault(row["unitId"], {"unitId": row["unitId"], "amount": 0, "firstAtMs": at, "lastAtMs": at})
                # One request over several buildings does not say how it was divided.
                unit["amount"] += row["requestedAmountPositive"] if len(row["producerObjectIds"]) == 1 else 0
                unit["shared"] = unit.get("shared", 0) + (row["requestedAmountPositive"] if len(row["producerObjectIds"]) > 1 else 0)
                unit["lastAtMs"] = at
    result = []
    for instance, entry in sorted(used.items(), key=lambda item: (item[1]["first"], item[0])):
        kind = entry["kind"]
        if kind is None and instance in sites.exact:
            kind = building_id(sites.exact[instance]["buildingId"])
        start = instance in starting
        site, basis, candidates = (None, "STARTING", 1) if start else (
            sites.find(instance, player, kind, entry["first"]) if kind is not None else (None, None, 0))
        row = {"instanceId": instance, "buildingId": kind, "siteBasis": basis, "candidateSites": candidates,
               "siteSourceEventId": site and site["sourceEventId"], "firstUsedAtMs": entry["first"], "lastUsedAtMs": entry["last"],
               "units": list(entry["units"].values()), "researchRequests": entry["research"]}
        if site and kind in CASTLES:
            near = [(order["at"], True, order["units"]) for order in rows if order["at"] >= entry["first"]
                    and _strike(order, reading.relations) and math.dist(order["point"], (site["x"], site["y"])) <= NEAR_CASTLE_TILES]
            row["attacksNear"] = {**_force(near), "steps": _steps(near)}
        result.append(row)
    return result


def _strike(row, relations):
    if row["civilian"]:
        return False
    if row["name"] == "ORDER":
        return row["target"] not in (None, 0, row["actor"]) and relations.stance(row["actor"], row["target"], row["ordinal"]) != "ALLY"
    return row["name"] in AREA_ATTACKS


def _trade(events, reading, production, builds, sites):
    """Trade units sent to another player's Market or Dock, by gather point or by a direct order."""
    markets = [row for row in builds if row["buildingId"] in TRADE_TARGETS]
    trains = defaultdict(list)
    for row in production:
        if row["unitId"] in (TRADE_CART, 17) and row["requestedAmountPositive"]:
            trains[row["sourceEventId"]].append(row)
    seen, rally, result = set(), {}, []

    def partner(event, target):
        site = sites.exact.get(target)
        if site is None:
            point = point_of(event)
            near = [row for row in markets if point and math.dist(point, (row["x"], row["y"])) <= .6 and row["atMs"] <= event["timestampMs"]]
            site = near[-1] if near and len({row["replaySlot"] for row in near}) == 1 else None
        if site is None or site["buildingId"] not in TRADE_TARGETS or site["replaySlot"] == event["actorPlayerId"]:
            return None
        return site

    def add(event, site, basis, units, producers=()):
        own = [row for row in markets if row["replaySlot"] == event["actorPlayerId"] and row["buildingId"] == site["buildingId"]
               and row["atMs"] <= event["timestampMs"]]
        # The Market that trained the carts where it is known, otherwise the player's nearest.
        own = [sites.exact[unit] for unit in producers if unit in sites.exact] or own
        result.append({"playerId": event["actorPlayerId"], "partnerPlayerId": site["replaySlot"], "atMs": event["timestampMs"],
                       "allied": reading.relations.allied(event["actorPlayerId"], site["replaySlot"], event["operationOrdinal"]),
                       "basis": basis, "units": units, "buildingId": site["buildingId"],
                       "distanceTiles": round(min(math.dist((row["x"], row["y"]), (site["x"], site["y"])) for row in own), 1)
                       if own else None, "sourceEventId": event["eventId"]})

    for event, (units, _) in zip(events, reading.selections):
        name = event["sourceActionName"]
        if name == "GATHER_POINT":
            site = partner(event, (event.get("payload") or {}).get("target_id"))
            for unit in units:
                rally[unit] = site
        elif name == "ORDER" and units:
            site = partner(event, event.get("targetInstanceId"))
            carts = [unit for unit in units if reading.kinds.get(unit) == TRADE] if site else ()
            if carts and reading.relations.stance(event["actorPlayerId"], site["replaySlot"], event["operationOrdinal"]) == "ALLY":
                fresh = [unit for unit in carts if (unit, site["sourceEventId"]) not in seen]
                seen.update((unit, site["sourceEventId"]) for unit in carts)
                add(event, site, "ORDER", len(carts))
                result[-1]["newUnits"] = len(fresh)
        for row in trains.get(event["eventId"], ()):
            targets = {(rally.get(unit) or {}).get("sourceEventId") for unit in row["producerObjectIds"]}
            if len(targets) == 1 and None not in targets:
                add(event, rally[row["producerObjectIds"][0]], "GATHER_POINT", row["requestedAmountPositive"], row["producerObjectIds"])
    return result


def _entry(start, end, centre, radius):
    """How far along a straight walk a circle is entered, in tiles, or None."""
    length = math.dist(start, end)
    if math.dist(start, centre) <= radius:
        return 0.0
    if not length:
        return None
    ux, uy = (end[0] - start[0]) / length, (end[1] - start[1]) / length
    along = (centre[0] - start[0]) * ux + (centre[1] - start[1]) * uy
    side = radius ** 2 - (centre[0] - start[0] - along * ux) ** 2 - (centre[1] - start[1] - along * uy) ** 2
    if side < 0:
        return None
    entered = along - math.sqrt(side)
    return entered if 0 <= entered <= length else None


def _scouting(player, scout, events, reading, end):
    """The starting Scout's earliest possible arrival in each opponent's base, walking straight from order to order.

    An order replaced before that is no arrival. After automatic scouting its place is unread.
    """
    (number, (place, speed)), at, target, automatic = scout, 0, None, None
    first = {}

    def entry(other):
        return first.setdefault(other, {"playerId": other, "scoutOrderedAtMs": None, "scoutArrivalAtMs": None,
                                        "scoutNearArrivalAtMs": None, "otherOrderedAtMs": None})

    def walk(until):
        nonlocal place
        if target is None:
            return
        reach = min(math.dist(place, target), (until - at) / 1000 * speed)
        length = math.dist(place, target)
        stop = target if reach >= length else tuple(a + (b - a) * reach / length for a, b in zip(place, target))
        for other, zones in reading.zones.items():
            if other == player:
                continue
            for zone in zones:
                for key, radius in (("scoutArrivalAtMs", zone["radiusTiles"]), ("scoutNearArrivalAtMs", NEAR_BASE_TILES)):
                    entered = _entry(place, stop, (zone["x"], zone["y"]), radius)
                    if entered is not None:
                        when = max(round(at + entered / speed * 1000), zone["activeFromMs"])
                        if when <= until and (entry(other)[key] is None or when < entry(other)[key]):
                            entry(other)[key] = when
        place = stop

    for event, (units, _) in zip(events, reading.selections):
        if number not in units or automatic is not None:
            continue
        point, name = point_of(event), event["sourceActionName"]
        if name == "DE_AUTOSCOUT":
            walk(event["timestampMs"])
            automatic, target = event["timestampMs"], None
        elif point and name in {"MOVE", "ORDER", "PATROL", "DE_ATTACK_MOVE"}:
            walk(event["timestampMs"])
            at, target = event["timestampMs"], point
    walk(end)
    for row in reading.rows:
        if row["actor"] != player:
            continue
        for other in row["inside"]:
            if other != player:
                key = "scoutOrderedAtMs" if number in row["all"] else "otherOrderedAtMs"
                if (row["all"] or row["unread"]) and entry(other)[key] is None:
                    entry(other)[key] = row["at"]
    return {"automaticFromMs": automatic, "bases": [
        {**first[other], "opponent": reading.relations.stance(player, other, 0) != "ALLY"} for other in sorted(first)]}


class _Ground:
    """Map tiles crossed on the straight lines between a player's own orders, one integer per map row."""

    def __init__(self, width, height):
        self.width, self.height, self.rows, self.segments = width, height, [0] * height, set()

    def cross(self, start, end):
        key = tuple(round(value) for value in (*start, *end))
        if key in self.segments:
            return
        self.segments.add(key)
        for x, y in _line_tiles(*start, *end):
            if 0 <= x < self.width and 0 <= y < self.height:
                self.rows[y] |= 1 << x

    def percent(self, radius=0):
        full, near = (1 << self.width) - 1, [0] * self.height
        for offset in range(-radius, radius + 1):
            reach = int(math.sqrt(radius * radius - offset * offset))
            for y, row in enumerate(self.rows):
                if row and 0 <= y + offset < self.height:
                    wide = row
                    for step in range(1, reach + 1):
                        wide |= row << step | row >> step
                    near[y + offset] |= wide & full
        return round(100 * sum(row.bit_count() for row in near) / (self.width * self.height), 2)


def _ground(events, selections, objects, players, width, height, end):
    ground = {player: _Ground(width, height) for player in players}
    places = {row["payload"]["instanceId"]: (row["position"]["x"], row["position"]["y"]) for row in objects
              if row["payload"].get("ownerPlayerId") in ground and row.get("position")}
    result = {player: [] for player in players}
    marks = list(GROUND_MINUTES)

    def close(until):
        while marks and until > marks[0] * MINUTE:
            minute = marks.pop(0)
            for player, area in ground.items():
                result[player].append({"minute": minute, "crossedPercent": area.percent(),
                                       "nearPercent": area.percent(ROUTE_RADIUS_TILES)})

    for event, (units, _) in zip(events, selections):
        close(event["timestampMs"])
        if not marks:
            break
        point = point_of(event)
        if point is None or event["sourceActionName"] not in {"MOVE", "ORDER", "PATROL", "DE_ATTACK_MOVE", "BUILD"}:
            continue
        area = ground[event["actorPlayerId"]]
        for start in {places.get(unit, point) for unit in units} or {point}:
            area.cross(start, point)
        for unit in units:
            places[unit] = point
    close(end)
    return result


def _walls(rows, player, participants, anchors):
    seen, result = set(), []
    for row in rows:
        fresh = set(_line_tiles(row["x"], row["y"], row["xEnd"], row["yEnd"])) - seen
        seen |= fresh
        if not fresh:
            continue
        near = [progress._relative_position(player, x, y, participants=participants, anchors=anchors) for x, y in fresh]
        result.append({"atMs": row["atMs"], "newTiles": len(fresh),
                       "newTilesInOwnHalf": None if None in near else sum(place["enemyProgressPercent"] < 50 for place in near)})
    return result


def _gold(catalog, section, raw_id):
    cost = (catalog[section].get(str(raw_id)) or {}).get("cost")
    return None if cost is None else cost.get("Gold", 0)


def _sites(rows):
    """The first placement on each site. A retry on the same spot is not another building."""
    first = {}
    for row in rows:
        first.setdefault((row["replaySlot"], building_id(row["buildingId"]), row["x"], row["y"]), row)
    return list(first.values())


def _gold_influence(clusters, infrastructure, participants):
    """Each player's deposit-weighted share, as in mapPresence.goldControl, unclaimed deposits included."""
    total = sum(cluster["mineCount"] for cluster in clusters)
    shares = dict.fromkeys(participants, 0.0)
    for cluster in clusters:
        scores, _ = progress._gold_scores(cluster, infrastructure, participants=participants)
        claimed = sum(scores.values())
        for player, score in scores.items():
            shares[player] += cluster["mineCount"] * score / claimed if claimed else 0
    return {player: round(100 * share / total, 2) if total else None for player, share in shares.items()}


def _economy(minute, body, reading, *, manifest, catalog, objects, anchors, clusters, width, height):
    """The composites' measures up to one minute, for every player."""
    until, participants, production = minute * MINUTE, presence._participants(manifest), reading.production
    builds = _sites([row for row in reading.builds if row["atMs"] <= until])
    influence = _gold_influence(clusters, progress._gold_infrastructure(
        manifest=manifest, catalog=catalog, initial_objects=objects, build_events=builds, anchors=anchors), participants)
    result = {}
    for player in participants:
        own = [row for row in builds if row["replaySlot"] == player]
        requests = [row for row in body["productionEvents"] if row["replaySlot"] == player and row["atMs"] <= until]
        cancelled = defaultdict(int)
        for row in production[player].cancelled:
            cancelled[row["key"]] += row["atMs"] <= until
        techs = {technology for technology, item in production[player].technologies().items() if item["askedAtMs"] <= until}
        techs |= {technology for technology, at in production[player].unknown.items() if at <= until}
        techs |= {row["technologyId"] for row in production[player].ages if row["atMs"] <= until and row["cancelledAtMs"] is None}
        zones = _expansion_zones(player, own, catalog=catalog, participants=participants, anchors=anchors, width=width, height=height)
        mines = [row for zone in zones["zones"] for row in zone["buildings"] if row["kind"] == "mining_camp" and any(
            presence._influence_contribution("mining_camp", math.dist((row["x"], row["y"]), (c["x"], c["y"]))) > 0 for c in clusters)]
        carts = [row for row in requests if row["unitId"] == TRADE_CART]
        others = [(row["signedAmount"], _gold(catalog, "units", row["unitId"])) for row in requests if row["unitId"] != TRADE_CART]
        others += [(-count, _gold(catalog, "units", number)) for (sort, number), count in cancelled.items() if sort == "unit" and number != TRADE_CART]
        prices = [_gold(catalog, "technologies", tech) for tech in techs] + [_gold(catalog, "buildings", row["buildingId"]) for row in own]
        priced = all(type(amount) is int and cost is not None for amount, cost in others) and None not in prices
        result[player] = {
            "minute": minute, "goldInfluencePercent": influence[player],
            "remoteZones": zones["count"] if zones["status"] == "ok" else None,
            "remoteGoldZones": len(_cluster_indices(mines, EXPANSION_CLUSTER_LINK_TILES)) if zones["status"] == "ok" else None,
            "goldCommittedWithoutTradeCarts": sum(amount * cost for amount, cost in others) + sum(prices) if priced else None,
            "tradeCartRequests": sum(row["signedAmount"] for row in carts) - cancelled["unit", TRADE_CART] if all(type(row["signedAmount"]) is int for row in carts) else None,
            "tradeCartsFeasible": production[player].made("unit", TRADE_CART, until) if production[player].known else None,
            "marketSites": sum(row["buildingId"] == MARKET for row in own),
        }
    return result


def _kings(events, reading, objects, starting_kinds, sites):
    """Orders that send a King into another player's building. The King's fate is not recorded."""
    owners = {row["payload"]["instanceId"]: row["payload"]["ownerPlayerId"] for row in objects if row["payload"].get("objectId") == KING}
    shelters, last = [], {}
    for event, (units, _) in zip(events, reading.selections):
        for king in set(units) & owners.keys():
            for row in shelters:
                if row["kingInstanceId"] == king and row["nextKingOrderAtMs"] is None:
                    row["nextKingOrderAtMs"] = event["timestampMs"]
            last[king] = event["timestampMs"]
            if event["sourceActionName"] != "SPECIAL" or (event.get("payload") or {}).get("order_id") != GARRISON_ORDER:
                continue
            target = event.get("targetInstanceId")
            host = reading.owner(target, event["operationOrdinal"])
            if host in (None, 0, owners[king]) or event["actorPlayerId"] != owners[king]:
                continue
            shelters.append({"kingInstanceId": king, "playerId": owners[king], "hostPlayerId": host, "atMs": event["timestampMs"],
                             "allied": reading.relations.allied(owners[king], host, event["operationOrdinal"]),
                             "buildingId": starting_kinds.get(target) or (
                                 building_id(sites.exact[target]["buildingId"]) if target in sites.exact else None),
                             "sourceEventId": event["eventId"], "nextKingOrderAtMs": None})
    return ([{"playerId": owner, "instanceId": king, "lastOrderAtMs": last.get(king)} for king, owner in sorted(owners.items())], shelters)


def _wonders(events, reading, builds, sites, deleted):
    result = []
    for site in _sites([row for row in builds if row["buildingId"] == WONDER]):
        instances = {number for number, row in sites.exact.items() if (row["x"], row["y"], row["replaySlot"]) == (site["x"], site["y"], site["replaySlot"])}
        workers, last, attacks = set(), site["atMs"], []
        for event, (units, _) in zip(events, reading.selections):
            here = event["sourceActionName"] == "BUILD" and point_of(event) == (site["x"], site["y"])
            if not here and event.get("targetInstanceId") not in instances:
                continue
            if event["actorPlayerId"] == site["replaySlot"]:
                workers.update(units)
                last = event["timestampMs"]
            elif event["sourceActionName"] == "ORDER" and reading.relations.stance(
                    event["actorPlayerId"], site["replaySlot"], event["operationOrdinal"]) != "ALLY":
                attacks.append({"playerId": event["actorPlayerId"], "atMs": event["timestampMs"], "units": len(units)})
        result.append({"playerId": site["replaySlot"], "placedAtMs": site["atMs"], "sourceEventId": site["sourceEventId"],
                       "x": site["x"], "y": site["y"], "unitsOrderedToBuild": len(workers), "lastBuildOrderAtMs": last,
                       "attackOrders": attacks, "deletedAtMs": next((row["atMs"] for row in deleted if row["instanceId"] in instances), None)})
    return result


def project_honour_evidence(analysis, reading, *, manifest, catalog):
    body, events, objects = analysis["body"], analysis["actionEvents"], analysis["initialObjects"]
    bounds = manifest["initialState"]["map"]
    width, height, end = bounds["width"], bounds["height"], body["durationMs"]
    participants, anchors = presence._participants(manifest), presence._home_anchors(manifest, catalog, objects)
    starting, sites = reading.starting, reading.sites
    clusters = presence._gold_clusters(objects)
    ground = _ground(events, reading.selections, objects, participants, width, height, end)
    economy = [_economy(minute, body, reading, manifest=manifest, catalog=catalog, objects=objects, anchors=anchors, clusters=clusters,
                        width=width, height=height) for minute in ECONOMY_MINUTES if minute * MINUTE <= end]
    garrisons, deletions = defaultdict(list), defaultdict(list)
    for event in events:
        name, player = event["sourceActionName"], event["actorPlayerId"]
        if name == "SPECIAL" and (event.get("payload") or {}).get("order_id") == GARRISON_ORDER:
            if reading.owner(event.get("targetInstanceId"), event["operationOrdinal"]) == player:
                garrisons[player].append((event["timestampMs"], event["targetInstanceId"]))
        elif name == "DELETE":
            for instance in event["objectInstanceIds"]:
                deletions[player].append((event["timestampMs"], instance))
    trade = _trade(events, reading, body["productionEvents"], reading.builds, sites)
    players, all_deleted = [], []
    for row in manifest["participants"]:
        player = row["playerId"]
        production, research, builds, walls = ([item for item in rows if item["replaySlot"] == player] for rows in
                                               (body["productionEvents"], body["researchEvents"], reading.builds, reading.walls))
        own = reading.production[player]
        buildings = _buildings(player, production, research, garrisons[player], starting, sites,
                               [item for item in reading.rows if item["actor"] == player], reading)
        kinds = {**{number: building_id(site["buildingId"]) for number, site in sites.exact.items()},
                 **{item["instanceId"]: item["buildingId"] for item in buildings}, **starting}
        deleted = [{"instanceId": instance, "buildingId": kinds[instance], "atMs": at, "starting": instance in starting}
                   for at, instance in deletions[player] if kinds.get(instance) in KEPT_DELETIONS]
        all_deleted += deleted
        scouts = [(item["payload"]["instanceId"], ((item["position"]["x"], item["position"]["y"]), STARTING_SCOUTS[item["payload"]["objectId"]]))
                  for item in objects if item["payload"].get("ownerPlayerId") == player and item["payload"].get("objectId") in STARTING_SCOUTS]
        players.append({
            "playerId": player, "ages": _ages(own, builds, end),
            "research": _research(own, research, end),
            "unitRequests": [{"unitId": item["unitId"], "atMs": item["atMs"], "amount": item["signedAmount"],
                              "buildings": len(item["producerObjectIds"])} for item in production if item["unitId"] != VILLAGER],
            "cancellations": [{item["key"][0] + "Id": item["key"][1], "atMs": item["atMs"]}
                              for item in own.cancelled],
            "buildings": buildings, "deletedBuildings": deleted,
            "scouting": _scouting(player, scouts[0], events, reading, end) if len(scouts) == 1 else None,
            "ground": ground[player], "walls": _walls(walls, player, participants, anchors),
            "economy": [marks[player] for marks in economy],
            "trade": [{key: value for key, value in item.items() if key != "playerId"} for item in trade if item["playerId"] == player],
        })
    kings, shelters = _kings(events, reading, objects, starting, sites)
    return {
        "version": VERSION, "observedUntilMs": end, "limits": reading.limits, "unreadPlacements": reading.unread_placements,
        "relicsOnMap": sum(row["payload"].get("objectId") == RELIC and row["payload"].get("ownerPlayerId") == 0 for row in objects),
        "goldDepositsOnMap": sum(cluster["mineCount"] for cluster in clusters),
        "players": players, "kings": kings, "kingShelterOrders": shelters,
        "wonders": _wonders(events, reading, reading.builds, sites, all_deleted),
    }
