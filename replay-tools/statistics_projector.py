"""Replay-free statistics evidence projected from a verified canonical bundle."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
import time
from pathlib import Path
from statistics import median
from typing import Any

from jsonschema import Draft202012Validator, FormatChecker

from analysis_dataset import build_analysis_dataset, validate_analysis_dataset
from build_order_classifier import classify_build_orders
from economy_statistics_v5 import project_economy_statistics
from shared_economic_evidence import project_shared_economic_evidence
from honour_evidence import age_used_later, project_honour_evidence
from opening_evidence import project_opening_evidence
from warfare_evidence import project_warfare_evidence
from living_history_statistics import project_living_history_statistics
from cost_attestation import catalogue_selection
from deed_evidence import Reading, project_deed_evidence
from elimination_evidence import project_elimination_evidence
from engagement_statistics import project_engagement_statistics
from execution_statistics_v2 import project_execution_statistics
from skirmish_detector import detect_skirmishes
from canonical_io import ROOT, json_bytes, read_json, sha256
from forward_eco import project_forward_eco
from map_presence_v8 import project_map_presence
from pair_social_evidence import project_pair_social_evidence
from pair_episode_context import project_pair_episode_context
from military_statistics_v5 import project_military_statistics
from opening_statistics import project_opening_statistics
from raid_detector import detect_raids
from resource_commitment import project_resource_commitment
from statistics_input import VERSION as STATISTICS_INPUT_VERSION, corrected_input
from statistics_registry import build_registry
from match_facts import project_match_facts
from lobby_team_context import statistics_team_context, TEAM_CONTEXT_VERSION

PROJECTION_VERSION = "AOF_CANONICAL_STATISTICS_V1"
FORMULA_VERSION = "AOF_OBSERVED_COMMAND_FORMULAS_V1"
STATISTICS_SCHEMA_VERSION = "1.1.0"
STATISTICS_SCHEMA = ROOT / "schemas" / "canonical-statistics-v1.schema.json"
ENTITY_CATALOG = ROOT / "entity-catalog" / "aoe2techtree-b9d494df6921.json"
ENTITY_CATALOG_185872 = ROOT / "entity-catalog" / "aoe2de-185872-v2.json"
ENTITY_CATALOG_188329 = ROOT / "entity-catalog" / "aoe2de-188329-v2.json"
# Build-exact references only; each snapshot's primary source declares that DE update.
BUILD_ENTITY_CATALOGS = {185872: ENTITY_CATALOG_185872, 188329: ENTITY_CATALOG_188329}


def select_entity_catalog(manifest: dict) -> Path:
    """Use an updated reference only for its declared build, never extrapolate."""
    return BUILD_ENTITY_CATALOGS.get((manifest.get("source") or {}).get("gameBuild"), ENTITY_CATALOG)


def _entity(catalog: dict, kind: str, raw_id: Any) -> dict:
    if isinstance(raw_id, str) and raw_id.lstrip("-").isdigit():
        raw_id = int(raw_id)
    result = {"rawId": raw_id, "kind": kind, "catalogVersion": catalog["schemaVersion"],
              "catalogSourceVersion": catalog["sourceVersion"]}
    item = catalog[{"unit": "units", "building": "buildings", "technology": "technologies"}[kind]].get(str(raw_id))
    if item is None:
        return {**result, "resolutionStatus": "unresolved", "name": None, "roleKeys": []}
    return {**result, "resolutionStatus": "reference_catalog_unqualified_for_replay_patch",
            "name": item["name"], "roleKeys": item.get("roleKeys", [])}


def _inventory(counts: dict[str, Counter], catalog: dict, kind: str) -> dict[str, list[dict]]:
    return {player: [{"entity": _entity(catalog, kind, raw_id), "commandCount": count}
                     for raw_id, count in sorted(values.items(), key=lambda item: int(item[0]))]
            for player, values in sorted(counts.items(), key=lambda item: int(item[0]))}


EVIDENCE_SECTIONS = ("deedEvidence", "honourEvidence", "openingEvidence", "warfareEvidence")


def _read_recording(analysis, manifest, catalog):
    """(units, orders and relations of the recording, or why they could not be read)."""
    try:
        return Reading(analysis, manifest=manifest, catalog=catalog), None
    except MemoryError:
        raise
    except Exception as error:
        return None, type(error).__name__


def _recording_evidence(analysis, reading, failure, manifest, catalog, raid_statistics):
    """The evidence later features read. A section that fails is left out and reads as Pending; the recording is kept."""
    result = {}
    for section, project in zip(EVIDENCE_SECTIONS, (
            lambda: project_deed_evidence(analysis, reading, raid_statistics=raid_statistics),
            lambda: project_honour_evidence(analysis, reading, manifest=manifest, catalog=catalog),
            lambda: project_opening_evidence(analysis, reading, manifest=manifest, catalog=catalog),
            lambda: project_warfare_evidence(analysis, reading))):
        try:
            result[section] = {"version": None, "failure": failure} if failure else project()
            json_bytes(result[section])  # What cannot be written later fails here, on its own.
        except MemoryError:
            raise
        except Exception as error:
            result[section] = {"version": None, "failure": type(error).__name__}
    return result


def project_statistics_from_analysis(
    analysis: dict[str, Any], *, catalog_path: Path | None = None,
    direct_shared: bool = False,
    stage_timings: dict[str, float] | None = None,
    fast_action_windows: bool = False,
) -> dict:
    """Project statistics from compact analysis data without reopening CanonicalReplay."""
    checkpoint = time.perf_counter()

    def mark_stage(label: str) -> None:
        nonlocal checkpoint
        now = time.perf_counter()
        if stage_timings is not None:
            stage_timings[label] = round((now - checkpoint) * 1000, 3)
        checkpoint = now

    validate_analysis_dataset(analysis)
    # Detectors consume interpreted lobby groups. MatchFacts still consumes the
    # untouched analysis manifest, retaining the exact raw DE values.
    manifest = statistics_team_context(analysis["manifest"])
    starts = analysis.get("startPositions") or {}
    if starts:
        manifest = {**manifest, "participants": [
            {**row, "startPosition": starts.get(row["playerId"])} for row in manifest["participants"]]}
    registry = build_registry()
    selected_catalog = catalog_path or select_entity_catalog(manifest)
    catalog = read_json(selected_catalog)
    slots = {p["playerId"] for p in manifest["participants"]}
    mark_stage("analysisValidationAndCatalogMs")

    action_counts: dict[str, Counter] = defaultdict(Counter)
    action_times: dict[str, list[int]] = defaultdict(list)
    selection_sizes: dict[str, list[int]] = defaultdict(list)
    formation_modes: dict[str, set[str]] = defaultdict(set)
    spatial_action_events: list[dict[str, Any]] = []
    event_native = "recordedEventsVersion" in analysis["source"]
    reading, reading_failure = _read_recording(analysis, manifest, catalog) if event_native else (None, None)
    raw_manifest, body, action_events, input_version = manifest, analysis["body"], analysis["actionEvents"], None
    if reading is not None:
        try:
            action_events, body, manifest = corrected_input(analysis, reading, manifest, age_used_later(reading))
            input_version = STATISTICS_INPUT_VERSION
        except MemoryError:
            raise
        except Exception:
            # The recording is kept with uncorrected numbers, which carry no input version and so
            # are never compared with corrected ones.
            pass
    mark_stage("recordingReadingMs")
    spatial_action_events.extend(event for event in action_events if event.get("actorPlayerId") in slots)
    for event in analysis["actionEvents"]:
        if event.get("actorPlayerId") not in slots:
            continue
        player = str(event["actorPlayerId"])
        name = event.get("sourceActionName") or "ERROR"
        action_counts[player][name] += 1
        action_times[player].append(event["timestampMs"])
        selection_sizes[player].append(len(event.get("objectInstanceIds", [])))
        if name == "FORMATION":
            payload = event.get("payload", {})
            for key in ("formation_id", "formation", "mode"):
                if payload.get(key) is not None:
                    formation_modes[player].add(str(payload[key]))
                    break

    mark_stage("actionIndexMs")
    fundamentals = analysis["fundamentals"]
    initial_objects = analysis["initialObjects"]
    build_orders = classify_build_orders(
        manifest=manifest, body=body, catalog=catalog, initial_objects=initial_objects,
    )
    mark_stage("buildOrderMs")
    raid_statistics = detect_raids(
        manifest=manifest,
        catalog=catalog,
        initial_objects=initial_objects,
        build_events=body["buildEvents"],
        action_events=spatial_action_events,
    )
    mark_stage("raidDetectionMs")
    opening_statistics = project_opening_statistics(
        manifest=manifest,
        body=body,
        catalog=catalog,
        observed_until_ms=body["durationMs"],
        initial_objects=initial_objects,
    )
    mark_stage("openingMs")
    resource_commitment_statistics = project_resource_commitment(
        manifest=manifest,
        body=body,
        catalog=catalog,
    )
    mark_stage("resourceCommitmentMs")
    economy_statistics = project_economy_statistics(
        manifest=manifest,
        body=body,
        catalog=catalog,
        initial_objects=initial_objects,
        action_events=action_events,
    )
    mark_stage("economyMs")
    military_statistics = project_military_statistics(
        manifest=manifest,
        body=body,
        catalog=catalog,
    )
    mark_stage("militaryMs")
    skirmish_statistics = detect_skirmishes(
        manifest=manifest,
        initial_objects=initial_objects,
        action_events=spatial_action_events,
        controller_seeds=True,
        use_time_index=fast_action_windows,
    )
    mark_stage("skirmishDetectionMs")
    producer_episodes = {} if direct_shared else None
    engagement_statistics = project_engagement_statistics(
        manifest=manifest,
        catalog=catalog,
        initial_objects=initial_objects,
        build_events=body["buildEvents"],
        action_events=spatial_action_events,
        skirmish_statistics=skirmish_statistics,
        raid_statistics=raid_statistics,
        episode_sink=producer_episodes,
        use_time_index=fast_action_windows,
    )
    mark_stage("engagementInferenceMs")
    execution_statistics = project_execution_statistics(
        manifest=manifest,
        catalog=catalog,
        initial_objects=initial_objects,
        action_events=action_events,
        duration_ms=body["durationMs"],
        raid_statistics=raid_statistics,
        skirmish_statistics=skirmish_statistics,
        military_statistics=military_statistics,
        terrain_elevation=analysis.get("terrainElevation") or {},
        build_events=body["buildEvents"],
        body=body,
    )
    mark_stage("executionMs")
    map_presence_statistics = project_map_presence(
        manifest=manifest,
        catalog=catalog,
        initial_objects=initial_objects,
        build_events=body["buildEvents"],
        wall_events=body.get("wallEvents", []),
        action_events=spatial_action_events,
    )
    mark_stage("mapPresenceMs")
    forward_eco_statistics = project_forward_eco(
        manifest=manifest,
        catalog=catalog,
        initial_objects=initial_objects,
        build_events=body["buildEvents"],
    )
    for player, forward_eco in forward_eco_statistics.items():
        map_presence_statistics[player]["forwardEco"] = forward_eco

    mark_stage("forwardEconomyMs")
    participants = []
    for participant in manifest["participants"]:
        player = str(participant["playerId"])
        times = action_times[player]
        counts = action_counts[player]
        sizes = selection_sizes[player]
        observed_minutes = body["durationMs"] / 60000 if body["durationMs"] else None
        participants.append({
            "playerId": participant["playerId"],
            "replaySlot": participant["number"],
            "isRecorder": participant["isRecorder"],
            "displayName": participant["name"],
            "buildOrder": build_orders[player],
            "opening": opening_statistics[player],
            "economy": {
                **economy_statistics[player],
                "resourceCommitment": resource_commitment_statistics[player],
            },
            "military": {
                **military_statistics[player],
                "engagements": {
                    **raid_statistics[player],
                    **engagement_statistics[player],
                },
            },
            "mapPresence": map_presence_statistics[player],
            "execution": execution_statistics[player],
            "observedCommands": {
                "count": sum(counts.values()), "byRawActionName": dict(sorted(counts.items())),
                "firstAtMs": min(times) if times else None, "lastAtMs": max(times) if times else None,
                "firstFiveObservedMinutesCount": sum(t < 300000 for t in times),
                "activeSecondCount": len({t // 1000 for t in times}),
                "ratePerObservedMinute": round(sum(counts.values()) / observed_minutes, 6) if observed_minutes else None,
                "formulaVersion": FORMULA_VERSION,
                "scope": "decoded player ACTION operations over observed sync-clock interval",
            },
            "selectionEvidence": {
                "sampleCount": len(sizes), "averageSelectedObjectCount": round(sum(sizes) / len(sizes), 6) if sizes else None,
                "medianSelectedObjectCount": median(sizes) if sizes else None,
                "maximumSelectedObjectCount": max(sizes) if sizes else None,
                "rawFormationModes": sorted(formation_modes[player]),
            },
        })

    mark_stage("participantAssemblyMs")
    queue_counts = {p: Counter(v) for p, v in fundamentals["queueCommandCountsByPlayerAndRawUnit"].items()}
    research_counts = {p: Counter(v) for p, v in fundamentals["researchCommandCountsByPlayerAndRawTechnology"].items()}
    building_counts = {p: Counter(v) for p, v in fundamentals["buildingPlacementCountsByPlayerAndRawBuilding"].items()}
    available = [m["metricId"] for m in registry["metrics"] if m["eligibility"] == "available_canonical"]
    warnings = list(analysis["coverage"].get("warnings", [])) + [
        {"code": "OBSERVED_INTERVAL_ONLY", "message": "Totals cover the decoded recorded interval; full-game origin/completeness is not asserted."},
        {"code": "REQUESTS_NOT_OUTCOMES", "message": "Queue, research and building values are requests or placement commands, not trained units, accepted research, or completed buildings."},
        {"code": "ENTITY_LABELS_UNQUALIFIED", "message": "Raw IDs are authoritative. Catalog names and role keys are reference labels not qualified against this replay patch or data mods."},
        {"code": "RECORDER_CAMERA_ONLY", "message": "Camera points represent the recording perspective and are not a comparable all-player statistic."},
        {"code": "RAIDS_ARE_INFERRED", "message": "Raid counts are inferred hostile-command episodes around local TC/Mill/Lumber/Mining economic zones or direct known economic-unit targets; they do not imply damage or kills."},
        {"code": "ENGAGEMENTS_ARE_INFERRED", "message": "Skirmish, Battle, Great Battle, reinforcement, defensive-assistance and cooperative-attack outputs are command-derived interaction inferences. Pairwise opponent edges are relationship evidence, not proof of damage, kills, exact army size, continuous positions or coordination intent."},
        {"code": "MAP_PRESENCE_IS_INFERRED", "message": "Map Presence values are spatial proxies over commands, initial objects and placement geometry; command/scout coverage is not fog-of-war exploration, relic commands do not prove holding or theft, and gold control is not resource gathering or remaining-gold state."},
        {"code": "RESOURCE_COMMITMENT_IS_ESTIMATED", "message": "Resource commitment uses pinned base catalog costs for decoded requests/placements; it does not simulate civilization discounts, cancellations/refunds, resource availability, market exchange or tribute."},
        {"code": "ECONOMY_OUTCOMES_ARE_RECONSTRUCTED", "message": "Economy separates command observations from reconstructions. Villagers/trade units trained are queue-derived proxies; TC idle/gap metrics infer workload from decoded producer streams; animal counts are targeted-interaction proxies, not kill/gather outcomes."},
        {"code": "MILITARY_PRODUCTION_IS_QUEUE_DERIVED", "message": "Military V5 counts positive decoded military queue amounts and placement/research commands, using promoted DE producer-building type where needed. It does not assert completed units/buildings, surviving army, kills, deaths or damage."},
    ]
    if input_version:
        commitment = next(row for row in warnings if row["code"] == "RESOURCE_COMMITMENT_IS_ESTIMATED")
        commitment["message"] = commitment["message"].replace("cancellations/refunds, ", "")
        warnings.append({"code": "CANCELLED_REQUESTS_LEFT_OUT", "message": "Units, technologies and age-ups cancelled in the queue are not counted. Requests the game may have refused still are. Age times follow the civilization, and an unknown one stays open."})
    # Kept out of match_facts.py: that file identifies the stored events, which do not change.
    match_facts = project_match_facts(analysis)
    match_facts["result"]["eliminationOutcomeEvidence"] = project_elimination_evidence(analysis, match_facts)
    source = analysis["source"]
    projection_schema = STATISTICS_SCHEMA
    if event_native:
        projection_schema = STATISTICS_SCHEMA.with_name("recorded-events-statistics-v1.schema.json")
    result = {
        "statisticsSchemaVersion": "1.2.0" if event_native else STATISTICS_SCHEMA_VERSION,
        "statisticsSchemaSha256": sha256(projection_schema),
        "statisticsProjectionVersion": "AOF_RECORDED_EVENTS_STATISTICS_V1" if event_native else PROJECTION_VERSION,
        "formulaVersion": FORMULA_VERSION,
        "eligibilityRegistryVersion": registry["registryVersion"],
        "entityCatalogVersion": catalog["schemaVersion"],
        "source": dict(source) if event_native else {
            "replaySha256": source["replaySha256"],
            "canonicalManifestSha256": source["canonicalManifestSha256"],
            "extractionRunId": source["extractionRunId"],
            "canonicalSchemaVersion": source["canonicalSchemaVersion"],
            "parserVersion": source["parserVersion"],
        },
        "scope": {"clock": body["durationBasis"], "observedUntilMs": body["durationMs"],
                  "decodeCoveragePercent": body["decodeCoveragePercent"],
                  "decodeCoverageMeaning": body["decodeCoverageMeaning"],
                  "teamContextVersion": TEAM_CONTEXT_VERSION,
                  **({"inputVersion": input_version} if input_version else {}),
                  "engagementRelationBasis": "lobby_groups_only_not_effective_diplomacy"},
        "participants": participants,
        "pairSocialEvidence": project_pair_social_evidence(
            manifest=manifest, source=source, raid_statistics=raid_statistics,
            engagement_statistics=engagement_statistics,
            map_presence_statistics=map_presence_statistics,
            action_events=spatial_action_events,
        ),
        "gameConditions": (analysis.get("recordingHeader") or {}).get("gameConditions", {}),
        "matchFacts": match_facts,
        "commandEvidence": {
            "queueRequestsByPlayerAndUnit": _inventory(queue_counts, catalog, "unit"),
            "positiveEncodedQueueAmountsByPlayerAndRawUnit": fundamentals["positiveQueueAmountsByPlayerAndRawUnit"],
            "researchRequestsByPlayerAndTechnology": _inventory(research_counts, catalog, "technology"),
            "buildingPlacementsByPlayerAndBuilding": _inventory(building_counts, catalog, "building"),
            "marketCommands": body["marketEvents"], "tributeCommands": body["tributeEvents"],
            "resignCommands": body["resignations"], "flareCommands": body["flareEvents"],
            "directedDiplomacyCommands": fundamentals["directedDiplomacyCommandTimelines"],
            "ageAdvanceRequestCandidates": fundamentals["ageAdvanceRequestCandidates"],
            "ageAdvanceStarted": fundamentals["ageAdvanceStarted"],
            "observedAgeReached": fundamentals["observedAgeReached"],
            "projectedAgeCompletion": fundamentals["projectedAgeCompletion"],
        },
        "recorderCamera": {"pointCount": body["cameraPointsTotal"], "scope": "recording_perspective_only",
                           "recorderPlayerIds": [p["playerId"] for p in manifest["participants"] if p["isRecorder"]]},
        "townBellEligibility": {"metricCount": registry["metricCount"],
                                "counts": registry["eligibilityCounts"],
                                "availableMetricIds": available},
        "coverage": analysis["coverage"],
        "warnings": warnings,
    }
    # Context is an additive, independently versioned view. Existing statistics,
    # the schema digest and neutral deed identities remain unchanged.
    mark_stage("resultAndPairSocialMs")
    result["pairSocialEvidence"]["episodeContext"] = project_pair_episode_context(
        pair_evidence=result["pairSocialEvidence"], raid_statistics=raid_statistics,
        engagement_statistics=engagement_statistics,
        execution_statistics=execution_statistics, action_events=spatial_action_events,
    )
    mark_stage("pairEpisodeContextMs")
    if event_native:
        # Internal optional layer. Existing Statistics definitions and legacy
        # artifact shape remain unchanged.
        result["sharedEconomicEvidence"] = project_shared_economic_evidence(
            manifest, body, catalog, initial_objects, map_presence_statistics, analysis.get("economicCommandGaps"),
        )
        result["livingHistoryEvidence"] = project_living_history_statistics(
            manifest, body, catalog, map_presence_statistics, analysis.get("economicCommandGaps"),
            observed=analysis["body"],
        )
        result.update(_recording_evidence(analysis, reading, reading_failure, raw_manifest, catalog, raid_statistics))
        result["livingHistoryEvidence"]["catalogSha256"] = sha256(selected_catalog)
        result["livingHistoryEvidence"]["catalogSelection"] = catalogue_selection(
            selected_catalog, catalog_path is not None, BUILD_ENTITY_CATALOGS,
            (manifest.get("source") or {}).get("gameBuild"),
        )
    schema = read_json(STATISTICS_SCHEMA)
    if event_native:
        # The small overlay retains every existing statistics section/constraint.
        schema["properties"].update(read_json(projection_schema)["properties"])
    schema["properties"]["gameConditions"] = {"type": "object"}
    if event_native:
        for section in EVIDENCE_SECTIONS:
            schema["properties"][section] = {"type": "object"}
    errors = sorted(Draft202012Validator(schema, format_checker=FormatChecker()).iter_errors(result),
                    key=lambda error: list(error.absolute_path))
    if errors:
        first = errors[0]
        raise ValueError(f"Statistics schema validation failed at /{'/'.join(map(str, first.absolute_path))}: {first.message}")
    mark_stage("statisticsSchemaValidationMs")
    if direct_shared:
        from statistics_direct_shared import to_direct_shared_statistics
        # Schema validation and both neutral social interpreters have already
        # consumed unmodified full input. Convert directly from the producer's
        # unique episode objects; do not serialize a duplicate full JSON.
        compact = to_direct_shared_statistics(result, producer_episodes)
        mark_stage("directSharedPackingMs")
        return compact
    return result


def project_statistics(directory: Path, *, validate: bool = True, catalog_path: Path | None = None) -> dict:
    """Compatibility entrypoint: canonical bundle -> compact cache -> statistics."""
    analysis = build_analysis_dataset(directory, validate=validate)
    return project_statistics_from_analysis(analysis, catalog_path=catalog_path)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Project conservative statistics from CanonicalReplay or a compact analysis dataset."
    )
    parser.add_argument("bundle", type=Path, nargs="?")
    parser.add_argument("--analysis", type=Path, help="Compact AOF_REPLAY_ANALYSIS_V1 JSON input.")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--catalog", type=Path, help="Override automatic build-specific catalog selection.")
    args = parser.parse_args()
    if bool(args.bundle) == bool(args.analysis):
        parser.error("Provide exactly one canonical bundle or --analysis dataset")
    if args.analysis:
        result = project_statistics_from_analysis(read_json(args.analysis), catalog_path=args.catalog)
    else:
        result = project_statistics(args.bundle, catalog_path=args.catalog)
    if args.out:
        args.out.write_bytes(json_bytes(result))
        print(f"Wrote canonical statistics projection to {args.out}")
    else:
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
