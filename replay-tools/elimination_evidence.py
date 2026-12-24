"""When each player left a free-for-all, and whether the recording proves the order.

A recording holds resignations. It has no entry for a player who is beaten
without resigning, so "resigned later" alone never proves "was beaten later".
A player is proven to be still in the Game at a moment only by
- a command to their own units or buildings at or after that moment, or
- being the only player whose resignation ended the Game.
`limits` name what makes the whole Game unusable. `unprovenPairs` name single
comparisons that stay open, so one doubt never hides another proven place.
How the Game was won is not recorded, so this never claims a special victory.
"""
from __future__ import annotations

VERSION = "AOF_FFA_RESIGNATION_ORDER_V1"
RESIGN_LAYOUT = "de_legacy_resign_v1"
NO_LOBBY_TEAM = 1


def _last_own_commands(actions):
    """Commands that name the actor's selected objects. Flares, tribute and resignations name none."""
    last = {}
    for event in actions:
        if (event.get("objectInstanceIds") and event.get("sourceActionName") != "RESIGN"
                and (event.get("decode") or {}).get("status") != "failed"):
            last[event["actorPlayerId"]] = {
                "atMs": event["timestampMs"], "operationOrdinal": event["operationOrdinal"],
                "sourceEventId": event["eventId"]}
    return last


def _is_free_for_all(players):
    teams = [row.get("lobbyTeamIdRaw") for row in players]
    named = [team for team in teams if team != NO_LOBBY_TEAM]
    return (len(players) >= 3 and all(type(team) is int and team >= NO_LOBBY_TEAM for team in teams)
            and len(set(named)) == len(named))


def project_elimination_evidence(analysis, facts):
    """Read departures from match facts and the same analysis that produced them."""
    game, result = facts["game"], facts["result"]
    slots = [row["playerId"] for row in facts["players"]]
    last = _last_own_commands(analysis.get("actionEvents") or [])
    resigns = sorted(result["resignationEvidence"], key=lambda row: row.get("operationOrdinal", -1))
    end = game.get("observedDurationMs")
    restore = facts["headerFieldCandidates"].get("map.restore_time")
    restored = None if type(restore) not in (int, float) else restore != 0
    locked = (facts["rules"].get("lockTeams") or {}).get("value")
    commands = any(facts["diplomacy"]["commandTimelines"].values())
    # Locked teams cannot change stance. An unlocked lobby allowed diplomacy even if nobody used it.
    diplomatic = False if locked is True and not commands else True if locked is False or commands else None

    limits = []
    if not _is_free_for_all(facts["players"]):
        limits.append("NOT_A_FREE_FOR_ALL")
    if diplomatic is not False:
        limits.append("DIPLOMACY_NOT_EXCLUDED")
    if restored is not False:
        limits.append("RESTORED_OR_UNKNOWN_START")
    if game.get("bodyParseComplete") is not True or game.get("resignationCommandCount") != len(resigns):
        limits.append("INCOMPLETE_RECORDING")
    if any(row.get("disconnected") is not False or row.get("commandLayout") != RESIGN_LAYOUT for row in resigns):
        limits.append("DISCONNECTED_OR_UNREAD_DEPARTURE")

    left = {row["replaySlot"]: row for row in resigns}
    if len(left) != len(resigns) or any(
            last[slot]["operationOrdinal"] > row["operationOrdinal"]
            for slot, row in left.items() if slot in last):
        limits.append("CONTRADICTORY_DEPARTURE")
    if len(left) != len(slots) - 1:
        limits.append("RESIGNATION_MISSING" if len(left) < len(slots) else "NO_SURVIVOR")
    final = resigns[-1] if resigns else None
    if not final or final["atMs"] != end or not any(
            (row.get("decoded") or {}).get("world_time") == end and row["timestampMs"] == end
            and row["operationOrdinal"] > final["operationOrdinal"] for row in result["postgameEvidence"]):
        limits.append("END_NOT_AT_LAST_RESIGNATION")

    ended_game = [row["replaySlot"] for row in resigns if row["atMs"] == end]
    unproven = [
        {"replayPlayerId": later["replaySlot"], "otherReplayPlayerId": earlier["replaySlot"]}
        for earlier in resigns for later in resigns
        if later is not earlier and later["atMs"] >= earlier["atMs"]
        and ended_game != [later["replaySlot"]]
        and last.get(later["replaySlot"], {"atMs": -1})["atMs"] < earlier["atMs"]]
    return {
        "adapterVersion": VERSION,
        "source": "RECORDED_RESIGNATIONS_AND_OWN_COMMANDS",
        "sourceHash": facts["source"]["replaySha256"],
        "limits": limits,
        "diplomacyEnabled": diplomatic,
        "restoredGame": restored,
        "departures": [{
            "replayPlayerId": row["replaySlot"], "atMs": row["atMs"],
            "operationOrdinal": row["operationOrdinal"], "sourceEventId": row["sourceEventId"],
            "disconnected": row.get("disconnected"),
            "lastOwnCommand": last.get(row["replaySlot"]),
        } for row in resigns],
        # The winner, and anyone beaten without resigning. Their last sign of play, not when they were out.
        "withoutResignation": [{"replayPlayerId": slot, "lastOwnCommand": last.get(slot)}
                               for slot in slots if slot not in left],
        # Nothing shows this player still in the Game when the other one left. Objects, not
        # pairs: Firestore stores these facts and refuses an array inside an array.
        "unprovenPairs": unproven,
    }
