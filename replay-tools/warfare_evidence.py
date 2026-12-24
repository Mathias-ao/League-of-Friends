"""Recorded facts behind the warfare medals and Holy Cross. Measurements only, for the whole Game.

Attacks on a base, the owner's defence and every ally's help are in deedEvidence; what a player
ordered to be made and which buildings were in use are in honourEvidence. This part adds fighting
over forward buildings, strikes on workers and trade, activity through the Game, the Monument, and
relics ordered to a Monastery. Never claimed: a kill, damage, who held the Monument, a relic held,
or that anything was lost or saved.
"""
from __future__ import annotations

from collections import defaultdict
import math

from building_sites import building_id, first_on_ground
from deed_evidence import AREA_ATTACKS, RELIC

VERSION = "AOF_WARFARE_EVIDENCE_V1"
KING, MONUMENT = 434, 826
# Placed inside another base, these make a forward position: Barracks, Workshop, Watch Tower, Castle,
# Archery Range, Stable, Guard Tower, Keep, Bombard Tower, Krepost, Donjon.
FORWARD = {12, 49, 79, 82, 87, 101, 234, 235, 236, 1251, 1665}
MONASTERIES = {104, 1806}
# Dock, Farm, Mill, Market, Town Center, Lumber Camp, Mining Camp, Folwark, Mule Cart.
ECONOMIC = {45, 50, 68, 84, 109, 562, 584, 1734, 1808}
TRADE_TARGETS = {45, 84}
NEAR_TILES = 20.0
MONUMENT_TILES = 15.0
SPOT_TILES = 12.0
PAUSE_MS = 60_000
BLOCK_MINUTES = 5


def _stretches(rows, extra=lambda rows: {}):
    """Orders by one player that follow each other within a minute. Rows are (time, units, ...)."""
    groups = []
    for row in rows:
        if groups and row[0] - groups[-1][-1][0] <= PAUSE_MS:
            groups[-1].append(row)
        else:
            groups.append([row])
    return [{"startedAtMs": group[0][0], "endedAtMs": group[-1][0], "orders": len(group),
             "units": len(set().union(*(row[1] for row in group))), **extra(group)} for group in groups]


def _spots(points):
    """How many places apart from each other: a point within reach of an earlier place belongs to it."""
    kept = []
    for point in points:
        if all(math.dist(point, other) > SPOT_TILES for other in kept):
            kept.append(point)
    return len(kept)


class _Targets:
    def __init__(self, events, reading, objects):
        self.reading = reading
        self.kings = {row["payload"]["instanceId"]: row["payload"]["ownerPlayerId"] for row in objects if row["payload"].get("objectId") == KING}
        self.traders = set()
        for event, (units, _) in zip(events, reading.selections):
            target = event.get("targetInstanceId")
            if event["sourceActionName"] == "ORDER" and self.building(target) in TRADE_TARGETS:
                owner = reading.owner(target, event["operationOrdinal"])
                if owner not in (None, 0, event["actorPlayerId"]) and reading.relations.stance(
                        event["actorPlayerId"], owner, event["operationOrdinal"]) == "ALLY":
                    self.traders.update(unit for unit in units if unit not in reading.producers)

    def building(self, instance):
        if instance in self.reading.starting:
            return self.reading.starting[instance]
        site = self.reading.sites.exact.get(instance)
        return building_id(site["buildingId"]) if site else None

    def economic(self, instance):
        """What kind of economic target this is, or None for soldiers and anything unread."""
        kind = self.building(instance)
        if kind is not None:
            return "building" if kind in ECONOMIC else None
        if instance in self.traders:
            return "trade"
        return "villager" if instance in self.reading.non_combat and instance not in self.reading.producers and instance not in self.kings else None


def _strikes(events, reading):
    """Every attack order at another player's own object: (row, victim, target instance)."""
    targets = {event["operationOrdinal"]: event.get("targetInstanceId") for event in events if event["sourceActionName"] == "ORDER"}
    for row in reading.rows:
        victim = row["target"]
        if row["name"] == "ORDER" and row["units"] and victim not in (None, 0, row["actor"]) and reading.relations.stance(
                row["actor"], victim, row["ordinal"]) != "ALLY":
            yield row, victim, targets[row["ordinal"]]


def _forward(reading, strikes, attacks):
    """Military buildings placed inside an opponent's base zone, and the attack orders around them."""
    result = []
    for player in reading.relations.players:
        placed = first_on_ground([row for row in reading.builds if row["replaySlot"] == player and row["buildingId"] in FORWARD])
        for kind, sites in placed.items():
            for site in sites:
                point = (site["x"], site["y"])
                inside = sorted((math.dist(point, (zone["x"], zone["y"])), other) for other, zones in reading.zones.items() for zone in zones
                                if zone["activeFromMs"] <= site["atMs"] and math.dist(point, (zone["x"], zone["y"])) <= zone["radiusTiles"])
                if not inside or any(other == player for _, other in inside) or reading.relations.stance(
                        player, inside[0][1], reading.ordinals[site["sourceEventId"]]) == "ALLY":
                    continue
                near = [row for row in attacks if row["at"] >= site["atMs"] and math.dist(row["point"], point) <= NEAR_TILES]
                own = [(row["at"], set(row["units"])) for row in near if row["actor"] == player]
                against = [(row["at"], set(row["units"]), row["actor"]) for row in near if row["actor"] != player
                           and reading.relations.stance(row["actor"], player, row["ordinal"]) != "ALLY"]
                at_it = sum((known := reading.sites.exact.get(target)) is not None and (
                    known["replaySlot"], known["x"], known["y"]) == (player, *point) for _, _, target in strikes)
                result.append({"playerId": player, "buildingId": kind, "atMs": site["atMs"], "sourceEventId": site["sourceEventId"],
                               "x": site["x"], "y": site["y"], "basePlayerId": inside[0][1], "ownAttacks": _stretches(own),
                               "opposingAttacks": _stretches(against, lambda rows: {"playerIds": sorted({row[2] for row in rows})}),
                               "attackOrdersAtBuilding": at_it})
    return sorted(result, key=lambda row: (row["atMs"], row["playerId"], row["buildingId"], row["x"], row["y"]))


def _attacks(row, reading):
    if row["civilian"] or not row["units"]:
        return False
    if row["name"] == "ORDER":
        return row["target"] not in (None, 0, row["actor"]) and reading.relations.stance(row["actor"], row["target"], row["ordinal"]) != "ALLY"
    return row["name"] in AREA_ATTACKS


def _economic(targets, strikes):
    """Attack orders at Villagers, trade units and economic buildings, by victim and stretch."""
    chains, counter = defaultdict(list), defaultdict(list)
    for row, victim, target in strikes:
        counter[row["actor"], victim].append(row["at"])
        kind = targets.economic(target)
        if kind:
            chains[row["actor"], victim].append((row["at"], set(row["units"]), kind, target, row["point"]))
    result = []
    for (player, victim), rows in sorted(chains.items()):
        def extra(group):
            orders, kinds = defaultdict(int), defaultdict(set)
            for _, _, kind, target, _ in group:
                orders[kind] += 1
                kinds[kind].add(target)
            answer = [at for at in counter.get((victim, player), ()) if group[0][0] <= at <= group[-1][0] + PAUSE_MS]
            return {**{f"{kind}Orders": orders[kind] for kind in ("villager", "trade", "building")},
                    **{f"{kind}Targets": len(kinds[kind]) for kind in ("villager", "trade", "building")},
                    "places": _spots([row[4] for row in group]), "answeringOrders": len(answer)}
        result += [{"playerId": player, "victimPlayerId": victim, **stretch} for stretch in _stretches(rows, extra)]
    return sorted(result, key=lambda row: (row["startedAtMs"], row["playerId"], row["victimPlayerId"]))


def _activity(strikes, players):
    """Attack orders in every five minutes, so sustained fighting can be told from one burst."""
    blocks = defaultdict(lambda: (set(), set(), []))
    for row, victim, _ in strikes:
        units, opponents, places = blocks[row["actor"], row["at"] // (BLOCK_MINUTES * 60_000)]
        units.update(row["units"])
        opponents.add(victim)
        places.append(row["point"])
    return [{"playerId": player, "blocks": [
        {"fromMinute": block * BLOCK_MINUTES, "attackOrders": len(places), "units": len(units), "opponentPlayerIds": sorted(opponents),
         "places": _spots(places)} for (owner, block), (units, opponents, places) in sorted(blocks.items()) if owner == player]}
        for player in players]


def _relics(events, reading, objects, strikes):
    """Who ordered which unit to each relic, and that unit's next order to a Monastery."""
    relics = {row["payload"]["instanceId"] for row in objects if row["payload"].get("objectId") == RELIC and row["payload"].get("ownerPlayerId") == 0}
    monasteries = {number: row["replaySlot"] for number, row in reading.sites.exact.items() if building_id(row["buildingId"]) in MONASTERIES}
    after, steps, homes = {}, defaultdict(list), set()
    for event, (units, _) in zip(events, reading.selections):
        name, target, at, player = event["sourceActionName"], event.get("targetInstanceId"), event["timestampMs"], event["actorPlayerId"]
        for unit in units:
            step = {"playerId": player, "unitInstanceId": unit, "atMs": at, "monasteryInstanceId": None, "monasteryPlayerId": None}
            if name == "ORDER" and target in relics:
                # Clicking the same relic again is one order.
                if after.get(unit) != target:
                    steps[target].append({**step, "kind": "RELIC_ORDER"})
                after[unit] = target
            elif unit in after and name == "ORDER" and target in monasteries:
                steps[after.pop(unit)].append({**step, "kind": "MONASTERY_ORDER", "monasteryInstanceId": target, "monasteryPlayerId": monasteries[target]})
                homes.add(target)
            elif unit in after and name == "DROP_RELIC":
                steps[after.pop(unit)].append({**step, "kind": "DROP_ORDER"})
    attacks = defaultdict(list)
    for row, _, target in strikes:
        if target in homes:
            attacks[target, row["actor"]].append((row["at"], set(row["units"])))
    return ([{"relicInstanceId": relic, "steps": rows} for relic, rows in sorted(steps.items())],
            [{"monasteryInstanceId": number, "ownerPlayerId": monasteries[number], "playerId": player, "attacks": _stretches(rows)}
             for (number, player), rows in sorted(attacks.items())])


def project_warfare_evidence(analysis, reading):
    events, objects, end = analysis["actionEvents"], analysis["initialObjects"], analysis["body"]["durationMs"]
    targets = _Targets(events, reading, objects)
    strikes = list(_strikes(events, reading))

    attacks = [row for row in reading.rows if _attacks(row, reading)]
    kings = defaultdict(list)
    for row, victim, target in strikes:
        if targets.kings.get(target) == victim:
            kings[target, row["actor"]].append((row["at"], set(row["units"])))
    monuments = []
    for row in objects:
        if row["payload"].get("objectId") != MONUMENT or not row.get("position"):
            continue
        place, fighting = (row["position"]["x"], row["position"]["y"]), defaultdict(list)
        for order in reading.rows:
            if not order["civilian"] and order["units"] and math.dist(order["point"], place) <= MONUMENT_TILES:
                fighting[order["actor"]].append((order["at"], set(order["units"]), _attacks(order, reading)))
        monuments.append({"instanceId": row["payload"]["instanceId"], "x": place[0], "y": place[1], "presence": [
            {"playerId": player, "stretches": _stretches(rows, lambda group: {"attackOrders": sum(item[2] for item in group)})}
            for player, rows in sorted(fighting.items())]})
    relics, monastery_attacks = _relics(events, reading, objects, strikes)
    return {
        "version": VERSION, "observedUntilMs": end, "limits": reading.limits, "relations": reading.relations.basis, "unreadPlacements": reading.unread_placements,
        "forwardBuildings": _forward(reading, strikes, attacks),
        "economicStrikes": _economic(targets, strikes),
        "activity": _activity(strikes, reading.relations.players),
        "kingAttacks": [{"kingInstanceId": king, "ownerPlayerId": targets.kings[king], "playerId": player, "attacks": _stretches(rows)}
                        for (king, player), rows in sorted(kings.items())],
        "monuments": monuments, "relics": relics, "monasteryAttacks": monastery_attacks,
    }
