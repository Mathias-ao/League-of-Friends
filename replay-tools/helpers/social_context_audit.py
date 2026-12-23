"""Pure validation of social context and metric changes."""

def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical_moment(event):
    return event["timestampMs"], event["operationOrdinal"]


def validate_ledger(projection, actions):
    ledger = projection["pairSocialEvidence"]
    lookup = {row["eventId"]: row for row in actions}
    require(ledger["opportunities"] == [], "Cooperation opportunity invented")
    require(ledger["policy"]["commandsAreNotOutcomes"] is True, "Command/outcome boundary removed")
    require(ledger["policy"]["relationshipScoringEnabled"] is False, "Relationship scoring activated")
    for incident in ledger["incidents"]:
        require(all(ref in lookup for ref in incident["sourceEventIds"]), "Missing ledger provenance")
        for facet in incident["facets"]:
            kind = facet["kind"]
            if kind in {"ECONOMY_PRESSURE", "TARGETED_COMMAND", "DEFENSIVE_PARTICIPATION",
                        "REINFORCEMENT_COMMANDS"}:
                require(facet["outcomes"] == "UNAVAILABLE", "Ledger outcome invented")
                require(all(lookup[ref]["actorPlayerId"] == facet["fromPlayerId"]
                            for ref in facet["sourceEventIds"]), "Ledger contributor reversed")
            elif kind == "LOCAL_COMMAND_OVERLAP":
                require(facet["targetedActionEstablished"] is False, "Overlap became a targeted attack")
            elif kind == "SHARED_OPPONENT_PARTICIPATION":
                require(facet["coordinationIntent"] == "UNAVAILABLE", "Coordination intent invented")
                require(facet["targetPlayerId"] == incident["context"]["targetPlayerId"],
                        "Common target changed")
                contributors = facet["contributions"]
                require(sorted(row["contributorPlayerId"] for row in contributors)
                        == incident["pairPlayerIds"], "Allied contributors flattened")
                require(facet["targetPlayerId"] not in incident["pairPlayerIds"], "Ally became target")
                require(all(lookup[ref]["actorPlayerId"] == row["contributorPlayerId"]
                            for row in contributors for ref in row["sourceEventIds"]),
                        "Shared attack contributor reversed")
    for row in ledger["relicTargetingObservations"]:
        require(lookup[row["sourceEventId"]]["actorPlayerId"] == row["actorPlayerId"],
                "Relic command actor reversed")


def validate_context(projection, actions):
    ledger = projection["pairSocialEvidence"]
    context = ledger["episodeContext"]
    lookup = {row["eventId"]: row for row in actions}
    incidents = {row["incidentId"]: row for row in ledger["incidents"]}
    deeds = {row["deedId"]: row for row in ledger["deeds"]}
    players = {row["playerId"] for row in projection["participants"]}
    require(all(value is False for value in context["policy"].values()), "Interpretation activated")
    require(all(not row["absenceQualified"] for row in context["coverage"]), "Absence qualified")
    response_sources = set()
    for row in context["annotations"] + context["sequences"]:
        require(row["newDeed"] is False, "Context became a deed")
        require(row["causalResponseEstablished"] is False, "Causal response claimed")
        require(row["reciprocalAttacksEstablished"] is False, "Reciprocal attacks claimed")
        require(row["outcomes"] == "UNAVAILABLE", "Unqualified outcome")
        require(set(row["pairPlayerIds"]).issubset(players), "Unknown pair")
        require(all(ref in lookup for ref in row["sourceEventIds"]), "Missing command provenance")
        for key in ("pressureIncidentId", "supportIncidentId", "previousPressureIncidentId",
                    "returnPressureIncidentId"):
            if key in row:
                require(row[key] in incidents, "Missing incident provenance")
        for key in ("pressureDeedId", "supportDeedId", "previousPressureDeedId",
                    "returnPressureDeedId"):
            if key in row:
                require(row[key] in deeds, "Missing deed provenance")
        if row["family"] == "PRESSURE_RESPONSE":
            event = lookup[row["responseSourceEventId"]]
            require(event["actorPlayerId"] == row["pressureDirection"]["toPlayerId"], "Response actor reversed")
            require(event["actorPlayerId"] == row["responseActorPlayerId"], "Response actor mismatch")
            require(event["sourceActionName"] == row["responseCommandType"], "Response command mismatch")
            require(row["responseSourceEventId"] not in response_sources, "Response uniquely attributed twice")
            response_sources.add(row["responseSourceEventId"])
        elif row["family"] == "DEFENSIVE_SUPPORT_WITH_PRESSURE":
            helper, defended = (row["supportDirection"][key] for key in ("fromPlayerId", "toPlayerId"))
            require(defended == row["pressureDirection"]["toPlayerId"], "Wrong defended player")
            require(len({helper, defended, row["pressureDirection"]["fromPlayerId"]}) == 3, "Invalid support triple")
            require(row["relationContext"] == "FIXED_ALLIES", "Unqualified alliance")
            require(all(ref in lookup for ref in row["parentSourceEventIds"]), "Missing parent evidence")
            require(row["directHelperAttackOnPressureActorEstablished"] is False, "Invented helper attack")
        elif row["family"] == "RETURN_PRESSURE":
            a, b = (row["previousDirection"][key] for key in ("fromPlayerId", "toPlayerId"))
            require(row["returnDirection"] == {"fromPlayerId": b, "toPlayerId": a}, "Wrong return direction")
            require(row["previousPressureDeedId"] != row["returnPressureDeedId"], "Same deed returned")
            before = incidents[row["previousPressureIncidentId"]]["sourceEventIds"]
            after = incidents[row["returnPressureIncidentId"]]["sourceEventIds"]
            require(not set(before) & set(after), "Return shares commands")
            require(max(canonical_moment(lookup[ref]) for ref in before)
                    < min(canonical_moment(lookup[ref]) for ref in after), "Return not ordered")


REVIEW_METRICS = {
    "raidsInitiated": ("military", "engagements", "raidsInitiated"),
    "raidsReceived": ("military", "engagements", "raidsAgainstYou"),
    "skirmishes": ("military", "engagements", "skirmishes"),
    "defensiveAssistsGiven": ("military", "engagements", "defensiveAssistsGiven"),
    "defensiveAssistsReceived": ("military", "engagements", "defensiveAssistsReceived"),
    "cooperativeAttacks": ("military", "engagements", "cooperativeAttacks"),
    "rawApm": ("execution", "apm"),
    "raidResponseSeconds": ("execution", "raidResponse", "medianSeconds"),
    "resourceCommitment": ("economy", "resourceCommitment", "resourcesCommitted", "total"),
}


def metric_changes(before, after):
    """Compare review metrics by canonical player identity, without mutating inputs."""
    def values(projection):
        result = {}
        for player in projection["participants"]:
            metrics = {}
            for name, path in REVIEW_METRICS.items():
                value = player
                for key in path:
                    value = value.get(key) if isinstance(value, dict) else None
                metrics[name] = value
            result[player["playerId"]] = metrics
        return result
    left, right = values(before), values(after)
    require(set(left) == set(right), "Comparison roster changed")
    return [{"playerId": player, "metric": metric, "before": left[player][metric],
             "after": right[player][metric]}
            for player in sorted(left) for metric in sorted(REVIEW_METRICS)
            if left[player][metric] != right[player][metric]]
