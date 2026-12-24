"""Which placed site a building instance stands on.

An order names a building by instance and gives its exact centre, and the game numbers
objects in the order they appear. Both together place most buildings a player used.
"""
from __future__ import annotations

import bisect
from collections import defaultdict
import math

from unit_selections import point_of

FOOTPRINT_TILES = {12: 3, 45: 3, 49: 3, 50: 3, 68: 2, 70: 2, 82: 4, 84: 4, 87: 3, 101: 3, 103: 3, 104: 3, 109: 4, 209: 4, 562: 2, 584: 2}
PLACED_AS = {621: 109}  # A Town Center is placed under one ID and trains under another.


def building_id(raw_id):
    return PLACED_AS.get(raw_id, raw_id)


def readable(rows, *keys):
    """Placements whose position could be read. The reader keeps the others without one."""
    return [row for row in rows if all(type(row.get(key)) in (int, float) and math.isfinite(row[key]) for key in keys or ("x", "y"))]


def first_on_ground(rows):
    """One player's placements, each on its own ground. One that overlaps an earlier one of its kind,
    such as a farm laid again or a corrected click, is the same site."""
    kept = defaultdict(list)
    for row in rows:
        size = FOOTPRINT_TILES.get(building_id(row["buildingId"]), 1)
        own = kept[building_id(row["buildingId"])]
        if not any(abs(row["x"] - other["x"]) < size and abs(row["y"] - other["y"]) < size for other in own):
            own.append(row)
    return kept


def _in_order(anchors):
    """The longest run of anchors whose numbers and placement times rise together. The rest are misreadings."""
    tails, last, previous = [], [], []
    for index, (_, row) in enumerate(anchors):
        place = bisect.bisect_right(tails, row["atMs"])
        previous.append(last[place - 1] if place else -1)
        if place == len(tails):
            tails.append(row["atMs"])
            last.append(index)
        else:
            tails[place], last[place] = row["atMs"], index
    kept, index = [], last[-1] if last else -1
    while index != -1:
        kept.append(anchors[index])
        index = previous[index]
    return kept[::-1]


class BuildingSites:
    def __init__(self, events, builds, starting):
        self.builds = builds
        places = defaultdict(list)
        for row in builds:
            places[row["x"], row["y"]].append(row)
        seen = {}
        for event in events:
            target, point = event.get("targetInstanceId"), point_of(event)
            if event.get("sourceActionName") == "ORDER" and target not in (None, -1) and target not in starting and point in places:
                first, points = seen.setdefault(target, (event["timestampMs"], set()))
                points.add(point)
        self.exact = {}
        for target, (first, points) in seen.items():
            rows = [row for row in places[next(iter(points))] if row["atMs"] <= first] if len(points) == 1 else []
            if rows and len({(row["replaySlot"], building_id(row["buildingId"])) for row in rows}) == 1:
                self.exact[target] = rows[-1]
        self.anchors = _in_order(sorted(self.exact.items()))
        self.numbers = [number for number, _ in self.anchors]
        self.taken = {(row["x"], row["y"]) for row in self.exact.values()}

    def find(self, instance, player, kind, used_at):
        """(BUILD row, basis, candidate sites). The basis says how sure the match is."""
        if instance in self.exact:
            row = self.exact[instance]
            return (row, "EXACT", 1) if (row["replaySlot"], building_id(row["buildingId"])) == (player, kind) else (None, None, 0)
        open_sites = {}
        for row in self.builds:
            if (row["replaySlot"] == player and building_id(row["buildingId"]) == kind and row["atMs"] <= used_at
                    and (row["x"], row["y"]) not in self.taken):
                open_sites[row["x"], row["y"]] = row
        if len(open_sites) == 1:
            return next(iter(open_sites.values())), "ONLY_SITE", 1
        index = bisect.bisect_left(self.numbers, instance)
        after = self.anchors[index - 1][1]["atMs"] if index else 0
        before = self.anchors[index][1]["atMs"] if index < len(self.anchors) else used_at
        between = [row for row in open_sites.values() if after <= row["atMs"] <= before]
        return (between[0], "NUMBER_ORDER", 1) if len(between) == 1 else (None, None, len(open_sites))
