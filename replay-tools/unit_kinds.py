"""What each unit is, from the starting objects and every order it was given. One rule for all evidence.

A recording names a unit's type only at the start. One click proves little: an army sent past a tree is
still an army. So a Villager needs an order only Villagers take and no sign of a fighter that outweighs it.
Units without a kind were only moved or sent to fight, and count as fighters.
"""
from __future__ import annotations

from collections import defaultdict

from building_sites import building_id
from match_facts import _WATER
from unit_selections import point_of

VILLAGER, FIGHTER, FISHING, TRANSPORT, TRADE, UNCLEAR = "villager", "fighter", "fishing", "transport", "trade", "unclear"
KING, BUILDING, ANIMAL = "king", "building", "animal"
# Orders the game offers soldiers, not Villagers.
MILITARY_ORDERS = {"STANCE", "FORMATION", "PATROL", "DE_ATTACK_MOVE", "ATTACK_GROUND"}
RELIC, KING_ID, FISH_TRAP, GARRISON_ORDER = 285, 434, 199, 5
LAND_RESOURCE, WATER_RESOURCE, ANIMAL_CLASS = 10, 30, 70  # Object classes.
DEEP_FISH = {53, 455, 456, 457, 458, 459}
TRADE_TARGETS = {45, 84}


def _starting(objects, catalog, buildings):
    found = {}
    for row in objects:
        value = row["payload"]
        number, kind = value.get("instanceId"), value.get("objectId")
        roles = set((catalog["units"].get(str(kind)) or {}).get("roleKeys") or ())
        if value.get("ownerPlayerId") == 0:
            if value.get("classId") == ANIMAL_CLASS and kind != RELIC:
                found[number] = ANIMAL
        elif number in buildings or str(kind) in catalog["buildings"]:
            found[number] = BUILDING
        elif kind == KING_ID:
            found[number] = KING
        elif kind == 293 or "villager" in roles:
            found[number] = VILLAGER
        elif roles & {"land_military", "water_military"}:
            found[number] = FIGHTER
        else:
            found.update({number: name for role, name in (("fishing_ship", FISHING), ("transport_ship", TRANSPORT), ("trade_unit", TRADE)) if role in roles})
    return found


def unit_kinds(events, selections, *, objects, builds, catalog, producers, buildings, target_building, owner, stance, terrain):
    """({unit: kind}, units that may have been fighters although they are not counted as such)."""
    kinds = _starting(objects, catalog, buildings)
    known = set(kinds)
    kinds.update(dict.fromkeys(producers, BUILDING))
    initial = {row["payload"].get("instanceId"): row["payload"] for row in objects}
    placed = {row["sourceEventId"]: row.get("buildingId") for row in builds}
    size, tiles = (terrain or {}).get("width"), (terrain or {}).get("tiles") or ()
    built, fished, carriers, afloat, traders = set(), set(), set(), set(), set()
    # Several clicks on one tree are one piece of work.
    land, water, military, hostile = defaultdict(set), defaultdict(set), defaultdict(int), defaultdict(int)
    for event, (units, _) in zip(events, selections):
        name, target, actor, ordinal = event.get("sourceActionName"), event.get("targetInstanceId"), event["actorPlayerId"], event["operationOrdinal"]
        point = point_of(event)
        if point and size and len(tiles) == size * size and name in {"MOVE", "ORDER"} and max(point) < size and (
                tiles[int(point[1]) * size + int(point[0])][0] & 255) in _WATER:
            afloat.update(units)
        if name in {"BUILD", "WALL"}:
            (fished if placed.get(event["eventId"]) == FISH_TRAP else built).update(units)
        elif name == "REPAIR":
            for unit in units:
                land[unit].add(target)
        elif name in MILITARY_ORDERS:
            for unit in units:
                military[unit] += 1
        elif name == "SPECIAL" and (event.get("payload") or {}).get("order_id") == GARRISON_ORDER:
            carriers.add(target)
        elif name == "UNGARRISON":
            carriers.update(units)
        elif name == "ORDER" and target not in (None, -1):
            value = initial.get(target)
            if value and value.get("ownerPlayerId") == 0 and value.get("objectId") != RELIC:
                if value.get("objectId") in DEEP_FISH:
                    fished.update(units)
                for work, sort in ((land, LAND_RESOURCE), (water, WATER_RESOURCE)):
                    if value.get("classId") == sort:
                        for unit in units:
                            work[unit].add(target)
                continue
            other = owner(target, ordinal)
            if other in (None, 0, actor):
                continue
            if stance(actor, other, ordinal) != "ALLY":
                for unit in units:
                    hostile[unit] += 1
            elif building_id(target_building(target)) in TRADE_TARGETS:
                traders.update(units)

    unsure = set()
    for unit in (built | fished | carriers | traders | land.keys() | water.keys()) - known - set(producers) - {None, -1}:
        work = max(1, len(land[unit]) + len(water[unit]))
        if unit in built:
            kinds[unit] = VILLAGER
            continue
        if military[unit] >= work or hostile[unit] > work:
            if unit in land or unit in water or unit in fished or unit in traders:
                kinds[unit] = FIGHTER
            continue
        carried = unit in carriers and target_building(unit) is None
        if military[unit] or hostile[unit]:
            kinds[unit] = UNCLEAR
        elif unit in fished:
            kinds[unit] = FISHING
            continue
        elif carried and unit in afloat:
            kinds[unit] = TRANSPORT
        elif carried and (unit in land or unit in water):
            kinds[unit] = UNCLEAR
        elif unit in traders:
            kinds[unit] = TRADE
        elif unit in land:
            kinds[unit] = VILLAGER
        elif unit in water:
            kinds[unit] = UNCLEAR
        else:
            continue
        # Nothing here rules out soldiers: they may have been sent past a tree, or carried.
        unsure.add(unit)
    return kinds, unsure
