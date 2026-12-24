"""What the published statistics read: true unit lists, orders that were not cancelled, real age times.

Every detector and formula stays as it is; only its input is corrected. Orders the game refused cannot be
told apart, so amounts are still requests. The stored events and the evidence parts keep the raw orders.
"""
from __future__ import annotations

from collections import Counter

VERSION = "AOF_STATISTICS_INPUT_V2"
AGES = {101: "feudal", 102: "castle", 103: "imperial"}


def _actions(events, selections):
    result = []
    for event, (units, _) in zip(events, selections):
        units = list(units)
        result.append(event if units == event.get("objectInstanceIds") else {**event, "objectInstanceIds": units})
    return result


def _cancelled(production, used_later):
    """{order: units cancelled from it}. An age-up that was used later without another click stood."""
    counts = Counter()
    for own in production.values():
        kept = {row["sourceEventId"] for row in own.ages if row["cancelledAtMs"] is not None and used_later(own, row)}
        counts.update(row["sourceEventId"] for row in own.cancelled if row["sourceEventId"] not in kept)
    return counts


def _body(body, cancelled):
    production = []
    for row in body["productionEvents"]:
        less = cancelled.get(row["sourceEventId"], 0)
        if less:
            amount = max(0, row["signedAmount"] - less)
            if not amount:
                continue
            row = {**row, "amount": amount, "signedAmount": amount, "requestedAmountPositive": amount}
        production.append(row)
    return {**body, "productionEvents": production,
            "researchEvents": [row for row in body["researchEvents"] if not cancelled.get(row["sourceEventId"])]}


def corrected_input(analysis, reading, manifest, used_later):
    """(action events, body, manifest) for the published statistics."""
    participants = []
    for row in manifest["participants"]:
        own = reading.production[row["playerId"]]
        waits = {item["technologyId"]: item["startsAtMs"] - item["atMs"] for item in own.ages}
        # A missing time is unknown, never the standard one.
        participants.append({**row, "ageResearch": {
            age: {"durationMs": own.age_times.get(technology), "waitMs": waits.get(technology, 0)}
            for technology, age in AGES.items()}})
    return (_actions(analysis["actionEvents"], reading.selections),
            _body(analysis["body"], _cancelled(reading.production, used_later)),
            {**manifest, "participants": participants})
