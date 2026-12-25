"""Experimental direct, lossless shared-episode output from the engagement producer.

This is a derived statistics *representation*, not the authoritative Recorded Events
source. It keeps detectors, formulas, source ids and independent social conclusions
unchanged. The normal full-statistics projector remains its own default.

Unlike post-hoc PR92 packing, this consumes the producer's original unique episode
objects, rather than scanning per-player copies. No full-statistics JSON is needed
on the fast path. All content is preserved and can be hydrated for audit.
"""
from __future__ import annotations

from copy import deepcopy
from hashlib import sha256
import json
from typing import Any

VERSION = "AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL"
EDGES = "directedInteractionEdges"
EDGE_TABLE = "AOF_INTERACTION_EDGE_TABLE_V1"
SHARED_FIELDS = frozenset({
    "sourceEventIds", "parentSourceEventIds", "directedInteractionEdges",
    "opponentInteractionPairs", "contributionSourceEventIdsByPlayer",
    "unitClassEvidenceByPlayer",
})
MIN_INTERN_BYTES = 1024
GROUPS = (
    "skirmishes", "battles", "reinforcements",
    "defensiveAssists", "cooperativeAttacks",
)


def _fingerprint(value: Any) -> tuple[str, int]:
    """Canonical content hash with CPython's fast whole-value JSON encoder.

    Hash semantics and exact byte lengths are identical to the original
    streaming encoder. Each producer field is bounded by its already-materialized
    episode evidence; temporary UTF-8 bytes are released after hashing.
    """
    encoded = json.dumps(
        value, sort_keys=True, ensure_ascii=False,
        separators=(",", ":"), allow_nan=False,
    ).encode("utf-8")
    return sha256(encoded).hexdigest(), len(encoded)


class _EdgeTable:
    """Who fought whom, written once. Every pair of nearby commands is one observation, so a large fight has hundreds of
    thousands of them, and its Battle and allied attacks repeat the same edges. An edge is stored once, and an observation
    is two numbers: the command and what it is linked to. Nothing is left out; `edges_in_full` restores every value."""

    def __init__(self):
        self.edges, self.commands, self.links = [], {}, {}
        self._index = {}

    def add(self, edges):
        return [self._edge(edge) for edge in edges]

    def _edge(self, edge):
        if id(edge) not in self._index:
            self._index[id(edge)] = len(self.edges)
            self.edges.append({**edge, "observations": self._runs(edge["observations"])} if "observations" in edge else edge)
        return self._index[id(edge)]

    def _runs(self, observations):
        """[command, link, link, ...] for each stretch of observations of the same command."""
        runs = []
        for row in observations:
            moment = row["moment"]
            if len(row) != 7 or len(moment) != 2:
                raise ValueError("Unknown interaction observation")
            command = (row["sourceEventId"], row["commandType"], moment["atMs"], moment["operationOrdinal"])
            controller = row["controllerEvidence"]
            link = (row["method"], row["counterpartSourceEventId"], row["targetInstanceId"],
                    controller and json.dumps(controller, sort_keys=True))
            command = self.commands.setdefault(command, len(self.commands))
            if not runs or runs[-1][0] != command:
                runs.append([command])
            runs[-1].append(self.links.setdefault(link, len(self.links)))
        return runs

    def stored(self):
        return {"version": EDGE_TABLE, "edges": self.edges, "commands": [list(row) for row in self.commands],
                "links": [[*row[:3], row[3] and json.loads(row[3])] for row in self.links]}


def _edge_in_full(table, edge):
    if "observations" not in edge:
        return edge
    rows = []
    for command, *links in edge["observations"]:
        event, action, at_ms, ordinal = table["commands"][command]
        for link in links:
            method, counterpart, target, controller = table["links"][link]
            rows.append({"commandType": action, "controllerEvidence": controller, "counterpartSourceEventId": counterpart,
                         "method": method, "moment": {"atMs": at_ms, "operationOrdinal": ordinal},
                         "sourceEventId": event, "targetInstanceId": target})
    return {**edge, "observations": rows}


def edges_in_full(direct: dict) -> dict:
    """The same statistics with every interaction edge written out, as workers before the edge table stored them."""
    layer = direct["sharedEpisodeDelivery"]
    table = layer.get("interactionEdgeTable")
    if table is None:
        return direct
    if table["version"] != EDGE_TABLE:
        raise ValueError("Unknown interaction edge table")
    edges = [_edge_in_full(table, edge) for edge in table["edges"]]
    refs = {row["shared"][EDGES] for rows in layer["producerGroups"].values() for row in rows if EDGES in row.get("shared", {})}
    shared = {digest: [edges[index] for index in value] if digest in refs else value
              for digest, value in layer["sharedEvidence"].items()}
    return {**direct, "sharedEpisodeDelivery": {**{k: v for k, v in layer.items() if k != "interactionEdgeTable"},
                                                "sharedEvidence": shared}}


def to_direct_shared_statistics(full: dict, producer: dict[str, list[dict]]) -> dict:
    """Convert the in-memory, already-validated projection; don't write full JSON.

    The original episode dicts are referenced by multiple player list objects, so
    conversion uses Python identity only to index them. Only distinct producer
    episodes are fingerprinted for shared nested evidence.
    """
    if "sharedEpisodeDelivery" in full or "statisticsDelivery" in full:
        raise ValueError("Already compacted")
    if set(producer) != set(GROUPS):
        raise ValueError("Incomplete shared producer groups")
    unique_ids: dict[int, str] = {}
    groups: dict[str, list[dict]] = {}
    shared_values: dict[str, Any] = {}
    table = _EdgeTable()
    for name in GROUPS:
        rows = producer[name]
        if not isinstance(rows, list):
            raise ValueError("Unexpected episode registry")
        compact_rows = []
        for i, row in enumerate(rows):
            if not isinstance(row, dict) or id(row) in unique_ids:
                raise ValueError("Duplicated or invalid producer episode")
            ref = f"{name}/{i}"
            unique_ids[id(row)] = ref
            body = dict(row)
            shared: dict[str, str] = {}
            for field in sorted(SHARED_FIELDS & row.keys()):
                digest, size = _fingerprint(row[field])
                if size >= MIN_INTERN_BYTES:
                    if digest not in shared_values:
                        shared_values[digest] = table.add(row[field]) if field == EDGES else row[field]
                    del body[field]
                    shared[field] = digest
            compact_rows.append({"body": body, "shared": shared} if shared else {"body": body})
        groups[name] = compact_rows

    # Preserve the rest of the original statistics verbatim. In particular, this
    # must not strip match facts or change qualified pair social observations.
    player_refs = []
    for original in full.get("participants", []):
        player = original
        engagement = ((player.get("military") or {}).get("engagements") or {})
        evidence = engagement.pop("engagementEvidence", None)
        if evidence is None:
            raise ValueError("Full statistics missing engagement evidence")
        refs = {}
        for name, rows in evidence.items():
            if not isinstance(rows, list):
                raise ValueError("Invalid player engagement group")
            try:
                refs[name] = [unique_ids[id(row)] for row in rows]
            except KeyError as exc:
                raise ValueError("Player references episode outside producer") from exc
        player_refs.append({
            "playerId": player["playerId"], "replaySlot": player["replaySlot"],
            "groups": refs,
        })
    full["sharedEpisodeDelivery"] = {
        "version": VERSION,
        "sourceMode": "producer_unique_episodes",
        "producerGroups": groups,
        "sharedEvidence": shared_values,
        "interactionEdgeTable": table.stored(),
        "playerRefs": player_refs,
        "omitted": ["participants[].military.engagements.engagementEvidence"],
    }
    return full


def restore_full_statistics(direct: dict, *, interaction_edges: bool = True) -> dict:
    """Offline compatibility hydration. Never use on a normal website request.

    Grading reads no interaction edges, by far the largest part, and leaves them out.
    """
    layer = direct.get("sharedEpisodeDelivery")
    if not isinstance(layer, dict) or layer.get("version") != VERSION:
        raise ValueError("Not an approved direct shared projection")
    result = {key: deepcopy(value) for key, value in direct.items() if key != "sharedEpisodeDelivery"}
    if interaction_edges:
        layer = edges_in_full(direct)["sharedEpisodeDelivery"]
    if set(layer.get("producerGroups", {})) != set(GROUPS):
        raise ValueError("Incomplete shared groups")
    evidence_cache: dict[str, dict] = {}
    for name, rows in layer["producerGroups"].items():
        for index, stored in enumerate(rows):
            if not isinstance(stored, dict) or not isinstance(stored.get("body"), dict):
                raise ValueError("Invalid episode")
            body = stored["body"].copy()
            for field, digest in stored.get("shared", {}).items():
                if field not in SHARED_FIELDS or field in body:
                    raise ValueError("Invalid field reference")
                if field == EDGES and not interaction_edges:
                    continue
                try:
                    value = layer["sharedEvidence"][digest]
                except KeyError as exc:
                    raise ValueError("Missing shared evidence") from exc
                if _fingerprint(value)[0] != digest:
                    raise ValueError("Shared evidence content corrupted")
                body[field] = value
            evidence_cache[f"{name}/{index}"] = body

    players = result.get("participants", [])
    indices = layer.get("playerRefs", [])
    if len(players) != len(indices):
        raise ValueError("Changed player count")
    for player, row in zip(players, indices):
        if (player.get("playerId"), player.get("replaySlot")) != (row["playerId"], row["replaySlot"]):
            raise ValueError("Changed player identity")
        evidence = {}
        for name, refs in row["groups"].items():
            try:
                evidence[name] = [evidence_cache[ref] for ref in refs]
            except KeyError as exc:
                raise ValueError("Missing producer episode") from exc
        player["military"]["engagements"]["engagementEvidence"] = evidence
    return result


def measure_direct_shape(direct: dict) -> dict:
    layer = direct["sharedEpisodeDelivery"]
    return {
        "uniqueEpisodes": sum(len(v) for v in layer["producerGroups"].values()),
        "sharedEvidenceFields": len(layer["sharedEvidence"]),
        "playerReferences": sum(
            len(refs) for row in layer["playerRefs"]
            for refs in row["groups"].values()
        ),
    }
