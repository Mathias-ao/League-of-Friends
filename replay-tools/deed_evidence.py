"""Recorded facts behind Relationship and Reputation deeds. Measurements only, never a verdict.

Every number a specification may retune (attack size and duration, reinforcement size,
alliance length, the minutes before a break) is stored as times, counts and 10-second steps,
so the bars live with their readers. All of it is what players ordered: not damage, arrival or losses.

- attacks: one attacker's orders into one player's base zone, chained while pauses last at most
  60 seconds, with at least one attack order. `targetedOrders` aim at the owner's own objects. An
  attack-move or attack on the ground does not say at whom, so without fixed teams it accuses nobody
  while `othersFighting` there. `defence` is the owner's own force. `support` has a row for every
  ally. `around` holds what the ally ordered into that base up to two minutes before and after, and on
  ground that also belongs to another base: "no help" may only be claimed where that is empty too.
- alliances (unlocked teams only): each time two players both set Ally, what they did together,
  who ended it and what was ordered before and after.
- tributes: the amount the command names and the fee rate the sender paid on top.

Attacks and raids together give the pressure a player was already under (C2, H2) and a rival's
help (R4). Departures are in matchFacts.result.eliminationOutcomeEvidence.
"""
from __future__ import annotations

from collections import defaultdict
import math

from building_sites import BuildingSites, building_id, readable
from engagement_statistics import build_base_zones
from production_timeline import project_production
from unit_selections import VERSION as SELECTION_VERSION, point_of, resolve_selections

VERSION = "AOF_DEED_EVIDENCE_V1"
ATTACK_PAUSE_MS = 60_000
STEP_MS = 10_000
BEFORE_BREAK_MS = 600_000
AROUND_ATTACK_MS = 120_000
BASE_MARGIN_TILES = 3.0
NO_LOBBY_TEAM = 1
RELIC = 285
STATIC_RESOURCE_CLASSES = {10, 30}  # Trees, mines and bushes; shore and deep-sea fish. Animals are not proof.
ZONE_ACTIONS = {"MOVE", "ORDER", "PATROL", "DE_ATTACK_MOVE", "ATTACK_GROUND"}
AREA_ATTACKS = {"DE_ATTACK_MOVE", "ATTACK_GROUND"}
INITIAL_STANCES = {2: "ALLY", 3: "NEUTRAL", 4: "ENEMY"}
COMMANDED_STANCES = {0: "ALLY", 1: "NEUTRAL", 3: "ENEMY"}
RESOURCES = ("wood", "food", "gold", "stone")


class _Relations:
    """Fixed teams, a locked free-for-all, or the stances each player set, by operation order."""

    def __init__(self, manifest, commands, complete):
        rows = manifest["participants"]
        settings = (manifest.get("match") or {}).get("settings") or {}
        self.players = [row["playerId"] for row in rows]
        self.teams = {row["playerId"]: row.get("lobbyTeamId") for row in rows}
        self.locked = settings.get("lockTeams")
        self.basis = "LOCKED_TEAMS" if self.locked is True else "RECORDED_STANCES"
        self.limits = []
        self.stances = {}
        if self.locked is True:
            return
        initial = settings.get("initialDiplomacyRaw") or {}
        for a in self.players:
            values = initial.get(str(a)) or []
            for b in self.players:
                if a != b:
                    stance = INITIAL_STANCES.get(values[b]) if b < len(values) else None
                    self.stances[a, b] = [(-1, 0, stance, None)]
                    if stance is None and "UNREAD_STARTING_STANCE" not in self.limits:
                        self.limits.append("UNREAD_STARTING_STANCE")
        for row in commands:
            pair = row["replaySlot"], row.get("targetReplaySlot")
            if pair not in self.stances:
                continue
            stance = COMMANDED_STANCES.get(row.get("diplomacyMode"))
            if stance is None and "UNREAD_STANCE_COMMAND" not in self.limits:
                self.limits.append("UNREAD_STANCE_COMMAND")
            if stance != self.stances[pair][-1][2]:
                self.stances[pair].append((row["operationOrdinal"], row["atMs"], stance, row["sourceEventId"]))
        if self.locked is not False:
            self.limits.append("UNREAD_TEAM_LOCK")
        if not complete:
            self.limits.append("UNREAD_COMMANDS")

    def stance(self, a, b, ordinal):
        """What a set towards b."""
        if self.locked is True:
            return "ALLY" if self.teams[a] is not None and self.teams[a] == self.teams[b] else "ENEMY"
        found = None
        for at, _, stance, _ in self.stances[a, b]:
            if at > ordinal:
                break
            found = stance
        return found

    def partners(self, player):
        """Everyone who was ever set to Ally by this player or the other way round. A team bonus may have applied."""
        if self.locked is True:
            return {other for other in self.players if other != player and self.stance(player, other, 0) == "ALLY"}
        return {b if a == player else a for (a, b), rows in self.stances.items()
                if player in (a, b) and any(row[2] in ("ALLY", None) for row in rows)}

    def allied(self, a, b, ordinal):
        return self.stance(a, b, ordinal) == self.stance(b, a, ordinal) == "ALLY"


def _non_combat(events, selections, objects, catalog, producers):
    """Units whose own orders, or the starting objects, show that they do not fight."""
    found = set(producers)
    initial = {}
    for row in objects:
        value = row["payload"]
        initial[value.get("instanceId")] = value
        roles = set(((catalog["units"].get(str(value.get("objectId")))) or {}).get("roleKeys") or ())
        if value.get("ownerPlayerId") != 0 and (
                roles & {"villager", "economic_unit", "trade_unit", "fishing_ship", "transport_ship"}
                or str(value.get("objectId")) in catalog["buildings"] or value.get("objectId") in (293, 434)):
            found.add(value.get("instanceId"))
    for event, (units, _) in zip(events, selections):
        name = event.get("sourceActionName")
        target = initial.get(event.get("targetInstanceId"))
        if name in {"BUILD", "WALL", "REPAIR"} or (
                name == "ORDER" and target and target.get("ownerPlayerId") == 0
                and target.get("classId") in STATIC_RESOURCE_CLASSES and target.get("objectId") != RELIC):
            found.update(units)
    return found


def _owners(events, selections, objects, builds, players):
    """Which player an instance belongs to: starting objects, own selections, or a building's exact site."""
    history = defaultdict(list)
    for row in objects:
        value = row["payload"]
        if value.get("ownerPlayerId") in players or value.get("ownerPlayerId") == 0:
            history[value.get("instanceId")].append((-1, value["ownerPlayerId"]))
    sites = defaultdict(set)
    for row in builds:
        if type(row.get("x")) in (int, float) and type(row.get("y")) in (int, float):
            sites[row["x"], row["y"]].add(row["replaySlot"])
    for event, (units, state) in zip(events, selections):
        for unit in units if state == "named" else ():
            rows = history[unit]
            if not rows or rows[-1][1] != event["actorPlayerId"]:
                rows.append((event["operationOrdinal"], event["actorPlayerId"]))
    for event in events:
        target, point = event.get("targetInstanceId"), point_of(event)
        if event.get("sourceActionName") == "ORDER" and target not in history and point and len(sites.get(point, ())) == 1:
            history[target].append((-1, next(iter(sites[point]))))

    def owner(instance, ordinal):
        rows = history.get(instance)
        if not rows:
            return None
        if len(rows) == 1:
            return rows[0][1]
        return next((player for at, player in reversed(rows) if at <= ordinal), None)
    return owner


def _steps(rows):
    """10-second steps. `newObjects` were not in an earlier step, so any cut can be recounted."""
    seen, result = set(), []
    for at, attack, units in rows:
        start = at // STEP_MS * STEP_MS
        if not result or result[-1]["atMs"] != start:
            result.append({"atMs": start, "orders": 0, "attackOrders": 0, "newObjects": 0})
        step = result[-1]
        step["orders"] += 1
        step["attackOrders"] += attack
        step["newObjects"] += len(set(units) - seen)
        seen.update(units)
    return result


def _force(rows):
    attacking = [row for row in rows if row[1]]
    return {
        "orders": len(rows), "attackOrders": len(attacking),
        "firstAtMs": rows[0][0] if rows else None, "lastAtMs": rows[-1][0] if rows else None,
        "firstAttackOrderAtMs": attacking[0][0] if attacking else None,
        "lastAttackOrderAtMs": attacking[-1][0] if attacking else None,
        "objects": len({unit for row in rows for unit in row[2]}),
        "attackingObjects": len({unit for row in attacking for unit in row[2]}),
    }


def _feature_rows(events, selections, non_combat, owner, zones):
    """Orders with a place, whose base zone they fall in, and whom they openly target."""
    rows, last_place = [], {}
    circles = [(player, z["x"], z["y"], z["radiusTiles"], z["activeFromMs"]) for player, own in zones.items() for z in own]
    # Since when a player built or gathers new units in another's zone: a unit's first place is unread there.
    footholds = {}
    for event, (units, state) in zip(events, selections):
        name, point = event.get("sourceActionName"), point_of(event)
        if name in ZONE_ACTIONS and point:
            at = event["timestampMs"]
            inside = {}
            for player, x, y, radius, since in circles:
                near = math.hypot(point[0] - x, point[1] - y)
                if near <= radius and since <= at and near < inside.get(player, math.inf):
                    inside[player] = near
            ranked = sorted(inside, key=lambda player: (inside[player], player))
            base = ranked[0] if ranked and (
                len(ranked) == 1 or inside[ranked[1]] - inside[ranked[0]] >= BASE_MARGIN_TILES) else None
            fighters = tuple(unit for unit in units if unit not in non_combat)
            instance = event.get("targetInstanceId") if name == "ORDER" else None
            target = None if instance is None else owner(instance, event["operationOrdinal"])
            rows.append({"at": at, "ordinal": event["operationOrdinal"], "actor": event["actorPlayerId"],
                         "name": name, "base": base, "inside": inside, "units": fighters, "all": units, "point": point,
                         "civilian": bool(units) and not fighters, "unread": state == "left_out", "target": target,
                         "unreadTarget": instance not in (None, -1) and target is None,
                         "from": {unit: last_place.get(unit) for unit in fighters}})
        if point and name in {"BUILD", "GATHER_POINT"}:
            for player, x, y, radius, since in circles:
                if math.hypot(point[0] - x, point[1] - y) <= radius:
                    key, since = (event["actorPlayerId"], player), max(since, event["timestampMs"])
                    footholds[key] = min(since, footholds.get(key, since))
        elif point:
            for unit in units:
                last_place[unit] = point
    return rows, footholds


def _chain(rows):
    groups = []
    for row in rows:
        if groups and row["at"] - groups[-1][-1]["at"] <= ATTACK_PAUSE_MS:
            groups[-1].append(row)
        else:
            groups.append([row])
    return groups


def _strikes(row, victim):
    """An attack order against this base or its defenders."""
    if row["name"] == "ORDER":
        return row["target"] == victim
    return row["name"] in AREA_ATTACKS


def _orders(rows, attacks):
    return [(row["at"], attacks(row), row["units"]) for row in rows]


def _in_zones(point, zones, at):
    return any(z["activeFromMs"] <= at and math.dist(point, (z["x"], z["y"])) <= z["radiusTiles"] for z in zones)


def _attacks(rows, footholds, relations, zones, tributes, left):
    by_base, by_place = defaultdict(list), defaultdict(list)
    for row in rows:
        if row["base"] is not None:
            by_base[row["base"]].append(row)
        for owner in row["inside"]:
            by_place[owner].append(row)
    result, unread = [], []
    for victim, here in by_base.items():
        by_actor = defaultdict(list)
        for row in here:
            by_actor[row["actor"]].append(row)
        for attacker, own in by_actor.items():
            if attacker == victim or relations.locked is True and relations.allied(attacker, victim, 0):
                continue
            # With unlocked teams an order into an ally's base is help unless the stance had already changed.
            hostile = [row for row in own if relations.stance(attacker, victim, row["ordinal"]) != "ALLY"]
            for group in _chain([row for row in hostile if not row["civilian"]]):
                first, last = group[0], group[-1]
                targets = sum(row["unreadTarget"] for row in group)
                if not any(_strikes(row, victim) for row in group):
                    if targets:
                        unread.append({"attackerPlayerId": attacker, "victimPlayerId": victim, "startedAtMs": first["at"],
                                       "endedAtMs": last["at"], "unreadTargetOrders": targets})
                    continue
                during = [row for row in here if first["ordinal"] <= row["ordinal"] and row["at"] <= last["at"]]
                provoked = [row for row in by_actor.get(victim, ())
                            if row["ordinal"] < first["ordinal"] and row["target"] == attacker]
                orders = _orders(group, lambda row: _strikes(row, victim))
                defence = _orders([row for row in during if row["actor"] == victim and not row["civilian"]],
                                  lambda row: row["name"] in AREA_ATTACKS or row["target"] == attacker)
                result.append({
                    "attackId": None, "attackerPlayerId": attacker, "victimPlayerId": victim,
                    "startedAtMs": first["at"], "endedAtMs": last["at"], "operationOrdinal": first["ordinal"],
                    **_force(orders), "steps": _steps(orders),
                    "targetedOrders": sum(row["target"] == victim for row in group),
                    "othersFighting": sorted({row["actor"] for row in during if row["actor"] not in (attacker, victim)
                                              and not row["civilian"] and (row["name"] in {*AREA_ATTACKS, "PATROL"} or row["target"] not in (None, 0, row["actor"]))}),
                    "patrolOrders": sum(row["name"] == "PATROL" for row in group),
                    "unreadTargetOrders": targets, "leftOutOrders": sum(row["unread"] for row in group),
                    "attackerStance": relations.stance(attacker, victim, first["ordinal"]),
                    "victimStance": relations.stance(victim, attacker, first["ordinal"]),
                    # The owner's last order against this attacker's objects in the same zone before the attack.
                    "ownerStruckHereBeforeAtMs": provoked[-1]["at"] if provoked else None,
                    "defence": {**_force(defence), "steps": _steps(defence)},
                    "support": _support(during, by_place[victim], first, last, attacker, victim, footholds, relations, zones, tributes, left),
                })
    result.sort(key=lambda row: (row["operationOrdinal"], row["attackerPlayerId"], row["victimPlayerId"]))
    for index, row in enumerate(result, 1):
        row["attackId"] = f"attack-{index}"
    return result, sorted(unread, key=lambda row: (row["startedAtMs"], row["attackerPlayerId"], row["victimPlayerId"]))


def _support(during, nearby, first, last, attacker, victim, footholds, relations, zones, tributes, left):
    result = []
    for helper in relations.players:
        if helper in (attacker, victim) or relations.allied(helper, attacker, first["ordinal"]):
            continue
        ally = relations.allied(helper, victim, first["ordinal"])
        own = [row for row in during if row["actor"] == helper and not row["civilian"]]
        against = lambda row: row["name"] in AREA_ATTACKS and ally or row["target"] == attacker
        if not ally and not any(row["target"] == attacker for row in own):
            continue
        # A unit's first order ever: it came from the helper's own buildings, unless some may stand here.
        foothold = footholds.get((helper, victim), math.inf) < last["at"]
        origin = {}
        for row in own:
            for unit, place in row["from"].items():
                origin.setdefault(unit, ("unknown" if foothold else "outside") if place is None else
                                  "stationed" if _in_zones(place, zones[victim], row["at"]) else "outside")
        arriving = {unit for unit, kind in origin.items() if kind == "outside"}
        orders = _orders(own, against)
        result.append({
            "playerId": helper, "allied": ally, "leftAtMs": left.get(helper), **_force(orders),
            "objectsFromOutside": len(arriving),
            "objectsStationed": sum(kind == "stationed" for kind in origin.values()),
            "objectsOfUnknownOrigin": sum(kind == "unknown" for kind in origin.values()),
            "steps": _steps([(at, attack, [unit for unit in units if unit in arriving]) for at, attack, units in orders]),
            # Places that also lie in the helper's own base zone: a shared choke point, not a rescue.
            "ordersOnSharedGround": sum(helper in row["inside"] for row in own),
            "leftOutOrders": sum(row["unread"] for row in own),
            "tributeSourceEventIds": [row["sourceEventId"] for row in tributes if row["fromPlayerId"] == helper
                                      and row["toPlayerId"] == victim and first["at"] <= row["atMs"] <= last["at"]],
            "around": _around(helper, victim, own, nearby, first["at"], last["at"], tributes),
        })
    return result


def _around(helper, victim, counted, nearby, start, end, tributes):
    """The same helper's fighters and tribute just outside the attack's time or place."""
    known = {row["ordinal"] for row in counted}
    rows = [row for row in nearby if row["actor"] == helper and not row["civilian"] and row["ordinal"] not in known
            and start - AROUND_ATTACK_MS <= row["at"] <= end + AROUND_ATTACK_MS]
    before, after = ([row["at"] for row in rows if row["at"] < start], [row["at"] for row in rows if row["at"] > end])
    given = [row["atMs"] for row in tributes if row["fromPlayerId"] == helper and row["toPlayerId"] == victim]
    return {"ordersBefore": len(before), "lastBeforeAtMs": max(before, default=None),
            "ordersAfter": len(after), "firstAfterAtMs": min(after, default=None),
            "ordersOnOverlappingGround": sum(start <= row["at"] <= end for row in rows),
            "tributesBefore": sum(start - AROUND_ATTACK_MS <= at < start for at in given),
            "tributesAfter": sum(end < at <= end + AROUND_ATTACK_MS for at in given)}


def _tributes(body, fee_rates):
    result = []
    for row in body["tributeEvents"]:
        amounts = {name: row.get(name) for name in RESOURCES}
        if not any(amounts.values()):
            continue  # The game writes an empty row for every player who receives nothing.
        rates = fee_rates.get(row["sourceEventId"]) or [None] * 4
        result.append({"sourceEventId": row["sourceEventId"], "atMs": row["atMs"],
                       "fromPlayerId": row["replaySlot"], "toPlayerId": row.get("targetReplaySlot"),
                       "amounts": amounts,
                       "feeRates": {name: round(rate, 4) if type(rate) in (int, float) and 0 <= rate <= 1 else None
                                    for name, rate in zip(RESOURCES, rates)}})
    return result


def _alliances(relations, rows, attacks, raids, tributes, left, end):
    result = []
    for index, a in enumerate(relations.players):
        for b in relations.players[index + 1:]:
            changes = sorted([(row, a, b) for row in relations.stances[a, b]]
                             + [(row, b, a) for row in relations.stances[b, a]], key=lambda item: item[0][0])
            stance, opened, found = {}, None, []
            for (ordinal, at, value, event_id), actor, other in changes:
                stance[actor] = value
                mutual = stance.get(a) == stance.get(b) == "ALLY"
                if mutual and opened is None:
                    opened = (ordinal, at, actor)
                elif not mutual and opened is not None:
                    gone = min((left[player] for player in (a, b) if player in left), default=end + 1) < at
                    found.append((opened, None if gone else (ordinal, at, actor, other, value, event_id)))
                    opened = None
            if opened is not None:
                found.append((opened, None))
            for position, (start, broken) in enumerate(found):
                until = broken[1] if broken else min(end, *(left.get(player, end) for player in (a, b)))
                row = {"playerIds": [a, b], "fromMs": start[1], "completedByPlayerId": start[2] if start[0] >= 0 else None,
                       "untilMs": until, "break": None,
                       "actedOn": _acted_on(a, b, start[1], until, attacks, raids, tributes)}
                if broken:
                    again = found[position + 1][0][1] if position + 1 < len(found) else None
                    row["break"] = _break(broken, start, again, relations, rows, attacks, left)
                result.append(row)
    return sorted(result, key=lambda row: (row["fromMs"], row["playerIds"]))


def _acted_on(a, b, start, until, attacks, raids, tributes):
    found = []
    against = {}
    for kind, rows in (("attackId", attacks), ("raidId", raids)):
        for row in rows:
            if row["attackerPlayerId"] in (a, b) and row["victimPlayerId"] not in (a, b) and start <= row["startedAtMs"] <= until:
                against.setdefault(row["victimPlayerId"], {a: [], b: []})[row["attackerPlayerId"]].append(
                    (row["startedAtMs"], row[kind]))
    for third, sides in sorted(against.items()):
        if sides[a] and sides[b]:
            found.append({"kind": "COMMON_ENEMY", "thirdPlayerId": third, "atMs": max(min(sides[a])[0], min(sides[b])[0]),
                          "episodeIds": [ref for side in (a, b) for _, ref in sorted(sides[side])]})
    for row in tributes:
        if {row["fromPlayerId"], row["toPlayerId"]} == {a, b} and start <= row["atMs"] <= until:
            found.append({"kind": "TRIBUTE", "atMs": row["atMs"], "byPlayerId": row["fromPlayerId"],
                          "sourceEventId": row["sourceEventId"]})
    for row in attacks:
        for helper in row["support"]:
            if {helper["playerId"], row["victimPlayerId"]} == {a, b} and helper["attackOrders"] and start <= row["startedAtMs"] <= until:
                found.append({"kind": "DEFENCE", "atMs": helper["firstAttackOrderAtMs"], "byPlayerId": helper["playerId"],
                              "attackId": row["attackId"]})
    return sorted(found, key=lambda row: (row["atMs"], row["kind"]))


def _break(broken, start, again, relations, rows, attacks, left):
    ordinal, at, breaker, other, stance, event_id = broken

    def side(actor, base):
        """Fighting units ordered into the other's base before the break, and strikes after it."""
        before = [row for row in rows if row["actor"] == actor and row["base"] == base and not row["civilian"]
                  and max(start[0], -1) < row["ordinal"] < ordinal and at - row["at"] <= BEFORE_BREAK_MS]
        after = [row for row in rows if row["actor"] == actor and row["ordinal"] > ordinal and (again is None or row["at"] < again)
                 and relations.stance(actor, base, row["ordinal"]) != "ALLY"
                 and (row["target"] == base or row["base"] == base and _strikes(row, base))]
        orders = _orders(before, lambda row: False)
        return {"playerId": actor, "leftAtMs": left.get(actor),
                "intoBaseBefore": {**{key: _force(orders)[key] for key in ("orders", "firstAtMs", "lastAtMs", "objects")},
                                   "steps": _steps(orders), "leftOutOrders": sum(row["unread"] for row in before)},
                "attacksOnOwnBaseBefore": [row["attackId"] for row in attacks if row["victimPlayerId"] == actor
                                           and row["startedAtMs"] <= at and at - row["endedAtMs"] <= BEFORE_BREAK_MS],
                "firstStrikeAfterAtMs": after[0]["at"] if after else None, "strikesAfter": len(after),
                "attacksAfter": [row["attackId"] for row in attacks if row["attackerPlayerId"] == actor
                                 and row["victimPlayerId"] == base and row["operationOrdinal"] > ordinal
                                 and (again is None or row["startedAtMs"] < again)]}
    return {"byPlayerId": breaker, "atMs": at, "operationOrdinal": ordinal, "sourceEventId": event_id, "newStance": stance,
            "otherStance": relations.stance(other, breaker, ordinal), "alliedAgainAtMs": again,
            "breaker": side(breaker, other), "other": side(other, breaker)}


class Reading:
    """Units, owners, relations and base zones of one recording, read once for every evidence section."""

    def __init__(self, analysis, *, manifest, catalog):
        body, events, objects = analysis["body"], analysis["actionEvents"], analysis["initialObjects"]
        gaps = analysis.get("economicCommandGaps")
        self.complete = body.get("bodyParseComplete") is True and gaps is not None and "all" not in gaps
        restore = ((analysis.get("recordingHeader") or {}).get("map") or {}).get("restore_time")
        # With either, whatever is counted may be too low and nothing is shown to be absent.
        self.limits = ([] if self.complete else ["INCOMPLETE_RECORDING"]) + ([] if restore == 0 else ["RESTORED_OR_UNKNOWN_START"])
        self.builds, self.walls = readable(body["buildEvents"]), readable(body["wallEvents"], "x", "y", "xEnd", "yEnd")
        self.unread_placements = len(body["buildEvents"]) + len(body["wallEvents"]) - len(self.builds) - len(self.walls)
        self.relations = _Relations(manifest, body["diplomacyEvents"], self.complete)
        self.ordinals = {event["eventId"]: event["operationOrdinal"] for event in events}
        self.producers = {unit for key in ("productionEvents", "researchEvents") for row in body[key]
                          for unit in row["producerObjectIds"]}
        self.selections = resolve_selections(events, self.producers, analysis.get("lastUnitHigh") or {})
        self.zones = build_base_zones(
            manifest=manifest, catalog=catalog, initial_objects=objects, build_events=self.builds)
        self.left = {row["replaySlot"]: row["atMs"] for row in body["resignations"]}
        self.non_combat = _non_combat(events, self.selections, objects, catalog, self.producers)
        self.owner = _owners(events, self.selections, objects, self.builds, set(self.relations.players))
        self.rows, self.footholds = _feature_rows(events, self.selections, self.non_combat, self.owner, self.zones)
        # Every starting building, by the ID it trains under, and the placed site of the others.
        self.starting = {row["payload"]["instanceId"]: building_id(row["payload"]["objectId"]) for row in objects
                         if row["payload"].get("ownerPlayerId") in self.relations.players
                         and str(row["payload"].get("objectId")) in catalog["buildings"]}
        self.sites = BuildingSites(events, self.builds, self.starting)
        self.production = project_production(analysis, self, manifest=manifest, catalog=catalog)


def project_deed_evidence(analysis, reading, *, raid_statistics):
    body, events = analysis["body"], analysis["actionEvents"]
    gaps = analysis.get("economicCommandGaps")
    relations, selections, zones, left = reading.relations, reading.selections, reading.zones, reading.left
    rows, footholds = reading.rows, reading.footholds
    tributes = _tributes(body, analysis.get("tributeFeeRates") or {})
    attacks, unread_attacks = _attacks(rows, footholds, relations, zones, tributes, left)
    raids = sorted((raid for player in raid_statistics.values() for raid in player["raidEvidence"]["initiatedEpisodes"]),
                   key=lambda raid: (raid["startedAtMs"], raid["raidId"]))
    repeats = defaultdict(lambda: {"repeated": 0, "left_out": 0})
    for event, (_, state) in zip(events, selections):
        if state in ("repeated", "left_out"):
            repeats[event["actorPlayerId"]][state] += 1
    limits = [*relations.limits, *reading.limits]
    return {
        "version": VERSION,
        "coverage": {
            # Any limit leaves everything that must be shown to be absent, such as help that never came, Pending.
            "limits": sorted(set(limits)), "commandGapFromMs": (gaps or {}).get("all"),
            "relations": relations.basis,
            "observedUntilMs": body["durationMs"], "selectionVersion": SELECTION_VERSION,
            "repeatedOrders": [{"playerId": player, "read": repeats[player]["repeated"],
                                "leftOut": repeats[player]["left_out"]} for player in relations.players],
        },
        "baseZones": [{"playerId": player, "x": zone["x"], "y": zone["y"], "radiusTiles": zone["radiusTiles"],
                       "activeFromMs": zone["activeFromMs"], "source": zone["source"], "sourceEventId": zone["sourceEventId"]}
                      for player, own in sorted(zones.items()) for zone in own],
        "attacks": attacks,
        # Orders at objects whose owner the recording never shows: an attack is possible, not proven.
        "unreadAttacks": unread_attacks,
        "alliances": [] if relations.locked is True else _alliances(
            relations, rows, attacks, raids, tributes, left, body["durationMs"]),
        "tributes": tributes,
    }
