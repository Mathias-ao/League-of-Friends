"""Cross-check two real worker trees. No fabricated revision IDs.

The published statistics read corrected input (replay-tools/statistics_input.py), which the base tree cannot. So the
same recording is projected once more with only that correction off, which must equal the base byte for byte, and the
published statistics may differ from it only where the corrected input reaches. Both are compared with the interaction
edges written out, which the base stores in full and this tree stores once in a table.

python replay-lab/compare_native.py BASE_CHECKOUT RECORDING
Each tree runs in a separate interpreter. All packages are local and ephemeral.
"""
from collections import Counter
import gzip
from hashlib import sha256
from itertools import zip_longest
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import uuid

ROOT = Path(__file__).resolve().parents[1]


# The most MiB the unpacked statistics of each recording may take, about a fifth above their size on 25 December 2026.
# The upload accepts 64. If a change needs more, raise the number here and say why in its PR.
SIZE_BUDGETS = {"697147d6": 6, "2d7a0dcb": 16, "085565a3": 24, "e7e05bb7": 1.25, "b84baae2": 1.1, "813c38ac": 3.8}


def check_size(source, manifest):
    budget = SIZE_BUDGETS.get(sha256(source.read_bytes()).hexdigest()[:8])
    size = manifest["statistics"]["uncompressedBytes"] / 2**20
    if budget is None or size > budget:
        raise ValueError(f"Statistics take {size:.2f} MiB, budget {budget} (SIZE_BUDGETS)")
    print(f"Statistics take {size:.2f} of {budget} MiB")


def check_188329(coverage, status, queue_scope):
    caps = coverage["capabilities"]
    for key in ("queueRequests", "researchRequests", "buildingPlacements"):
        scope = queue_scope if key == "queueRequests" else "decoded_commands_only"
        if caps[key] != {"status": status, "scope": scope, "completion": "not_observable"}:
            raise ValueError(f"Unexpected 188329 coverage for {key}")
    if caps["directedDiplomacyCommands"] != {
            "status": status, "scope": "encoded_actor_target_and_mode_only",
            "effectiveStance": "insufficient_evidence"}:
        raise ValueError("Unexpected 188329 diplomacy coverage")


# Fish Trap, Pasture, Settlement and Caravanserai and their catalogue cost. The old worker counted them as military spending.
ECONOMIC_BUILDINGS = {199: 100, 1889: 110, 2556: 125, 1754: 225}


def correct_economic_buildings(stats, proposed, analysis):
    """Recalculate the one deliberate change from the recorded BUILD commands. Everything else must stay equal."""
    whole, early, placed = Counter(), Counter(), Counter()
    for event in analysis["actionEvents"]:
        cost = ECONOMIC_BUILDINGS.get((event.get("payload") or {}).get("building_id"))
        if event.get("sourceActionName") == "BUILD" and cost:
            slot = event["actorPlayerId"]
            whole[slot] += cost
            early[slot] += cost * (event["timestampMs"] <= 20 * 60_000)
            placed[slot] += 1
    new = {row["replaySlot"]: row for row in proposed["participants"]}
    for row in stats["participants"]:
        slot = row["replaySlot"]
        if not placed[slot]:
            continue
        spend = row["military"]["militarySpend"]
        spend["buildingPlacementResources"] -= whole[slot]
        spend["resources"] -= whole[slot]
        ratio = row["economy"]["ecoMilitaryRatioAt20Minutes"]
        ratio["unclassifiedCommitment"] -= early[slot]
        ratio["economyCommitment"] += early[slot]
        economy, military = ratio["economyCommitment"], ratio["militaryCommitment"]
        ratio["economyToMilitaryRatio"] = round(economy / military, 3) if military else None
        ratio["economyShareOfClassifiedPercent"] = round(economy / (economy + military) * 100, 3) if economy + military else None
        # Which of these commands fell inside a fight is not recalculated here, only bounded.
        old, now = (r["execution"]["skirmishContext"] for r in (row, new[slot]))
        if not 0 <= now["ecoActions"] - old["ecoActions"] <= placed[slot]:
            raise ValueError("Economy actions changed by more than the corrected buildings")
        old["ecoActions"] = now["ecoActions"]
    for row in stats["livingHistoryEvidence"]["participants"]:
        if row["earlyCommitment"]:
            row["earlyCommitment"]["military"] -= early[row["replaySlot"]]


def check_elimination_evidence(evidence, analysis):
    """Recalculate the one added match fact from the resignations and commands."""
    active = {}
    for event in analysis["actionEvents"]:
        if event["objectInstanceIds"] and event["sourceActionName"] != "RESIGN" and event["decode"]["status"] != "failed":
            active[event["actorPlayerId"]] = event["eventId"]
    expected = [(row["replaySlot"], row["atMs"], row["sourceEventId"], row["disconnected"], active.get(row["replaySlot"]))
                for row in analysis["body"]["resignations"]]
    actual = [(row["replayPlayerId"], row["atMs"], row["sourceEventId"], row["disconnected"],
               (row["lastOwnCommand"] or {}).get("sourceEventId")) for row in evidence["departures"]]
    if (actual != expected or evidence["sourceHash"] != analysis["source"]["replaySha256"]
            or not set(evidence) <= {"adapterVersion", "source", "sourceHash", "limits", "diplomacyEnabled",
                                     "restoredGame", "departures", "withoutResignation", "unprovenPairs"}):
        raise ValueError("Unexpected elimination evidence")
    return evidence


def check_deed_evidence(evidence, analysis):
    """Check the added section against the commands it reads. Its own tests cover each fact."""
    given = [(row["sourceEventId"], row["replaySlot"], row["targetReplaySlot"], row["atMs"])
             for row in analysis["body"]["tributeEvents"] if any(row[name] for name in ("wood", "food", "gold", "stone"))]
    end, players = analysis["body"]["durationMs"], {row["playerId"] for row in analysis["manifest"]["participants"]}
    if (evidence["version"] != "AOF_DEED_EVIDENCE_V1"
            or [(row["sourceEventId"], row["fromPlayerId"], row["toPlayerId"], row["atMs"]) for row in evidence["tributes"]] != given
            or any(None in row["feeRates"].values() for row in evidence["tributes"])
            or not all(0 <= row["startedAtMs"] <= row["endedAtMs"] <= end and row["attackOrders"]
                       and {row["attackerPlayerId"], row["victimPlayerId"]} <= players for row in evidence["attacks"])):
        raise ValueError("Unexpected deed evidence")
    return evidence


def check_honour_evidence(evidence, analysis):
    """Check the added section against the commands it reads. Its own tests cover each fact."""
    for row in evidence["players"]:
        slot = row["playerId"]
        requests = [(e["unitId"], e["atMs"], e["signedAmount"]) for e in analysis["body"]["productionEvents"]
                    if e["replaySlot"] == slot and e["unitId"] != 83]
        techs = {e["technologyId"] for e in analysis["body"]["researchEvents"] if e["replaySlot"] == slot}
        if ([(e["unitId"], e["atMs"], e["amount"]) for e in row["unitRequests"]] != requests
                or {e.get("technologyId") for e in [*row["research"], *row["cancellations"]]} - {None, 101, 102, 103}
                != techs - {101, 102, 103}):
            raise ValueError("Unexpected honour evidence")
        if any(age["arrivalAtMs"] and age["firstUseAtMs"] and age["firstUseAtMs"] < age["arrivalAtMs"] for age in row["ages"]):
            raise ValueError("An age was used before its projected arrival")
    if evidence["version"] != "AOF_HONOUR_EVIDENCE_V1" or len(evidence["wonders"]) > sum(
            e["buildingId"] == 276 for e in analysis["body"]["buildEvents"]):
        raise ValueError("Unexpected honour evidence")
    return evidence


def check_opening_evidence(evidence, analysis):
    """Check the added section against the commands it reads. Its own tests cover each fact."""
    body = analysis["body"]
    for row in evidence["players"]:
        slot = row["playerId"]
        asked, made = {}, {}
        for event in body["productionEvents"]:
            if event["replaySlot"] == slot:
                asked[event["unitId"]] = asked.get(event["unitId"], 0) + event["signedAmount"]
        for run in (run for item in row["production"] for run in item["runs"] if "unitId" in run):
            made[run["unitId"]] = made.get(run["unitId"], 0) + run["count"]
        if any(count > asked.get(unit, 0) for unit, count in made.items()):
            raise ValueError("Projected units exceed the units ordered")
        placed = {(event["buildingId"], event["atMs"]) for event in body["buildEvents"] if event["replaySlot"] == slot}
        if any((site["buildingId"], at) not in placed and (621, at) not in placed for site in row["sites"] for at in site["placedAtMs"]):
            raise ValueError("Site times differ from the recorded placements")
    return evidence


def check_warfare_evidence(evidence, analysis):
    """Check the added section against the commands it reads. Its own tests cover each fact."""
    placed = {event["sourceEventId"]: (event["replaySlot"], event["buildingId"]) for event in analysis["body"]["buildEvents"]}
    if evidence["version"] != "AOF_WARFARE_EVIDENCE_V1" or any(
            placed.get(row["sourceEventId"]) != (row["playerId"], row["buildingId"]) or row["basePlayerId"] == row["playerId"]
            for row in evidence["forwardBuildings"]):
        raise ValueError("Unexpected warfare evidence")
    # In every recording so far a unit that fetched a relic was sent to its own player's Monastery.
    if any(step["monasteryPlayerId"] not in (None, step["playerId"]) for relic in evidence["relics"] for step in relic["steps"]):
        raise ValueError("A relic was ordered to another player's Monastery")
    return evidence


def add_graph_lists(stats, proposed, analysis):
    """Add the two lists behind the graphs, after counting them again from the recorded commands."""
    body, dimensions = analysis["body"], analysis["manifest"]["initialState"]["map"]
    new = {row["playerId"]: row for row in proposed["participants"]}
    for row in stats["participants"]:
        player, economy = row["playerId"], row["economy"]
        villagers, orders = new[player]["economy"]["villagersByMinute"], new[player]["mapPresence"]["mapOrders"]
        queued = [(event["atMs"], event["signedAmount"]) for event in body["productionEvents"]
                  if event["replaySlot"] == player and event["unitId"] == 83]
        start = economy["villagersBy20Minutes"]["startingVillagers"]
        if villagers["counts"] != [start + sum(amount for at, amount in queued if at <= minute * 60_000)
                                   for minute in range(body["durationMs"] // 60_000 + 1)]:
            raise ValueError("Villagers by minute differ from the recorded queue commands")
        inside = sum(any(0 <= point["x"] < dimensions["width"] and 0 <= point["y"] < dimensions["height"]
                         for point in (event.get("position"), event.get("endPosition")) if point and point.get("x") is not None)
                     for event in analysis["actionEvents"]
                     if event["actorPlayerId"] == player and event["sourceActionName"] != "FLARE")
        measured = row["mapPresence"]["enemySideCommandPresence"]["status"] == "ok"
        zones = [orders[name] for name in ("home", "neutral", "enemy")]
        if (orders["status"] == "ok") != measured or measured and not (
                sum(zones) == sum(cell[2] for cell in orders["cells"]) == inside):
            raise ValueError("Orders on the map differ from the recorded commands")
        economy["villagersByMinute"], row["mapPresence"]["mapOrders"] = villagers, orders


# Where unit lists, cancelled orders and age times can reach. Buildings, walls, market, tribute and APM cannot change.
CORRECTED = re.compile(r"""(?x)
    \.scope\.inputVersion | \.warnings | \.(pairSocialEvidence|sharedEpisodeDelivery|livingHistoryEvidence\.participants
        |sharedEconomicEvidence\.participants|deedEvidence\.alliances)\b.*
    | \.participants\[\d+\]\.(
        opening\.(ageUp|firstMilitaryUnitQueued|loom\w+|villagersBeforeFeudalAge|wallTilesBeforeFeudal|wallStyle|housesBeforeFeudal)
        | buildOrder
        | economy\.(ecoMilitaryRatioAt20Minutes|ecoUpgradesByCastle|economicTechsResearched|farmsBefore\w+|horseCollar|longestTcIdleGap
            |resourceCommitment|tcIdle\w+|tradeUnitsTrained|villagers\w+)
        | military\.(armyCommitmentCheckpoints|blacksmithUpgrades|composition|engagements|first(MilitaryProduction|Siege|Warship)
            |military(Spend|Techs|UnitCommitment|UnitsTrained|Buildings\.atCastleClick)|productionBuildingsUsed|trash\w+|universityTechs)
        | execution\.(attackGroundPerQueuedSiege|queuedSiegeCountBasis|garrisonsDuringRaids|raidResponse|raidsSuffered|skirmishContext
            |longestActionGapDarkAge)
        | mapPresence\.scoutCoverageAt5Minutes)\b.*""")


def differences(old, new, path=""):
    if isinstance(old, dict) and isinstance(new, dict):
        for key in sorted({*old, *new}):
            yield from differences(old.get(key), new.get(key), f"{path}.{key}")
    elif isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        for index, pair in enumerate(zip(old, new)):
            yield from differences(*pair, f"{path}[{index}]")
    elif old != new or type(old) is not type(new):
        yield path


def check_corrected_input(uncorrected, published):
    outside = [path for path in differences(uncorrected, published) if not CORRECTED.fullmatch(path)]
    if outside or uncorrected["scope"].get("inputVersion") or not published["scope"].get("inputVersion"):
        raise ValueError(f"The corrected input changed something else: {outside[:5]}")


def project_uncorrected(native, events, target):
    """The published projection of these events with only the input correction off."""
    import statistics_projector
    from statistics_direct_shared import edges_in_full

    def off(*_):
        raise ValueError("Input correction is off")
    statistics_projector.corrected_input = off
    metadata = json.loads((target / "manifest.json").read_bytes())["recordedEvents"]
    stats = native.project_statistics_from_analysis(
        events.load_analysis(target / "events.jsonl.gz", metadata, include_terrain_grid=True),
        direct_shared=True, fast_action_windows=True)
    stats = edges_in_full(stats)
    native.write_statistics(target / "uncorrected.json", stats)
    native._gzip_json(target / "uncorrected.json", target / "uncorrected.json.gz")
    with gzip.open(target / "statistics.direct.json.gz") as stream:
        check_corrected_input(json.loads((target / "uncorrected.json").read_bytes()), edges_in_full(json.load(stream)))


def without_added_fields(line):
    """A stored event as it was before the reader kept the tribute fee and the dropped half of a unit ID."""
    row = json.loads(line)
    if row[0] == "event":
        for key in ("tributeFeeRatesRaw", "lastSelectedIdHighRaw"):
            row[2][-1].pop(key, None)
    return row


def produce(tree, source, target, reference):
    sys.path.insert(0, str(tree / "replay-tools"))
    import native_ingestion as native
    import recorded_events_stream as events
    from canonical_run import code_digest, version_bundle
    from native_worker_transport import native_processor_revision

    timings = {}
    native.prepare_native_upload(source, target, fast_action_windows=True,
                                            stage_timings=timings)
    path = target / "events.jsonl.gz"
    with gzip.open(path) as stream:
        raw = stream.readline()
    header = json.loads(raw)[1]
    inputs = ("recorded_events_stream.py", "recorded_events.py", "parse_replay.py",
              "canonical_stream.py", "header_compat.py", "match_facts.py", "canonical_io.py",
              "canonical_run.py", "compatibility.json", "schemas/recorded-events-stream-v1.schema.json")
    digest = code_digest([(name, tree / "replay-tools" / name) for name in inputs])
    identity = ":".join((events.VERSION, events.RETENTION, sha256(source.read_bytes()).hexdigest(),
                         digest, version_bundle()["decoderCodeSha256"]))
    extraction = header["extraction"]
    if (digest != extraction["extractorCodeSha256"]
            or str(uuid.uuid5(uuid.NAMESPACE_URL, identity)) != extraction["revision"]
            or events.json_bytes(["header", header]) != raw):
        raise ValueError("Noncanonical header or invalid extractor identity")
    expected = 188329
    if header["context"]["source"]["gameBuild"] != expected:
        raise ValueError("Unexpected recording build")
    print(target.name, native_processor_revision(), json.dumps(timings), flush=True)

    if not reference:
        check_size(source, json.loads((target / "manifest.json").read_bytes()))
        from header_compat import parse
        from match_facts import game_conditions
        with source.open("rb") as stream:
            expected_conditions = game_conditions(parse(stream))
        if header["recordingHeader"]["gameConditions"] != expected_conditions:
            raise ValueError("Header conditions differ from recording")
        with gzip.open(target / "statistics.direct.json.gz") as stream:
            if json.load(stream)["gameConditions"] != expected_conditions:
                raise ValueError("Published game conditions differ from recording")
        project_uncorrected(native, events, target)

    if reference:
        # Project the *actual* proposed events with the old model. Even social
        # deed IDs depend on the gzip digest, so comparing unrelated runs fails.
        current = json.loads((reference / "manifest.json").read_bytes())
        analysis = events.load_analysis(reference / "events.jsonl.gz", current["recordedEvents"])
        # Keep the new record out of the legacy generic header-candidate loop.
        conditions = analysis["recordingHeader"].pop("gameConditions")
        stats = native.project_statistics_from_analysis(
            analysis, direct_shared=True, fast_action_windows=True)
        if expected == 188329:
            with gzip.open(target / "statistics.direct.json.gz") as stream:
                baseline = json.load(stream)["coverage"]
            with gzip.open(reference / "uncorrected.json.gz") as stream:
                proposed = json.load(stream)["coverage"]
            check_188329(baseline, "unsupported_version", "decoded_commands_only")
            check_188329(proposed, "available", "de_queue_only")
            for key in ("queueRequests", "researchRequests", "buildingPlacements", "directedDiplomacyCommands"):
                baseline["capabilities"][key]["status"] = "available"
            baseline["capabilities"]["queueRequests"]["scope"] = "de_queue_only"
            if baseline != proposed:
                raise ValueError("Unexpected 188329 coverage delta")
            # The old projector already sees the proposed header qualification.
            check_188329(stats["coverage"], "available", "decoded_commands_only")
            stats["coverage"]["capabilities"]["queueRequests"]["scope"] = "de_queue_only"
        # Compute the expected wire order from the old projector's complete
        # records. No IDs, rows or values from proposed statistics are copied.
        # Keep comparing the entire gzip byte-for-byte, including array order.
        pair = stats["pairSocialEvidence"]
        by_id = {i["incidentId"]: i for i in pair["incidents"]}

        def chronological_key(deed):
            members = []
            for ref in deed["incidentIds"]:
                incident = by_id[ref]
                facts = {k: incident[k] for k in ("family", "pairPlayerIds", "sourceModelVersion",
                                                   "sourceEventIds", "facets", "context")}
                members.append(json.dumps(facts, sort_keys=True, separators=(",", ":"), allow_nan=False))
            start = deed["startedAt"]
            ordinal = start["operationOrdinal"]
            return (start["atMs"], -1 if ordinal is None else ordinal,
                    deed["pairPlayerIds"], deed["sourceEventIds"],
                    json.dumps(deed["facets"], sort_keys=True, separators=(",", ":"), allow_nan=False),
                    sorted(members))

        stats["pairSocialEvidence"]["deeds"].sort(key=chronological_key)
        # The independently checked additions are the only new statistics keys.
        stats["gameConditions"] = conditions
        with gzip.open(reference / "uncorrected.json.gz") as stream:
            proposed = json.load(stream)
        correct_economic_buildings(stats, proposed, analysis)
        add_graph_lists(stats, proposed, analysis)
        stats["matchFacts"]["result"]["eliminationOutcomeEvidence"] = check_elimination_evidence(
            proposed["matchFacts"]["result"]["eliminationOutcomeEvidence"], analysis)
        stats["honourEvidence"] = check_honour_evidence(proposed["honourEvidence"], analysis)
        stats["warfareEvidence"] = check_warfare_evidence(proposed["warfareEvidence"], analysis)
        stats["openingEvidence"] = check_opening_evidence(proposed["openingEvidence"], analysis)
        stats["deedEvidence"] = check_deed_evidence(proposed["deedEvidence"], analysis)
        native.write_statistics(target / "reference.json", stats)
        native._gzip_json(target / "reference.json", target / "reference.gz")
        if (target / "reference.gz").read_bytes() != (reference / "uncorrected.json.gz").read_bytes():
            raise ValueError("Statistics bytes differ on identical verified input")


def compare(base, source):
    with tempfile.TemporaryDirectory() as temp:
        before, after = Path(temp) / "before", Path(temp) / "after"
        for tree, target, extra in [(ROOT, after, []), (base, before, [after])]:
            subprocess.run([sys.executable, "-B", __file__, "--produce", tree, source, target, *extra],
                           check=True)
        with gzip.open(before / "events.jsonl.gz") as old, gzip.open(after / "events.jsonl.gz") as new:
            headers = []
            for stream in (old, new):
                row = json.loads(stream.readline())
                for key in ("extractorCodeSha256", "revision"):
                    del row[1]["extraction"][key]
                if stream is new:
                    del row[1]["recordingHeader"]["gameConditions"]
                if stream is old and row[1]["context"]["source"]["gameBuild"] == 188329:
                    from verify_188329 import PINS
                    qualification = row[1]["qualification"]["compatibility"]
                    if qualification["status"] != "unverified_tuple" or qualification["fixtureIds"] != []:
                        raise ValueError("Unexpected 188329 baseline qualification")
                    qualification.update(status="fixture_regression_only", fixtureIds=list(PINS))
                headers.append(json.dumps(row, ensure_ascii=False, sort_keys=True, allow_nan=False))
            if headers[0] != headers[1]:
                raise ValueError("Recorded Events header changed outside verified provenance")
            for before_line, after_line in zip_longest(old, new):
                if before_line != after_line and (None in (before_line, after_line)
                                                  or json.loads(before_line) != without_added_fields(after_line)):
                    raise ValueError("Recorded Events changed after header")
        print("PASS: verified provenance, identical event content and matching statistics gzip after checked coverage and chronological order deltas on common input")


if __name__ == "__main__":
    if sys.argv[1] == "--produce":
        produce(*map(Path, sys.argv[2:5]), Path(sys.argv[5]) if len(sys.argv) > 5 else None)
    else:
        compare(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
