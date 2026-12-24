"""What each building was ordered to make, one item after another at the nominal time.

An estimate from orders, not a count of finished units. The game also records orders it refuses,
for example for lack of food, so it is usually too high; `villagersSeen` in the opening evidence is
what a recording proves. Cancellations are applied. Research goes before the units ordered in its
building: in genuine recordings each new age is first used too early for anything else.
"""
from __future__ import annotations

from building_sites import building_id
from canonical_io import ROOT, read_json
from economy_statistics import _tech_research_ms

SPEED = read_json(ROOT / "entity-catalog" / "production-speed-188329.json")
AGE_RESEARCH = read_json(ROOT / "entity-catalog" / "age-research-188329.json")
AGE_IDS = (101, 102, 103)
CANCEL_ORDERS = {4: False, 260: True}  # SPECIAL order: one item, or with Shift the whole slot.
TOWN_CENTER, CONSCRIPTION = 109, 315


class _Queue:
    """Slot 0 is the item in the works. The items waiting behind it are stacked by kind from slot 1."""

    def __init__(self):
        self.waiting, self.done, self.current = [], [], None
        self.cancelled = self.unmatched = self.waited = self.held_until = self.unread = 0

    def advance(self, at):
        while self.current and self.current["end"] <= at:
            finished = self.current
            self.done.append(finished)
            self.current = None
            if self.waiting:
                self._start(self.waiting.pop(0), finished["end"])

    def _start(self, item, at):
        self.current = {**item, "start": at, "end": at + item["duration"]}

    def stop(self, at):
        """The work so far counts, the item does not."""
        if self.current["start"] < at:
            self.done.append({**self.current, "end": at, "finished": False})
        self.current = None

    def left(self, at):
        return (self.current["end"] - at if self.current else 0) + sum(item["duration"] for item in self.waiting)

    def order(self, item, at):
        self.advance(at)
        if self.current:
            self.waiting.append(item)
        else:
            self._start(item, at)

    def research(self, item, at):
        """Research goes before every unit, even the one in training, which goes on afterwards.

        `holdMs`: how much longer that unit can have held it up instead.
        """
        self.advance(at)
        if self.current and self.current["key"][0] == "unit":
            unit, rest = self.current, self.current["end"] - at
            self.stop(at)
            self.waiting.insert(0, {**unit, "duration": rest})
            self._start({**item, "holdMs": rest}, at)
        elif self.current:
            place = next((index for index, waiting in enumerate(self.waiting) if waiting["key"][0] == "unit"), len(self.waiting))
            self.waiting.insert(place, {**item, "holdMs": self.current.get("holdMs", 0)})
        else:
            self._start({**item, "holdMs": 0}, at)

    def cancel(self, slot, whole, at):
        """The cancelled items, or none when the slot is empty here."""
        self.advance(at)
        if slot == 0 and self.current and at < self.held_until:
            # The unit that was in the works when the age-up was clicked still held slot 0.
            self.held_until = 0
            return []
        if slot == 0 and self.current:
            found = [self.current]
            self.stop(at)
            if self.waiting:
                self._start(self.waiting.pop(0), at)
        else:
            stacks = []
            for index, item in enumerate(self.waiting):
                if stacks and self.waiting[stacks[-1][-1]]["key"] == item["key"]:
                    stacks[-1].append(index)
                else:
                    stacks.append([index])
            taken = stacks[slot - 1] if type(slot) is int and 1 <= slot <= len(stacks) else []
            taken = taken if whole else taken[-1:]
            found = [self.waiting[index] for index in taken]
            self.waiting = [item for index, item in enumerate(self.waiting) if index not in taken]
        self.cancelled += len(found)
        self.unmatched += not found
        return found

    def age_up(self, item, at):
        """(when it starts, how much later it can have started). Units go on afterwards."""
        self.advance(at)
        self.waited += sum(waiting["key"][0] == "unit" for waiting in self.waiting)
        self.research(item, at)
        start, hold = self.current["start"], None
        for row in (self.current, *self.waiting):
            if row["key"] == item["key"]:
                hold = row["holdMs"]
                break
            start = (self.current["end"] if row is self.current else start + row["duration"])
        self.held_until = at + hold
        return start, hold


def _rate(civilization, building, age):
    rates = (SPEED["civilizations"].get(str(civilization)) or {}).get("townCenterRates")
    return rates[age] if rates and building == TOWN_CENTER else 1


def _faster(player, civilizations, partners, researched):
    """Buildings that can have trained faster than projected, None where a civilization is unknown,
    whether research can have been faster, and whether a team bonus leaves the age-up time open."""
    own = SPEED["civilizations"].get(str(civilizations[player]))
    if own is None:
        return None, True, True
    buildings, research, ages = set(own["own"]), bool(own.get("ownResearch")), False
    for other in {player} | partners:
        row = SPEED["civilizations"].get(str(civilizations.get(other)))
        if row is None:
            return None, True, True
        buildings |= set(row["team"])
        research = research or bool(row.get("teamResearch"))
        ages = ages or bool(row.get("teamAgeResearch"))
    if CONSCRIPTION in researched:
        buildings |= set(SPEED["conscriptionBuildings"])
    # A Town Center's own rate is applied, not left open.
    return sorted(buildings - ({TOWN_CENTER} if own.get("townCenterRates") else set())), research, ages


class Production:
    """One player's queues and age requests, and what is known of the speed they were worked at."""

    def __init__(self, civilization, faster, research_faster, known, age_times):
        self.civilization, self.faster, self.research_faster = civilization, faster, research_faster
        # False with a handicap, in another build or for an unknown civilization: every time is then open.
        self.known, self.age_times = known, age_times
        self.queues, self.ages, self.reached, self.cancelled = {}, [], [], []
        self.unknown = {}  # Technologies our catalogue lacks, as some custom games have: asked for, time unknown.

    def queue(self, instance):
        return self.queues.setdefault(instance, _Queue())

    def level(self, at):
        return max((index for arrival, index in self.reached if arrival <= at), default=0)

    def made(self, sort, number, until):
        return sum(item["key"] == (sort, number) and item["end"] <= until and item.get("finished", True)
                   for queue in self.queues.values() for item in queue.done)

    def technologies(self):
        """Every technology that was not cancelled, ages left out."""
        found = {}
        for queue in self.queues.values():
            end, waiting = queue.current["end"] if queue.current else 0, []
            for item in queue.waiting:
                end += item["duration"]
                waiting.append({**item, "end": end})
            for item in [*queue.done, *([queue.current] if queue.current else []), *waiting]:
                sort, number = item["key"]
                if sort == "technology" and number not in AGE_IDS and item.get("finished", True):
                    found.setdefault(number, item)
        return found


def _withdraw(own, technology, at):
    """Take back earlier requests: the game offers a technology again only when an earlier click did not stand."""
    key = ("technology", technology)
    for queue in own.queues.values():
        queue.advance(at)
        queue.waiting = [item for item in queue.waiting if item["key"] != key]
        queue.done = [{**item, "finished": False} if item["key"] == key else item for item in queue.done]
        if queue.current and queue.current["key"] == key:
            queue.stop(at)


def _age_up(own, technology, instance, at, code, nominal):
    _withdraw(own, technology, at)
    earlier = [row for row in own.ages if row["technologyId"] == technology]
    own.ages = [row for row in own.ages if row["technologyId"] != technology]
    own.reached = [row for row in own.reached if row[1] != AGE_IDS.index(technology) + 1]
    time = own.age_times.get(technology)
    start, hold = own.queue(instance).age_up({"key": ("technology", technology), "duration": nominal if time is None else time,
                                                "sourceEventId": code}, at)
    own.ages.append({"technologyId": technology, "atMs": at, "startsAtMs": start, "sourceEventId": code, "instanceId": instance,
                     "requests": sum(row["requests"] for row in earlier) + 1,
                     "mayStartLaterMs": hold, "unclearCancellation": False, "cancelledAtMs": None})
    if time is not None:
        own.reached.append((start + time, AGE_IDS.index(technology) + 1))


def _cancel(own, instance, slot, whole, at):
    queue = own.queue(instance)
    queue.advance(at)
    age = queue.current["key"] if queue.current and queue.current["key"][1] in AGE_IDS and queue.current["key"][0] == "technology" else None
    held = at < queue.held_until
    found = queue.cancel(slot, whole, at)
    for item in found:
        own.cancelled.append({"key": item["key"], "atMs": at, "sourceEventId": item["sourceEventId"]})
        if item["key"][0] == "technology" and item["key"][1] in AGE_IDS:
            next(row for row in own.ages if row["technologyId"] == item["key"][1])["cancelledAtMs"] = at
            own.reached = [row for row in own.reached if row[1] != AGE_IDS.index(item["key"][1]) + 1]
    # Behind a unit in training, or in a slot that is empty here, it may have been the age-up that was cancelled.
    if age and slot and (held or not found):
        next(row for row in own.ages if row["technologyId"] == age[1])["unclearCancellation"] = True


def project_production(analysis, reading, *, manifest, catalog):
    """{player: Production}, from every queue, research and cancel order in recorded order."""
    body = analysis["body"]
    conditions = (analysis.get("recordingHeader") or {}).get("gameConditions") or {}
    handicaps = {row["replaySlot"]: (row.get("handicapPercent") or {}).get("value") for row in conditions.get("players") or []}
    civilizations = {row["playerId"]: (row.get("civilization") or {}).get("rawId") for row in manifest["participants"]}
    build = manifest["source"].get("gameBuild")
    players = {}
    for player, civilization in civilizations.items():
        researched = {row["technologyId"] for row in body["researchEvents"] if row["replaySlot"] == player}
        faster, research, open_ages = _faster(player, civilizations, reading.relations.partners(player), researched)
        known = build == SPEED["gameBuild"] and handicaps.get(player) == 100 and faster is not None
        rates = (AGE_RESEARCH["civilizations"].get(str(civilization)) or {}).get("rates")
        times = {technology: round(seconds * 1000 / rate) for technology, seconds, rate in zip(
            AGE_IDS, AGE_RESEARCH["researchSeconds"].values(), rates)} if known and rates and not open_ages else {}
        players[player] = Production(civilization, faster, research, known, times)
    production = {row["sourceEventId"]: row for row in body["productionEvents"]}
    requested = {row["sourceEventId"]: row for row in body["researchEvents"]}
    for event, (units, _) in zip(analysis["actionEvents"], reading.selections):
        own, at, code = players.get(event["actorPlayerId"]), event["timestampMs"], event["eventId"]
        if own is None:
            continue
        if code in production:
            row = production[code]
            amount, producers, unit = row["signedAmount"], row["producerObjectIds"], catalog["units"].get(str(row["unitId"]))
            if type(amount) is not int or amount <= 0 or not producers or unit is None:
                for producer in producers:
                    own.queue(producer).unread += 1
                continue
            for producer in producers:
                own.queue(producer).advance(at)
            for _ in range(amount):
                # Over several buildings the next unit goes to the one free first.
                producer = min(producers, key=lambda number: (own.queue(number).left(at), number))
                kind = building_id(row.get("producerBuildingTypeId") or reading.starting.get(producer))
                duration = round(unit["trainTime"] * 1000 / _rate(own.civilization, kind, own.level(at)))
                own.queue(producer).order({"key": ("unit", row["unitId"]), "duration": duration, "askedAtMs": at,
                                           "sourceEventId": code}, at)
        elif code in requested:
            row = requested[code]
            technology, producers = row["technologyId"], row["producerObjectIds"]
            tech = catalog["technologies"].get(str(technology))
            if not producers or tech is None:
                own.unknown[technology] = at
                for producer in producers:
                    own.queue(producer).unread += 1
                continue
            if technology in AGE_IDS:
                _age_up(own, technology, producers[0], at, code, round(tech["researchTime"] * 1000))
                continue
            _withdraw(own, technology, at)
            time = _tech_research_ms(own.civilization, technology, catalog) / _rate(
                own.civilization, reading.starting.get(producers[0]), own.level(at))
            own.queue(producers[0]).research({"key": ("technology", technology), "duration": round(time), "askedAtMs": at,
                                              "sourceEventId": code}, at)
        elif event["sourceActionName"] == "SPECIAL" and units:
            payload = event.get("payload") or {}
            if payload.get("order_id") in CANCEL_ORDERS:
                _cancel(own, units[0], payload.get("slot_id"), CANCEL_ORDERS[payload["order_id"]], at)
    for own in players.values():
        for queue in own.queues.values():
            queue.advance(body["durationMs"])
    return players


def runs(queue, until):
    """Items made one after another without a pause, joined while they are of one kind."""
    # A stopped item counts its time only.
    result = []
    for item in [*queue.done, *([queue.current] if queue.current else [])]:
        if item["start"] >= until:
            break
        sort, number = item["key"]
        last = result[-1] if result else None
        each, finished = item["duration"], item.get("finished", True)
        if last and last.get(sort + "Id") == number and last["endMs"] == item["start"] and (
                last["eachMs"] == each and finished and last["count"]):
            last["count"] += 1
            last["endMs"] = item["end"]
        else:
            result.append({sort + "Id": number,
                           "count": int(finished), "eachMs": each, "startMs": item["start"], "endMs": item["end"]})
    return result
