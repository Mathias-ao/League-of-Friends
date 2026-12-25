"""Recorded facts behind Opening Mastery, the Schools and Town Center discipline.

Measurements only, for the first 40 minutes. Production is an estimate: what a player ordered, made
one after another. `villagersSeen` is what the recording proves was made (14b, section 2). Never claimed: food
from a deer, fish caught or lost, or that a landed army survived.
"""
from __future__ import annotations

import bisect
from collections import Counter, defaultdict
import math

import map_presence as presence
from building_sites import building_id, first_on_ground
from deed_evidence import AREA_ATTACKS
from match_facts import _WATER, _landmasses
from production_timeline import runs
from unit_kinds import FIGHTER, FISHING, VILLAGER
from unit_selections import point_of

VERSION = "AOF_OPENING_EVIDENCE_V1"
MINUTE = 60_000
VILLAGERS = (83, 293)
UNTIL_MS = 40 * MINUTE
SEEN_MINUTES = range(1, 41)
DOCK, FISH_TRAP, TRANSPORT, DONJON, MAX_DEER_TC_TILES = 45, 199, 545, 1665, 9.0
# A building appears a moment after the order. Larger numbers are misreadings.
ORDER_DELAY_MS, NUMBER_LIMIT = 2_000, 1 << 24
ANIMAL, SHORE_FISH, FISH = 70, 69, {53, 69, 455, 456, 457, 458, 459}
GARRISON_ORDER = 5
PAUSE_MS = 60_000
FIRST_UNIT_MS = 23_000
CLICK_MS = 2_000
SCOUT_ROUTE_TILES = 10.0
# Ships also pass shallows, beaches, ice and the water under a bridge. Two ponds count as apart
# only when none of these joins them. Names from aoc-reference-data, as in match_facts.
_SHIPS_MAY_PASS = _WATER | {2, 4, 26, 28, 35, 37, 51, 52, 53, 54, 59, 90, 91, 93, 94, 101, 107, 108, 109}


class _Water:
    """Bodies of water and landmasses of the starting map, or nothing when its terrain is not at hand."""

    def __init__(self, grid):
        size, tiles = (grid or {}).get("width"), (grid or {}).get("tiles") or []
        self.known = type(size) is int and size > 0 and len(tiles) == size * size
        if not self.known:
            return
        self.size, self.kinds = size, [tile[0] & 255 for tile in tiles]
        self.land = _landmasses(self.kinds, size, _WATER)
        self.any = any(kind in _WATER for kind in self.kinds)
        self.water = _landmasses(self.kinds, size, frozenset(range(256)) - _SHIPS_MAY_PASS) if self.any else [-1] * len(tiles)
        self.tiles = Counter(label for label, kind in zip(self.water, self.kinds) if kind in _WATER)

    def _index(self, point):
        x, y = int(point[0]), int(point[1])
        return y * self.size + x if 0 <= x < self.size and 0 <= y < self.size else None

    def is_water(self, point):
        index = self._index(point)
        return index is not None and self.kinds[index] in _WATER

    def body(self, point, reach=0):
        """The body of water at a point, or the one most of the tiles around a Dock belong to."""
        found = Counter()
        for dx in range(-reach, reach + 1):
            for dy in range(-reach, reach + 1):
                index = self._index((point[0] + dx, point[1] + dy))
                if index is not None and self.kinds[index] in _WATER:
                    found[self.water[index]] += 1
        return found.most_common(1)[0][0] if found else None

    def landmass(self, point, reach=3):
        """The landmass at a point. Units are often unloaded by a click on the shore."""
        index = self._index(point)
        if index is not None and self.land[index] != -1:
            return self.land[index]
        near = [(dx * dx + dy * dy, self.land[at]) for dx in range(-reach, reach + 1) for dy in range(-reach, reach + 1)
                if (at := self._index((point[0] + dx, point[1] + dy))) is not None and self.land[at] != -1]
        return min(near)[1] if near else None


def _number_times(events, reading):
    """([highest object number seen so far], [when]). The game numbers objects in the order they appear, so
    everything with a lower number was there by then. None when a building contradicts that."""
    numbers, times, sights, moved = [], [], {}, set()
    for event, (units, _) in zip(events, reading.selections):
        if event["sourceActionName"] in {"MOVE", "ORDER", "BUILD"}:
            moved.update(units)
        for number in (*units, event.get("targetInstanceId")):
            if type(number) is int and 0 < number < NUMBER_LIMIT:
                sights.setdefault(number, event["timestampMs"])
                if not numbers or number > numbers[-1]:
                    numbers.append(number)
                    times.append(event["timestampMs"])
    placed = {}
    for row in reading.builds:
        placed[row["x"], row["y"]] = min(row["atMs"], placed.get((row["x"], row["y"]), row["atMs"]))
    # A Villager attacked in the middle of their Farm can look like that Farm.
    latest, buildings = 0, sorted(((number, row) for number, row in reading.sites.exact.items() if number not in moved), reverse=True)
    for number in sorted(sights):
        while buildings and buildings[-1][0] < number:
            row = buildings.pop()[1]
            latest = max(latest, placed[row["x"], row["y"]])
        if latest > sights[number] + ORDER_DELAY_MS:
            return None
    return numbers, times


def _seen(events, reading, initial, players, end):
    """(New Villagers that had appeared by each mark, how that is proven).

    A Villager is known by an order only a Villager can take, at any time. It counts from the first moment
    something with its number or a higher one was seen, or from its own first order where the numbers fail.
    """
    first_building = min(reading.sites.exact, default=NUMBER_LIMIT)
    # The header leaves out some starting units. Nothing is trained this early, and what has a lower number than
    # another starting object is a starting unit too.
    starting = max((*(unit for event, (units, _) in zip(events, reading.selections) if event["timestampMs"] < FIRST_UNIT_MS
                      for unit in units if unit not in reading.producers), *(number for number in initial if number < first_building)), default=0)
    built = defaultdict(set)
    kinds = {row["sourceEventId"]: row["buildingId"] for row in reading.builds}
    for event, (units, _) in zip(events, reading.selections):
        for unit in units if event["eventId"] in kinds else ():
            built[unit].add(kinds[event["eventId"]])
    # Serjeants build Donjons too.
    workers = {unit for unit, kind in reading.kinds.items() if kind == VILLAGER and unit > starting and unit not in initial and built[unit] != {DONJON}}
    owner, first = {}, {player: {} for player in players}
    for event, (units, _) in zip(events, reading.selections):
        for unit in workers.intersection(units) if event["actorPlayerId"] in first else ():
            # A converted Villager was made by the player who ordered it first.
            if owner.setdefault(unit, event["actorPlayerId"]) == event["actorPlayerId"]:
                first[event["actorPlayerId"]].setdefault(unit, event["timestampMs"])
    seen = _number_times(events, reading)
    if seen:
        numbers, times = seen
        first = {player: {unit: times[bisect.bisect_left(numbers, unit)] for unit in own} for player, own in first.items()}
    return {player: [{"minute": minute, "count": sum(at <= minute * MINUTE for at in own.values())}
                     for minute in SEEN_MINUTES if minute * MINUTE <= end] for player, own in first.items()}, "OBJECT_NUMBERS" if seen else "OWN_ORDERS"


def _fishers(events, reading, initial):
    """{ship: (owner, first order at, where)} of ships sent to deep fish or to build a Fish Trap."""
    result = {}
    for event, (units, _) in zip(events, reading.selections):
        target = initial.get(event.get("targetInstanceId"))
        fish = event["sourceActionName"] == "ORDER" and target and target.get("objectId") in FISH - {SHORE_FISH}
        if fish or event["sourceActionName"] == "BUILD" and (event.get("payload") or {}).get("building_id") == FISH_TRAP:
            for unit in units:
                if reading.kinds.get(unit) != FISHING:
                    continue
                result.setdefault(unit, (event["actorPlayerId"], event["timestampMs"], point_of(event)))
    return result


def _first_near(rows, home):
    return min((at for at, point in rows if math.dist(point, home) <= MAX_DEER_TC_TILES), default=math.inf)


def _deer(player, home, animals, events, reading, scouts):
    """Animals that stood far from the Town Center at the start and were first worked next to it.

    `scoutOrders` counts the scout's orders beside the animal's way home since the one before it.
    An animal the player also selected is livestock. A Villager sent to it far from home lured
    it, which `farOrders` counts.
    """
    selected, orders, rides = set(), defaultdict(list), []
    for event, (units, _) in zip(events, reading.selections):
        if event["actorPlayerId"] != player or event["timestampMs"] > UNTIL_MS:
            continue
        selected.update(units)
        point, target = point_of(event), event.get("targetInstanceId")
        if point and event["sourceActionName"] == "ORDER" and target in animals and any(reading.kinds.get(unit) != FIGHTER for unit in units):
            orders[target].append((event["timestampMs"], point))
        if point and set(units) & scouts:
            rides.append((event["timestampMs"], point))
    result, since = [], 0
    for animal, rows in sorted(orders.items(), key=lambda item: _first_near(item[1], home)):
        kind, start = animals[animal]
        near = [row for row in rows if math.dist(row[1], home) <= MAX_DEER_TC_TILES]
        if animal in selected or not near or math.dist(start, home) <= MAX_DEER_TC_TILES:
            continue
        at, point = near[0]
        route = [ride for ride in rides if since < ride[0] <= at and _beside(ride[1], start, home) <= SCOUT_ROUTE_TILES]
        result.append({"animalInstanceId": animal, "animalId": kind, "startTiles": round(math.dist(start, home), 1),
                       "workedAtMs": at, "workedTiles": round(math.dist(point, home), 1),
                       "farOrders": sum(row[0] < at for row in rows if row not in near),
                       "scoutOrders": len(route), "firstScoutOrderAtMs": route[0][0] if route else None,
                       "lastScoutOrderAtMs": route[-1][0] if route else None})
        since = at
    return result


def _sites(rows):
    """When each building was first placed on its own ground, by kind."""
    return [{"buildingId": kind, "placedAtMs": [row["atMs"] for row in own]} for kind, own in sorted(
        first_on_ground([row for row in rows if row["buildingId"] is not None and row["atMs"] <= UNTIL_MS]).items())]


def _beside(point, start, end):
    length = math.dist(start, end) ** 2
    along = 0 if not length else max(0, min(1, sum((p - s) * (e - s) for p, s, e in zip(point, start, end)) / length))
    return math.dist(point, tuple(s + (e - s) * along for s, e in zip(start, end)))


def _pressure(events, reading, initial, water):
    """Attack orders at each opponent by units made in the Game, so never the starting Scout, in one stretch."""
    chains = defaultdict(list)
    for row in reading.rows:
        units = [unit for unit in row["units"] if unit not in initial]
        if row["at"] > UNTIL_MS or not units:
            continue
        victim = row["target"] if row["name"] == "ORDER" else row["base"] if row["name"] in AREA_ATTACKS else None
        if victim in (None, 0, row["actor"]) or reading.relations.stance(row["actor"], victim, row["ordinal"]) == "ALLY":
            continue
        own = chains[row["actor"], victim]
        if not own or row["at"] - own[-1][-1][0] > PAUSE_MS:
            own.append([])
        # A second click on the same spot with the same units is not another order.
        again = own[-1] and row["at"] - own[-1][-1][0] <= CLICK_MS and (
            set(units), row["point"]) == (own[-1][-1][1], own[-1][-1][2])
        if not again:
            own[-1].append((row["at"], set(units), row["point"]))
    result = defaultdict(list)
    for (actor, victim), own in sorted(chains.items()):
        for rows in own:
            result[actor].append({
                "opponentPlayerId": victim, "startedAtMs": rows[0][0], "endedAtMs": rows[-1][0], "orders": len(rows),
                "units": len(set().union(*(row[1] for row in rows))),
                "ordersOnWater": sum(water.is_water(row[2]) for row in rows) if water.known else None})
    return result


def _docks(events, reading, initial, water, homes):
    """Docks by body of water, who fishes there, and attack orders at another player's fishing."""
    if not water.known or not water.any:
        return None
    used, docks, seen = set(), [], set()
    for row in reading.builds:
        spot = (row["replaySlot"], row["x"], row["y"])
        if row["buildingId"] != DOCK or row["atMs"] > UNTIL_MS or spot in seen:
            continue
        seen.add(spot)
        point = (row["x"], row["y"])
        near = sorted((round(math.dist(point, home), 1), player) for player, home in homes.items())
        docks.append({"playerId": row["replaySlot"], "placedAtMs": row["atMs"], "sourceEventId": row["sourceEventId"],
                      "waterId": water.body(point, 2), "homeTiles": [{"playerId": player, "tiles": tiles} for tiles, player in near]})
        used.add(docks[-1]["waterId"])
    fishers = _fishers(events, reading, initial)
    fishing = defaultdict(list)
    for ship, (player, at, point) in fishers.items():
        label = water.body(point, 1) if point else None
        if at <= UNTIL_MS and label is not None:
            fishing[label, player].append(at)
            used.add(label)
    fish = Counter(water.body(row["at"], 1) for row in initial.values() if row.get("objectId") in FISH and row["at"])
    raids = defaultdict(list)
    for event, (units, _) in zip(events, reading.selections):
        target, at, actor = event.get("targetInstanceId"), event["timestampMs"], event["actorPlayerId"]
        if event["sourceActionName"] != "ORDER" or at > UNTIL_MS or target is None:
            continue
        site = reading.sites.exact.get(target)
        kind, owner = ("FISHING_SHIP", fishers[target][0]) if target in fishers else (
            ("DOCK" if site["buildingId"] == DOCK else "FISH_TRAP", site["replaySlot"])
            if site and site["buildingId"] in (DOCK, FISH_TRAP) else (None, None))
        if kind is None or owner == actor or reading.relations.stance(actor, owner, event["operationOrdinal"]) == "ALLY":
            continue
        point, force = point_of(event), {unit for unit in units if unit not in reading.non_combat}
        if point and force:
            raids[actor, owner, water.body(point, 2)].append((at, kind, target, force))
    harassment = []
    for (actor, owner, label), rows in sorted(raids.items(), key=lambda item: item[1][0][0]):
        chain = []
        for row in [*rows, None]:
            if chain and (row is None or row[0] - chain[-1][0] > PAUSE_MS):
                kinds = Counter(item[1] for item in chain)
                harassment.append({"playerId": actor, "opponentPlayerId": owner, "waterId": label,
                                   "startedAtMs": chain[0][0], "endedAtMs": chain[-1][0], "orders": len(chain),
                                   "units": len(set().union(*(item[3] for item in chain))),
                                   "fishingShipOrders": kinds["FISHING_SHIP"], "fishTrapOrders": kinds["FISH_TRAP"],
                                   "dockOrders": kinds["DOCK"],
                                   "fishingShips": len({item[2] for item in chain if item[1] == "FISHING_SHIP"})})
                chain = []
            chain.append(row)
        used.add(label)
    return {
        "bodies": [{"waterId": label, "waterTiles": water.tiles[label], "fishAtStart": fish[label],
                    "fishing": [{"playerId": player, "ships": len(ships), "firstAtMs": min(ships)}
                                for (body_, player), ships in sorted(fishing.items()) if body_ == label]}
                   for label in sorted(used - {None})],
        "docks": docks, "harassment": harassment,
    }


def _landings(events, reading, body, initial, water, homes):
    """Units ordered into a carrier on one landmass and unloaded from it on another."""
    if not water.known or not water.any:
        return None
    asked = {}
    for row in body["productionEvents"]:
        if row["unitId"] == TRANSPORT and row["requestedAmountPositive"]:
            asked.setdefault(row["replaySlot"], row["atMs"])
    places, cargo, result = {}, defaultdict(dict), []
    lands = {player: water.landmass(home) for player, home in homes.items()}
    for event, (units, _) in zip(events, reading.selections):
        name, at, player, point = event["sourceActionName"], event["timestampMs"], event["actorPlayerId"], point_of(event)
        payload = event.get("payload") or {}
        if name == "SPECIAL" and payload.get("order_id") == GARRISON_ORDER:
            target = event.get("targetInstanceId")
            if target in reading.producers or target in initial or target in reading.sites.exact:
                continue
            for unit in units:
                place = places.get(unit)
                cargo[target][unit] = (at, None if place is None else water.landmass(place))
        elif name == "UNGARRISON" and point:
            there = water.landmass(point)
            for ship in units:
                aboard = cargo.pop(ship, None)
                if not aboard or player not in asked or asked[player] > at or there is None:
                    continue
                crossed = {unit: row for unit, row in aboard.items() if row[1] not in (None, there)}
                if not crossed:
                    continue
                for unit in aboard:
                    places[unit] = point
                fighters = set(crossed) - reading.non_combat
                later = [row for row in reading.rows if row["actor"] == player and at < row["at"] <= at + 5 * MINUTE
                         and set(row["units"]) & fighters and water.landmass(row["point"]) == there]
                strikes = [row for row in later if row["target"] not in (None, 0, player) and row["name"] == "ORDER"
                           and reading.relations.stance(player, row["target"], row["ordinal"]) != "ALLY"]
                result.append({"playerId": player, "shipInstanceId": ship, "atMs": at, "sourceEventId": event["eventId"],
                               "x": round(point[0], 1), "y": round(point[1], 1), "landId": there,
                               "loadedFromMs": min(row[0] for row in crossed.values()),
                               "units": len(crossed), "fighters": len(fighters), "unitsOfUnknownStart": sum(
                                   row[1] is None for row in aboard.values()),
                               "homesThere": [other for other, land in sorted(lands.items()) if land == there],
                               "ownHomeThere": lands.get(player) == there,
                               "ordersAfter": len(later), "attackOrdersAfter": len(strikes),
                               "lastOrderAfterAtMs": later[-1]["at"] if later else None,
                               "opponentsStruck": sorted({row["target"] for row in strikes})})
        elif point:
            for unit in units:
                places[unit] = point
    return result


def project_opening_evidence(analysis, reading, *, manifest, catalog):
    body, events, objects = analysis["body"], analysis["actionEvents"], analysis["initialObjects"]
    participants, end = presence._participants(manifest), body["durationMs"]
    homes = {player: (row["x"], row["y"]) for player, row in presence._home_anchors(manifest, catalog, objects).items()}
    initial = {row["payload"]["instanceId"]: {**row["payload"], "at": row.get("position") and (row["position"]["x"], row["position"]["y"])}
               for row in objects}
    water = _Water(analysis.get("terrainGrid"))
    animals = {number: (row["objectId"], row["at"]) for number, row in initial.items()
               if row.get("ownerPlayerId") == 0 and row.get("classId") == ANIMAL and row["at"]}
    seen, proof = _seen(events, reading, initial, participants, end)
    pressure = _pressure(events, reading, initial, water)
    players = []
    for player in participants:
        own = reading.production[player]
        starting = [number for number, row in initial.items() if row.get("ownerPlayerId") == player
                    and building_id(row.get("objectId")) == 109]
        scouts = {number for number, row in initial.items() if row.get("ownerPlayerId") == player
                  and "land_military" in ((catalog["units"].get(str(row.get("objectId"))) or {}).get("roleKeys") or ())}
        players.append({
            "playerId": player,
            # Projected times hold only where no bonus can have made a building faster, and with no handicap.
            "timesKnown": own.known, "fasterBuildings": own.faster, "fasterResearch": own.research_faster,
            "startingVillagers": sum(row.get("ownerPlayerId") == player and row.get("objectId") in VILLAGERS for row in initial.values()),
            "startingTownCenters": [{"instanceId": number, "home": bool(player in homes and initial[number]["at"]
                                     and math.dist(initial[number]["at"], homes[player]) <= 1)} for number in sorted(starting)],
            "production": [{"instanceId": number, "runs": runs(queue, UNTIL_MS), "cancelled": queue.cancelled,
                            "unmatchedCancellations": queue.unmatched, "unitsWaitingAtAgeUps": queue.waited, "unreadOrders": queue.unread}
                           for number, queue in sorted(own.queues.items()) if queue.unread or runs(queue, UNTIL_MS)],
            "villagersSeen": seen[player],
            "sites": _sites([row for row in reading.builds if row["replaySlot"] == player]),
            "deer": _deer(player, homes[player], animals, events, reading, scouts) if player in homes else None,
            "pressure": pressure[player],
        })
    return {"version": VERSION, "observedUntilMs": min(end, UNTIL_MS), "limits": reading.limits, "relations": reading.relations.basis, "unreadPlacements": reading.unread_placements, "villagerProof": proof, "players": players,
            "water": _docks(events, reading, initial, water, homes),
            "landings": _landings(events, reading, body, initial, water, homes),
            "terrainKnown": water.known}
