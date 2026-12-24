"""Which units each command was given to.

The pinned decoder starts the unit list of MOVE and ORDER two bytes early, and that of
GATHER_POINT, SPECIAL and UNGARRISON one byte early, so the stored events give one unit
different identities in different commands. The true list is rebuilt here; stored events and the published statistics keep the decoder's reading.

MOVE and ORDER also carry the marker "same units as this player's previous MOVE or ORDER"
instead of a list. Every other command always names its units. A repeat is left out when
it has no usable predecessor, or when the player selected other units in between and the
target lies clearly closer to those.
"""
from __future__ import annotations

import math

VERSION = "AOF_UNIT_SELECTIONS_V1"
SHIFTED = frozenset({"MOVE", "ORDER"})
BYTE_SHIFTED = frozenset({"GATHER_POINT", "SPECIAL", "UNGARRISON"})
PLACING = frozenset({"MOVE", "ORDER", "PATROL", "DE_ATTACK_MOVE", "BUILD", "UNGARRISON"})
CLEARLY_CLOSER_TILES = 15.0


def point_of(event):
    position = event.get("position") or {}
    x, y = position.get("x"), position.get("y")
    if type(x) not in (int, float) or type(y) not in (int, float) or not (math.isfinite(x) and math.isfinite(y)):
        return None
    return None if x < 0 or y < 0 else (float(x), float(y))


def named_units(event, last_high=0):
    """The unit list as the game wrote it. `last_high` is the half of the last unit the decoder drops."""
    units = tuple(event.get("objectInstanceIds") or ())
    if event.get("sourceActionName") in BYTE_SHIFTED:
        # The last unit loses its top byte, which is zero below 16.7 million objects. An empty place is all ones.
        found = (unit >> 8 | (after & 0xFF) << 24 for unit, after in zip(units, (*units[1:], 0)))
        return tuple(unit for unit in found if unit not in (0xFFFFFF, 0xFFFFFFFF))
    if event.get("sourceActionName") not in SHIFTED or not units:
        return units
    halves = [half for unit in units for half in (unit & 0xFFFF, unit >> 16)][1:] + [last_high]
    return tuple(low | high << 16 for low, high in zip(halves[::2], halves[1::2]))


def resolve_selections(action_events, producers, last_high):
    """One (unit ids, "named" | "repeated" | "left_out" | "none") per event, in the same order.

    `producers` are building instances: selecting a building never explains a unit command.
    `last_high` holds the dropped half by event, where it is not zero.
    """
    previous, between, places, result = {}, {}, {}, []

    def nearest(units, point):
        return min((math.dist(places[unit], point) for unit in units if unit in places), default=None)

    for event in action_events:
        actor, name = event["actorPlayerId"], event.get("sourceActionName")
        named = named_units(event, last_high.get(event["eventId"], 0))
        failed = (event.get("decode") or {}).get("status") == "failed"
        point = point_of(event)
        units, state = named, "named" if named else "none"
        if name in SHIFTED:
            if failed:
                previous.pop(actor, None)
                units, state = (), "left_out"
            elif named:
                previous[actor] = named
                between.pop(actor, None)
            else:
                units, state = previous.get(actor, ()), "repeated"
                other = between.get(actor)
                if units and other and point:
                    ours, theirs = nearest(units, point), nearest(other, point)
                    if ours is not None and theirs is not None and theirs + CLEARLY_CLOSER_TILES < ours:
                        units = ()
                if not units:
                    state = "left_out"
        elif named and not set(named) <= producers and set(named).isdisjoint(previous.get(actor, ())):
            between[actor] = named
        if point and name in PLACING:
            for unit in units:
                places[unit] = point
        result.append((units, state))
    return result
