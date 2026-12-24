"""Versioned recording context. Header facts and observed commands are not outcomes."""
from __future__ import annotations

from copy import deepcopy
import math

MATCH_FACTS_VERSION = "AOF_RECORDING_MATCH_FACTS_V1"

HEADER_KEYS = {
    "de": ("build", "timestamp", "guid", "rms_map_id", "rms_filename", "rms_mod_id",
           "difficulty_id", "population_limit", "speed", "rated", "victory_type_id",
           "starting_resources_id", "starting_age_id", "ending_age_id", "treaty_length",
           "team_together", "lock_teams", "multiplayer", "all_technologies", "game_type_id",
           "map_name", "mod", "visibility_id", "animals_enabled", "data_mod", "data_mod_id", "dataset", "dataset_version",
           "lock_speed", "cheats", "record_game", "shared_exploration", "team_positions",
           "predators_enabled", "turbo_enabled", "hidden_civs", "random_positions", "dlc_ids"),
    "lobby": ("map_size", "population", "game_type_id", "reveal_map_id", "seed", "lock_teams"),
    "scenario": ("map_id", "map_name", "difficulty_id"),
    "metadata": ("speed", "owner_id"),
    "map": ("dimension", "restore_time", "all_visible", "name"),
}


def compact_header(header):
    """Keep inference-relevant fields without duplicating chat, terrain or names."""
    result = {key: deepcopy(header.get(key)) for key in
              ("version", "game_version", "save_version", "log_version")}
    for section, keys in HEADER_KEYS.items():
        raw = header.get(section) or {}
        result[section] = {key: deepcopy(raw[key]) for key in keys if key in raw}
    result["gameConditions"] = game_conditions(header)
    return result


def _safe(value):
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError("Non-finite recording context")
    if isinstance(value, dict):
        for child in value.values():
            _safe(child)
    elif isinstance(value, list):
        for child in value:
            _safe(child)


def project_match_facts(analysis):
    source = deepcopy(analysis["source"])
    source["canonicalNormalizerVersion"] = (analysis.get("canonicalVersions") or {}).get("normalizerVersion")
    manifest = analysis["manifest"]
    match = manifest.get("match") or {}
    header = analysis.get("recordingHeader") or {}
    header_source = analysis.get("recordingHeaderSource")
    raw_settings = deepcopy(match.get("settings") or {})
    map_data = deepcopy((manifest.get("initialState") or {}).get("map") or {})
    players = sorted(manifest["participants"], key=lambda row: row["playerId"])
    ids = [row["playerId"] for row in players]
    if len(set(ids)) != len(ids) or any(type(player) is not int or player <= 0 for player in ids):
        raise ValueError("Recording context requires unique replay player IDs")
    def observed(value, path):
        return {"value": deepcopy(value), "status": "DECODED" if value is not None else "UNKNOWN",
                "sourcePath": path if value is not None else None,
                "meaning": "parser_reported_header_field"}
    rules = {key: observed(value, "canonical.match.settings." + key)
             for key, value in sorted(raw_settings.items()) if key != "initialDiplomacyRaw"}
    # Preserve both source domains so edition conflicts/zero/false never disappear.
    candidates = {}
    for section, values in header.items():
        if section != "gameConditions" and isinstance(values, dict):
            candidates.update({section + "." + key: value for key, value in values.items()})
    affiliations = [{"playerId": row["playerId"], "replaySlot": row.get("number"),
                     "lobbyTeamIdRaw": row.get("lobbyTeamId"),
                     "civilization": deepcopy(row.get("civilization")),
                     "colorId": row.get("colorId"), "isRecorder": row.get("isRecorder"),
                     "assignmentMeaning": "raw_lobby_assignment_not_effective_temporal_alliance"}
                    for row in players]
    groups = {}
    for row in affiliations:
        team = row["lobbyTeamIdRaw"]
        if type(team) is int:
            groups.setdefault(team, []).append(row["playerId"])
    postgame = deepcopy(analysis.get("postgameEvents") or [])
    resignations = deepcopy((analysis.get("body") or {}).get("resignations") or [])
    for event in postgame:
        if not event.get("sourceEventId") or type(event.get("operationOrdinal")) is not int:
            raise ValueError("Postgame context requires source chronology")
    result = {
        "modelVersion": MATCH_FACTS_VERSION,
        "identityNamespace": "CANONICAL_REPLAY_PLAYER_ID",
        "source": source, "headerSource": deepcopy(header_source),
        "game": {"guid": match.get("guid"), "observedDurationMs": match.get("durationMs"),
                 "bodyParseComplete": (analysis.get("body") or {}).get("bodyParseComplete"),
                 "resignationCommandCount": ((analysis.get("body") or {}).get("allActionCounts") or {}).get("RESIGN", 0),
                 "completionStatus": match.get("completionStatus", "unknown"),
                 "durationMeaning": "observed_recording_interval_not_proven_full_game",
                 "recordingVersion": {key: header.get(key) for key in
                                      ("version", "game_version", "save_version", "log_version")}},
        "map": {**map_data, "identityMeaning": "decoded_ids_and_rms_metadata_not_qualified_map_label"},
        "rules": rules,
        "headerFieldCandidates": deepcopy(candidates),
        "players": affiliations,
        "lobbyGroups": [{"lobbyTeamIdRaw": team, "memberPlayerIds": members,
                        "effectiveAllianceEstablished": False}
                       for team, members in sorted(groups.items())],
        "diplomacy": {"initialRawByPlayer": deepcopy(raw_settings.get("initialDiplomacyRaw") or {}),
                      "normalizedInitialEdges": deepcopy(manifest.get("initialDiplomacy") or []),
                      "commandTimelines": deepcopy((analysis.get("fundamentals") or {}).get(
                          "directedDiplomacyCommandTimelines") or {}),
                      "effectiveRuntimeStateQualified": False},
        "result": {"qualification": "UNRESOLVED", "winnerPlayerIds": None, "loserPlayerIds": None,
                   "canonicalWinnerClaims": deepcopy(match.get("winnerPlayerIds") or []),
                   "canonicalWinnerTeamClaims": deepcopy(match.get("winnerTeamIds") or []),
                   "canonicalWinnerEvidence": deepcopy(match.get("winnerEvidence")),
                   "postgameEvidence": postgame, "resignationEvidence": resignations,
                   "reason": "decoded_postgame_and_resignations_do_not_establish_authoritative_outcome",
                   "officialResultAuthority": "league_Game.canonicalResult_with_current_revision_and_dispute_state"},
        "coverage": {"headerCandidates": "AVAILABLE" if header_source else "UNAVAILABLE",
                     "normalizedInitialDiplomacy": "AVAILABLE" if manifest.get("initialDiplomacy") else "UNAVAILABLE",
                     "postgameObserved": bool(postgame),
                     "officialReplayOutcome": "UNAVAILABLE"},
        "policy": {"automaticResultSubmissionEnabled": False, "rewardsEnabled": False,
                   "relationshipScoringEnabled": False, "reputationScoringEnabled": False,
                   "rawFactsVisibleByDefault": False},
    }
    _safe(result)
    return result


# Exact labels from verified recorder locales. Never retain the text or infer by line position.
_MODE_LABELS = (
    ("Empire Wars Mode: ", "Sudden Death Mode: ", "Regicide Mode: ", "Yes", "No"),
    ("Modo Guerras imperiales: ", "Modo Muerte súbita: ", "Modo Regicidio: ", "Sí", "No"),
    ("Modo de Imperios en guerra: ", "Modo de Combate total ", "Modo Regicida: ", "Sí", "No"),
    ("Modo Guerras Imperiais: ", "Modo Morte Súbita: ", "Modo Regicídio: ", "Sim", "Não"),
    ("帝国战争模式： ", "主城保卫战模式： ", "弑君模式： ", "是", "否"),
)


# DE strings 9322 and 9755–9758. The lobby field also reads zero on explored maps.
_VISIBILITY_LABELS = {
    "Map Visibility: ": ("Normal", "Explored", "All Visible", "No Fog"),
    "Visibilidad del mapa: ": ("Normal", "Explorado", "Todo visible", "Sin niebla"),
    "Visibilidade do Mapa: ": ("Normal", "Explorado", "Tudo Visível", "Sem Névoa"),
    "地图能见度： ": ("正常", "已探索", "全部可视", "无战雾"),
}


def _visibility(text):
    try:
        lines = (text or b"").decode().splitlines()
    except UnicodeDecodeError:
        return None
    matches = [(line[len(label):], choices) for label, choices in _VISIBILITY_LABELS.items()
               for line in lines if line.startswith(label)]
    if len(matches) != 1:
        return None
    value, choices = matches[0]
    return choices.index(value) if value in choices else None


def _decoded(value):
    import base64
    if isinstance(value, dict) and isinstance(value.get("bytesBase64"), str):
        value = base64.b64decode(value["bytesBase64"], validate=True)
    if isinstance(value, bytes):
        return value.rstrip(b"\0")
    if isinstance(value, str):
        return value.rstrip("\0").encode()


def _mode(text, index):
    try:
        lines = (text or b"").decode().splitlines()
    except UnicodeDecodeError:
        return None
    values = [{yes: True, no: False}.get(line[len(labels[index]):])
              for *labels, yes, no in _MODE_LABELS for line in lines if line.startswith(labels[index])]
    return values[0] if len(values) == 1 else None


# Raw building IDs in aoe2de-188329-v2.json: Barracks, Siege Workshop, Watch Tower, Castle, Archery
# Range, Stable, Guard Tower, Keep, Bombard Tower, Krepost, Donjon. Walls, gates, Outposts and Docks are not here.
_MILITARY_BUILDINGS = frozenset({12, 49, 79, 82, 87, 101, 234, 235, 236, 1251, 1665})
# Other Town Center IDs, and the five parts every genuine starting Town Center comes with.
_TOWN_CENTER_TRACES = frozenset({71, 621, 618, 619, 620, 890, 1649})


# Terrain IDs from SiegeEngineers/aoc-reference-data, data/datasets/100.json, key "terrain".
# Land units cannot cross these. Shallows, fords, beaches, ice and bridges are walkable, so they are not water here.
_WATER = frozenset({1, 15, 22, 23, 57, 58, 95, 96, 97, 98, 99})
# 26 (navigable ice) and 47 (black) stay unnamed because who can cross them is unproven. The list omits 110, 112 and
# 113; they cover ground on genuine Arabia and Arena.
_LAND = frozenset(range(110)) - _WATER - {26, 33, 34, 38, 39, 43, 44, 47, 61, 62, 103} | {110, 112, 113}


def _landmasses(terrain, size, blocked):
    """Label tiles that connect without crossing a blocked one. Forest, cliffs and buildings never block."""
    labels = [-1] * len(terrain)
    for start, kind in enumerate(terrain):
        if labels[start] != -1 or kind in blocked:
            continue
        labels[start] = start
        queue = [start]
        for tile in queue:
            x = tile % size
            for other, inside in ((tile - 1, x > 0), (tile + 1, x < size - 1),
                                  (tile - size, tile >= size), (tile + size, tile + size < len(terrain))):
                if inside and labels[other] == -1 and terrain[other] not in blocked:
                    labels[other] = start
                    queue.append(other)
    return labels


def _water(header):
    """Lowest and highest share of water in percent, and whether all players start on one landmass."""
    map_data = header.get("map") or {}
    size, tiles = map_data.get("dimension"), map_data.get("tiles")
    if type(size) is not int or size <= 0 or not isinstance(tiles, (list, tuple)) or len(tiles) != size * size:
        return None, None, None
    terrain = [tile[0] & 255 for tile in tiles]
    water = sum(kind in _WATER for kind in terrain)
    unnamed = set(terrain) - _WATER - _LAND
    most = water + (sum(kind in unnamed for kind in terrain) if unnamed else 0)
    low, high = (round(100 * count / len(terrain), 2) for count in (water, most))

    starts = []
    for player in header.get("players", []):
        slot = player.get("number")
        if type(slot) is not int or not 1 <= slot <= 8:
            continue
        objects = player.get("objects")
        if not isinstance(objects, list):
            return low, high, None
        # Town Centers where there are any, otherwise the starting Villagers.
        found = [o for o in objects if o.get("object_id") == 109] or [
            o for o in objects if o.get("object_id") in (83, 293)]
        if not found:
            return low, high, None
        for o in found:
            x, y = ((o.get("position") or {}).get(axis) for axis in "xy")
            if not all(type(v) in (int, float) and 0 <= v < size for v in (x, y)):
                return low, high, None
            starts.append(int(y) * size + int(x))

    def shared(blocked):
        labels = _landmasses(terrain, size, blocked)
        masses = {labels[tile] for tile in starts}
        return None if not masses or -1 in masses else len(masses) == 1

    # An unnamed terrain matters only if calling it water instead of land would change the answer.
    one = shared(_WATER)
    return low, high, one if not unnamed or shared(_WATER | unnamed) == one else None


def _modded_map(de):
    """The decoder reports a subscribed map's mod ID, or None when the recording lists no such map."""
    if "rms_mod_id" not in de:
        return None
    value = de["rms_mod_id"]
    if value is None:
        return False
    return True if str(value).isdigit() and int(value) > 0 else None


def game_conditions(header):
    """Only typed, anonymous observations cross the header boundary."""
    de = header.get("de") or {}
    scenario = header.get("scenario") or {}
    filename = _decoded(scenario.get("scenario_filename"))
    text = _decoded(scenario.get("instructions"))

    def fact(value, source):
        return {"value": value, "source": source}

    def field(name, kind=int):
        value = de.get(name)
        valid = type(value) is kind and (kind is bool or value >= 0)
        return fact(value if valid else None, "de." + name)

    water, water_most, landmass = _water(header)
    mod = de.get("mod")
    speed = de.get("speed")
    players = []
    handicaps = {row["number"]: row["percent"] for row in header.get("aofHandicaps") or []}
    civs = {p.get("number"): p.get("civilization_id") for p in de.get("players", [])}
    for player in header.get("players", []):
        slot = player.get("number")
        if type(slot) is not int or not 1 <= slot <= 8:
            continue
        civ = civs.get(slot)
        usual = {16: 4, 6: 6}.get(civ, 3) if type(civ) is int and civ > 0 else None
        objects = player.get("objects")

        def count(ids):
            if isinstance(objects, list) and all(type(o.get("object_id")) is int for o in objects):
                return sum(o["object_id"] in ids for o in objects)

        town_centers = count({109})
        if town_centers == 0 and count(_TOWN_CENTER_TRACES):
            town_centers = None  # An incomplete header, not a start without a Town Center.

        players.append({"replaySlot": slot,
                        "handicapPercent": fact(handicaps.get(slot), "de.players.handicap"),
                        "townCenters": fact(town_centers, "players.objects"),
                        "militaryBuildings": fact(count(_MILITARY_BUILDINGS), "players.objects"),
                        "villagers": fact(count({83, 293}), "players.objects"),
                        "usualVillagers": fact(usual, "de.players.civilization_id")})
    return {
        "version": 1, "players": players,
        "mapId": field("rms_map_id"), "moddedMap": fact(_modded_map(de), "de.rms_mod_id"),
        "waterPercent": fact(water, "map.tiles"), "waterPercentMax": fact(water_most, "map.tiles"),
        "sharedLandmass": fact(landmass, "map.tiles+players.objects"),
        "startingAge": field("starting_age_id"), "endingAge": field("ending_age_id"),
        "resources": field("starting_resources_id"), "population": field("population_limit"),
        "speed": fact(round(speed, 2) if type(speed) in (int, float) and math.isfinite(speed) else None, "de.speed"),
        "visibility": fact(_visibility(text), "scenario.instructions.visibility"),
        "treaty": field("treaty_length"),
        "customScenario": fact(bool(filename) if filename is not None else None, "scenario.scenario_filename"),
        "dataMod": fact(bool(mod) if isinstance(mod, str) else None, "de.mod"),
        "cheats": field("cheats", bool), "turbo": field("turbo_enabled", bool),
        "allTechnologies": field("all_technologies", bool),
        "empireWars": fact(_mode(text, 0), "scenario.instructions.empireWars"),
        "suddenDeath": fact(_mode(text, 1), "scenario.instructions.suddenDeath"),
        "regicide": fact(_mode(text, 2), "scenario.instructions.regicide"),
    }
