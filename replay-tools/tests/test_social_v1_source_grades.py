"""#167 narrow pilot source methods: strict synthetic negatives + genuine recordings."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import os
import sys
import tempfile
import unittest
from jsonschema import Draft202012Validator

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from helpers.recordings import fixtures as private_fixtures
from social_v1_source_grades import (
    _substantive,
    admit_contextual_source_grades, pilot_policy, METHODS, VERSION,
)
from social_v1_metric_grade_candidates import prepare_social_metric_grade_candidates
from social_v1_source_measurements import project_social_source_measurements
from test_social_v1_metric_grade_candidates import bundle as fixture_bundle, PINS

ROOT = Path(__file__).resolve().parents[2]
METHOD_SCHEMA = json.loads((ROOT / "contracts/social-v1/source-grade-methods-v1.schema.json").read_text())
Draft202012Validator.check_schema(METHOD_SCHEMA)
SCHEMA_VALIDATOR = Draft202012Validator(METHOD_SCHEMA)
SCOPE = {"battleId":"battle-pilot","gameId":"game-1",
         "gameGuid":"GUID-INERT","authorityRevision":"UNTRUSTED_TEST"}


def synthetic(*, locked=True, raid=True, engagement=True, people=(1,2)):
    b, stats, events = fixture_bundle("pressure", contest=engagement, people=people)
    stats["matchFacts"]["rules"]["lockTeams"]["value"] = locked
    if raid:
        actor = next(p for p in stats["participants"] if p["playerId"] == 1)
        actor["military"] = {"engagements": {
            "modelVersion": "AOF_RAID_DETECTION_V3",
            "raidEvidence": {"initiatedEpisodes": [{
                "raidId":"raid-1","startedAtMs":10000, "endedAtMs":14000,
                "attackerPlayerId":1,"victimPlayerId":2,
                "sourceEventIds":["cmd1","cmd2"],"strongCommandCount":2}]}}}
    return b,stats,events


def run(b,stats,events,*,scope=None,policy=None,producer=None):
    measurements = project_social_source_measurements(
        statistics=stats,context=b["context"],action_events=events,lookback_ms=5000)
    result = admit_contextual_source_grades(
        statistics=stats,context=b["context"],source_measurements=measurements,
        action_events=events,game_scope=scope or SCOPE,policy=policy,producer=producer)
    SCHEMA_VALIDATOR.validate(result)
    return result


def lane(result,track):
    return result["episodes"][0]["perTrackGrades"][
        list(METHODS).index(track)] if result["episodes"] else None


class PilotGradeAdmissionTests(unittest.TestCase):
    def test_two_actor_commands_raid_v3_and_engagement_create_real_bounded_rivalry_method(self):
        b,stats,events=synthetic()
        out=run(b,stats,events)
        self.assertEqual(out["version"],VERSION)
        self.assertEqual(len(out["episodes"]),1)
        g=lane(out,"RIVALRY")
        self.assertEqual(g["decision"],"SOURCE_ADMITTED")
        self.assertEqual(g["sourceCoverage"],"LIMITED")
        self.assertEqual(g["methodCoverage"],"ADMITTED")
        self.assertEqual(g["gradeBandId"],"ORDINARY")
        self.assertEqual(g["sourceEventIds"],["cmd1","cmd2"])
        self.assertEqual(g["pilotRuleId"],"E2E_PAIR_CONTEST")
        self.assertIn("RAID_V3",{c["kind"] for c in g["corroboration"]})
        self.assertIn("ENGAGEMENT_SKIRMISH",{c["kind"] for c in g["corroboration"]})
        self.assertEqual(out["sourceAdmittedCount"],1)
        self.assertTrue(all(lane(out,track)["decision"]=="PENDING"
            for track in ("BOND","CHIVALRY","GALLANTRY","CRUELTY","HOSTILITY")))
        self.assertFalse(out["gameScopeAuthenticated"])
        self.assertFalse(out["officialWrites"])
        self.assertFalse(out["publicationAllowed"])
        self.assertEqual(out["claims"],[])
        self.assertEqual(out["effects"],[])
        self.assertEqual(out["actorWitnesses"],[])
        self.assertEqual(out["receipts"],[])
        self.assertTrue(out["noAutomaticHistoricalImport"])

    def test_adjacent_raid_count_without_opponent_engagement_is_pending(self):
        b,stats,events=synthetic(engagement=False)
        out=run(b,stats,events)
        self.assertEqual(lane(out,"RIVALRY")["decision"],"PENDING")
        self.assertIn("INDEPENDENT_ACTOR_ENGAGEMENT_CONTEXT_MISSING",
                      lane(out,"RIVALRY")["missingEvidence"])
        self.assertEqual(out["sourceAdmittedCount"],0)

    def test_adjacent_engagement_without_economic_target_raid_is_pending(self):
        b,stats,events=synthetic(raid=False)
        out=run(b,stats,events)
        self.assertEqual(lane(out,"RIVALRY")["decision"],"PENDING")
        self.assertIn("OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING",
                      lane(out,"RIVALRY")["missingEvidence"])
        self.assertEqual(out["sourceAdmittedCount"],0)

    def test_wrong_opponent_and_reversed_direction_cannot_borrow_another_raid(self):
        b,stats,events=synthetic(people=(1,2,3))
        stats["participants"][0]["military"]["engagements"]["raidEvidence"][
            "initiatedEpisodes"][0]["victimPlayerId"]=3
        out=run(b,stats,events)
        self.assertEqual(out["sourceAdmittedCount"],0)
        self.assertIn("OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING",
                      lane(out,"RIVALRY")["missingEvidence"])
        self.assertTrue(all(p["actorReplayPlayerId"]==1 for p in out["episodes"]))
        self.assertNotIn(2,[p["actorReplayPlayerId"] for p in out["episodes"]])

    def test_unlocked_diplomacy_and_same_team_prevent_automatic_rivalry(self):
        b,stats,events=synthetic(locked=False)
        out=run(b,stats,events)
        self.assertEqual(out["sourceAdmittedCount"],0)
        self.assertIn("PAIR_OPPOSITION_NOT_FIXED_OR_EFFECTIVE_DIPLOMACY_UNPROVEN",
                      lane(out,"RIVALRY")["missingEvidence"])
        b,stats,events=synthetic()
        stats["matchFacts"]["players"][1]["lobbyTeamIdRaw"]=1
        out=run(b,stats,events)
        self.assertEqual(out["sourceAdmittedCount"],0)
        b,stats,events=synthetic(people=(1,2,3))
        # A partial decoded lobby cannot prove pair mode even if p1/p2
        # happen to have distinct raw team IDs.
        stats["matchFacts"]["players"]=[
            row for row in stats["matchFacts"]["players"]
            if row["playerId"] != 3]
        out=run(b,stats,events)
        self.assertEqual(out["sourceAdmittedCount"],0)
        self.assertIn("PAIR_OPPOSITION_NOT_FIXED_OR_EFFECTIVE_DIPLOMACY_UNPROVEN",
                      lane(out,"RIVALRY")["missingEvidence"])

    def test_noop_missing_original_ordinal_and_tightening_threshold_fall_pending(self):
        b,stats,events=synthetic()
        events.append({"eventId":"STOP-1","actorPlayerId":1,
            "timestampMs":11100,"operationOrdinal":15,"sourceActionName":"STOP"})
        self.assertEqual(run(b,stats,events)["sourceAdmittedCount"],0)
        b,stats,events=synthetic()
        events[0]["operationOrdinal"]=None
        self.assertEqual(run(b,stats,events)["sourceAdmittedCount"],0)
        b,stats,events=synthetic()
        self.assertEqual(run(b,stats,events,policy=pilot_policy(min_original_commands=3))[
            "sourceAdmittedCount"],0)
        with self.assertRaisesRegex(ValueError,"PILOT_MINIMUM_MUST_KEEP_TWO_OWN_EVENTS"):
            pilot_policy(min_original_commands=1)

    def test_duplicate_povs_and_game_scope_corrections_recompute_identities(self):
        b,stats,events=synthetic()
        first=run(b,stats,events)
        self.assertEqual(first,run(deepcopy(b),deepcopy(stats),list(reversed(events*2))))
        second=run(b,stats,events,scope={**SCOPE,"gameId":"game-2"})
        self.assertNotEqual(first["projectionRevision"],second["projectionRevision"])
        self.assertNotEqual(first["episodes"][0]["sourceIndependentContributionKey"],
                            second["episodes"][0]["sourceIndependentContributionKey"])
        stats["source"]["replaySha256"]="c"*64
        b["context"]["sourceRevision"]["replaySha256"]="c"*64
        stats["pairSocialEvidence"]["gameScope"]["replaySha256"]="c"*64
        replaced=run(b,stats,events)
        self.assertNotEqual(first["projectionRevision"],replaced["projectionRevision"])
        self.assertFalse(replaced["officialWrites"])

    def test_same_raid_detector_across_disjoint_deeds_does_not_multiply_rivalry(self):
        b,stats,events=synthetic()
        # Two distinct original deed components share one long continuing
        # original Raid V3 + promoted skirmish detector. They remain separate
        # #158 source candidates but cannot mint two independent Rivalry grades.
        prior=deepcopy(stats["pairSocialEvidence"]["deeds"][0])
        prior["deedId"]="deed-second"
        prior["incidentIds"]=["incident-second"]
        prior["sourceEventIds"]=["second1","second2"]
        prior["startedAt"]={"atMs":15000,"operationOrdinal":50}
        prior["endedAt"]={"atMs":18000,"operationOrdinal":60}
        for facet,i in zip(prior["facets"],("second1","second2")):
            facet["sourceEventIds"]=[i]
        stats["pairSocialEvidence"]["deeds"].append(prior)
        context_deed=deepcopy(b["context"]["deedContexts"][0])
        context_deed.update(sourceDeedId="deed-second",
                             sourceIncidentIds=["incident-second"],
                             sourceEventIds=["second1","second2"],
                             firstAtMs=15000,lastAtMs=18000)
        b["context"]["deedContexts"].append(context_deed)
        events.extend([
            {"eventId":"second1","actorPlayerId":1,"timestampMs":16000,
             "operationOrdinal":51,"sourceActionName":"ORDER"},
            {"eventId":"second2","actorPlayerId":1,"timestampMs":17000,
             "operationOrdinal":52,"sourceActionName":"ORDER"},
        ])
        stat_raid=stats["participants"][0]["military"]["engagements"][
            "raidEvidence"]["initiatedEpisodes"][0]
        stat_raid["sourceEventIds"]+=["second1","second2"]
        stat_raid["endedAtMs"]=18000
        stat_raid["strongCommandCount"]=4
        for det in b["context"]["engagementContexts"]:
            if det["kind"]=="SKIRMISH":
                det["sourceEventIds"]+=["second1","second2"]
                det["lastAtMs"]=18000
        result=run(b,stats,events)
        self.assertEqual(len(result["episodes"]),2)
        self.assertEqual(result["sourceAdmittedCount"],1)
        lanes=[next(g for g in e["perTrackGrades"] if g["track"]=="RIVALRY")
               for e in result["episodes"]]
        self.assertEqual([g["decision"] for g in lanes],
                         ["SOURCE_ADMITTED","PENDING"])
        self.assertIn("CORRELATED_DETECTOR_EPISODE_ALREADY_ADMITTED",
                      lanes[1]["missingEvidence"])
        self.assertNotEqual(result["episodes"][0]["sourceIndependentContributionKey"],
                            result["episodes"][1]["sourceIndependentContributionKey"])
        self.assertEqual(result["claims"],[])
        self.assertFalse(result["officialWrites"])

    def test_producer_spoof_and_source_actor_spoof_are_rejected(self):
        b,stats,events=synthetic()
        m=project_social_source_measurements(statistics=stats,context=b["context"],
                                            action_events=events,lookback_ms=5000)
        prod=prepare_social_metric_grade_candidates(
            statistics=stats,context=b["context"],source_measurements=m,
            action_events=events,game_scope=SCOPE)
        prod["candidateEpisodeGroups"][0]["actorReplayPlayerId"]=2
        with self.assertRaisesRegex(ValueError,"SUPPLIED_PRODUCER_NOT_REPRODUCIBLE"):
            admit_contextual_source_grades(statistics=stats,context=b["context"],
                 source_measurements=m,action_events=events,game_scope=SCOPE,producer=prod)
        events[0]["actorPlayerId"]=2
        # #149 legitimately drops an unowned facet rather than raising. The
        # new admission layer must remain empty, never reattribute it to p2.
        withheld=run(b,stats,events)
        self.assertEqual(withheld["sourceAdmittedCount"],0)
        self.assertFalse(any(g["actorReplayPlayerId"]==2
                             for g in withheld["episodes"]))
        self.assertFalse(withheld["officialWrites"])

    def test_assistance_requires_independent_third_party_prior_threat(self):
        # Genuine helper->recipient facet, but one unthreatened generic help
        # request must never become Bond or Chivalry automatically.
        b,stats,events=fixture_bundle("help",people=(1,2,3))
        out=run(b,stats,events)
        self.assertEqual(lane(out,"BOND")["decision"],"PENDING")
        self.assertIn("INDEPENDENT_PREENTRY_THIRD_PARTY_RECIPIENT_THREAT_MISSING",
                      lane(out,"BOND")["missingEvidence"])
        self.assertEqual(lane(out,"CHIVALRY")["decision"],"PENDING")
        self.assertEqual(out["sourceAdmittedCount"],0)

    def test_exact_threat_linked_recipient_assistance_admits_bond_and_chivalry(self):
        b, stats, events = fixture_bundle("help", people=(1,2,3))
        # Synthetic *proof-shaped* test only. Real corpus decides whether the
        # actual recorded source independently supplies these witnesses.
        for row in stats["matchFacts"]["players"]:
            row["lobbyTeamIdRaw"] = 1 if row["playerId"] in (1,2) else 2
        deed = stats["pairSocialEvidence"]["deeds"][0]
        deed["sourceEventIds"] += ["help2","help3"]
        deed["facets"][0]["sourceEventIds"] += ["help2","help3"]
        b["context"]["deedContexts"][0]["sourceEventIds"] += ["help2","help3"]
        for c in b["context"]["engagementContexts"]:
            if c["kind"] == "DEFENSIVE_ASSIST":
                c["sourceEventIds"] += ["help2","help3"]
        events.extend([
            {"eventId":"help2","actorPlayerId":1,"timestampMs":11500,
             "operationOrdinal":40,"sourceActionName":"ORDER"},
            {"eventId":"help3","actorPlayerId":1,"timestampMs":11600,
             "operationOrdinal":41,"sourceActionName":"ORDER"},
            {"eventId":"enemy-threat1","actorPlayerId":3,"timestampMs":7000,
             "operationOrdinal":4,"sourceActionName":"ORDER"},
            {"eventId":"enemy-threat2","actorPlayerId":3,"timestampMs":8000,
             "operationOrdinal":5,"sourceActionName":"ORDER"},
        ])
        aggressor=next(p for p in stats["participants"] if p["playerId"]==3)
        aggressor["military"]={"engagements":{
            "modelVersion":"AOF_RAID_DETECTION_V3",
            "raidEvidence":{"initiatedEpisodes":[{
                "raidId":"prior-third-party-raid","startedAtMs":7000,
                "endedAtMs":8000,"attackerPlayerId":3,"victimPlayerId":2,
                "sourceEventIds":["enemy-threat1","enemy-threat2"],
                "strongCommandCount":2}]}}}
        admitted=run(b,stats,events)
        self.assertEqual(lane(admitted,"BOND")["decision"],"SOURCE_ADMITTED")
        self.assertEqual(lane(admitted,"CHIVALRY")["decision"],"SOURCE_ADMITTED")
        self.assertEqual(admitted["sourceAdmittedCount"],2)
        self.assertEqual(admitted["episodes"][0]["sourceEventIds"],
                         ["cmd1","help2","help3"])
        self.assertEqual(admitted["episodes"][0]["sourceIndependentContributionKey"],
                         admitted["episodes"][0]["perTrackGrades"][1]
                         ["independentContributionKey"])
        self.assertEqual(admitted["claims"],[])
        neg=deepcopy(stats)
        neg_attacker=next(p for p in neg["participants"] if p["playerId"]==3)
        neg_attacker["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"][
            0]["victimPlayerId"]=1  # wrong threatened beneficiary
        refused=run(b,neg,events)
        self.assertEqual(lane(refused,"BOND")["decision"],"PENDING")
        self.assertEqual(lane(refused,"CHIVALRY")["decision"],"PENDING")
        self.assertEqual(refused["sourceAdmittedCount"],0)
        self.assertFalse(refused["officialWrites"])

    def test_closed_pilot_schema_rejects_forged_receipt_or_final_weight(self):
        b,stats,events=synthetic()
        out=run(b,stats,events)
        for modify in ("receipt","approved","too_low","fake_claim","band"):
            altered=deepcopy(out)
            if modify=="receipt":
                altered["receipts"]=[{"id":"synthetic"}]
            elif modify=="approved":
                altered["policy"]["status"]="APPROVED"
            elif modify=="too_low":
                altered["policy"]["minOriginalCommands"]=1
            elif modify=="fake_claim":
                altered["episodes"][0]["canonicalClaim"]={"effect":"STRENGTHEN"}
            elif modify=="band":
                altered["episodes"][0]["perTrackGrades"][0]["gradeBandId"]="SUBSTANTIAL"
            self.assertTrue(list(SCHEMA_VALIDATOR.iter_errors(altered)),modify)

    def test_standalone_weakening_and_selective_hostility_are_pending_and_c1_needs_pressure_events(self):
        b,stats,events=synthetic()
        out=run(b,stats,events)
        # The default synthetic Game has one pressure request and one target command: not C1.
        self.assertEqual(lane(out,"CRUELTY")["decision"],"PENDING")
        self.assertIn("OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING",lane(out,"CRUELTY")["missingEvidence"])
        # Without a substantive raid there is neither C1 nor an H1 renewal.
        self.assertEqual(lane(out,"HOSTILITY")["decision"],"PENDING")
        self.assertIn("OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING",lane(out,"HOSTILITY")["missingEvidence"])
        self.assertEqual([g["track"] for g in out["episodes"][0]["perTrackGrades"]],
                         ["RIVALRY","BOND","CHIVALRY","GALLANTRY","CRUELTY","HOSTILITY"])


def c1_game(*, ended=60000, strong=4, zone=3, locked=True, both_pressure=True, economic_targets=0):
    # ended/zone/economic_targets describe the STRONG commands (last strong time, strong economic commands).
    """Synthetic C1 Game: two own economic-pressure commands plus one attacker-owned Raid V3 episode."""
    b,stats,events=synthetic(locked=locked)
    if both_pressure:
        stats["pairSocialEvidence"]["deeds"][0]["facets"][1]["kind"]="ECONOMY_PRESSURE"
    ep=next(p for p in stats["participants"] if p["playerId"]==1)["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"][0]
    ep.update(endedAtMs=ended,strongCommandCount=strong,insideEconomicZoneCommandCount=zone,
              economicTargetCommandCount=economic_targets,commandCount=3,
              strongFirstAtMs=ep["startedAtMs"],strongLastAtMs=ended,
              strongEconomicCommandCount=zone+economic_targets)
    return b,stats,events


class SubstantiveEconomicPressureC1Tests(unittest.TestCase):
    """Design 09 section 8.1: one meaningful raid qualifies; prior vulnerability is C2 and absent here."""
    def test_one_substantive_raid_is_ordinary_cruelty_without_vulnerability_victory_or_losses(self):
        out=run(*c1_game())
        g=lane(out,"CRUELTY")
        self.assertEqual(g["decision"],"SOURCE_ADMITTED")
        self.assertEqual(g["gradeBandId"],"ORDINARY")
        self.assertEqual(g["methodVersion"],"AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2")
        self.assertEqual(g["familyId"],"SUBSTANTIVE_ECONOMIC_PRESSURE")
        self.assertEqual(g["sourceCoverage"],"LIMITED")
        self.assertEqual([c["kind"] for c in g["corroboration"]],["RAID_V3_ECONOMIC_PRESSURE"])
        self.assertEqual((g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]),(1,2))
        self.assertGreaterEqual(len(g["sourceEventIds"]),2)

    def test_nearest_negatives_each_withhold_only_cruelty(self):
        cases={"isolated strong command":({"strong":1},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "brief contact":({"ended":12000},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "short but destructive raid (many commands, 20 s)":({"strong":30,"ended":30000},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "low-command long contact (3 strong, 90 s)":({"strong":3,"ended":100000},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "just below the 45 s span":({"ended":54999},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "no economic zone or unit":({"zone":0},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "only one pressure request":({"both_pressure":False},"OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING"),
               "dynamic diplomacy":({"locked":False},"PAIR_OPPOSITION_NOT_FIXED_OR_EFFECTIVE_DIPLOMACY_UNPROVEN")}
        for name,(kw,reason) in cases.items():
            with self.subTest(name):
                g=lane(run(*c1_game(**kw)),"CRUELTY")
                self.assertEqual(g["decision"],"PENDING")
                self.assertIn(reason,g["missingEvidence"])
                self.assertIsNone(g["gradeBandId"])

    def test_threshold_is_four_strong_commands_over_45_seconds_independent_of_volume_or_outcome(self):
        # Owner-approved pilot: exactly the boundary qualifies; more commands add no significance.
        for kw in ({"strong":4,"ended":55000},{"strong":4,"ended":55001},{"strong":60,"ended":300000}):
            g=lane(run(*c1_game(**kw)),"CRUELTY")
            self.assertEqual((g["decision"],g["gradeBandId"]),("SOURCE_ADMITTED","ORDINARY"),str(kw))
        # No victory, loss or damage field is consulted: an unsuccessful but sustained raid qualifies.
        self.assertEqual(METHODS["CRUELTY"]["methodVersion"],"AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2")

    def test_direct_economic_target_without_zone_commands_still_qualifies(self):
        self.assertEqual(lane(run(*c1_game(zone=0,economic_targets=2)),"CRUELTY")["decision"],"SOURCE_ADMITTED")

    def test_supporting_commands_cannot_supply_economic_character_or_span(self):
        # Built by the real detector episode builder: four simultaneous non-economic strong commands,
        # then one lone SUPPORTING economic-zone command 60 s later. The envelope looks material
        # (span 60000, zone 1) but the strong commands are one non-economic moment.
        from raid_detector import _episode_from_observations
        def obs(at,strength,seed):
            return {"atMs":at,"strength":strength,"economicSeed":seed,"economicTargetType":None,
                    "action":"ORDER","victimResolutionMethod":"X","sourceEventId":f"e{at}{strength}"}
        ep=_episode_from_observations(1,2,[obs(1000,"strong",None)]*4+[obs(61000,"supporting",{"k":1})])
        self.assertEqual((ep["strongCommandCount"],ep["insideEconomicZoneCommandCount"],ep["endedAtMs"]-ep["startedAtMs"]),(4,1,60000))
        self.assertFalse(_substantive(ep))
        good=_episode_from_observations(1,2,[obs(1000,"strong",{"k":1}),obs(20000,"strong",None),obs(30000,"strong",None),obs(46000,"strong",None)])
        self.assertTrue(_substantive(good))

    def test_raid_must_be_attacker_owned_and_name_the_counterpart(self):
        b,stats,events=c1_game()
        ep=next(p for p in stats["participants"] if p["playerId"]==1)["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"][0]
        ep["victimPlayerId"]=3
        self.assertEqual(lane(run(b,stats,events),"CRUELTY")["decision"],"PENDING")


def h1_game(*, renewal_at=1500000, prior_end=1100000, prior=True, prior_victim=2, prior_strong=4,
            prior_span=60000, **c1):
    """Synthetic H1 Game: the group's substantive raid is the renewal; an earlier substantive
    attacker-owned Raid V3 episode against the same victim ends at prior_end."""
    b,stats,events=c1_game(**c1)
    raids=next(p for p in stats["participants"] if p["playerId"]==1)["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"]
    renewal=raids[0]
    renewal.update(strongFirstAtMs=renewal_at,strongLastAtMs=renewal_at+(renewal["strongLastAtMs"]-renewal["strongFirstAtMs"]))
    if prior:
        earlier=deepcopy(renewal)
        # Its own commands (outside the synthetic source group), as a genuine earlier raid has.
        earlier.update(raidId="prior-raid",victimPlayerId=prior_victim,strongCommandCount=prior_strong,
                       strongFirstAtMs=prior_end-prior_span,strongLastAtMs=prior_end,
                       sourceEventIds=["prior-cmd-1","prior-cmd-2"])
        raids.append(earlier)
    return b,stats,events


def run_h1(b,stats,events,*,earlier_c1=True):
    """Grade an h1_game. The synthetic bundle has one source group (the renewal). With
    earlier_c1, its admitted C1 grade also cites "prior-raid", standing in for the separate,
    fully fenced C1 deed a second source group earns on the earlier raid in a genuine Game
    (see AuthenticInvasivePersistenceH1Tests for the real two-group path)."""
    if not earlier_c1:
        return run(b,stats,events)
    import social_v1_source_grades as grades
    original=grades._grade
    def with_earlier_c1(track,**kw):
        g=original(track,**kw)
        if track=="CRUELTY" and g["decision"]=="SOURCE_ADMITTED":
            g["corroboration"]=sorted(g["corroboration"]+[{"kind":"RAID_V3_ECONOMIC_PRESSURE",
                "sourceDetectorId":"prior-raid","sourceEventIds":[]}],key=lambda e:(e["kind"],e["sourceDetectorId"]))
        return g
    grades._grade=with_earlier_c1
    try:
        return run(b,stats,events)
    finally:
        grades._grade=original


class InvasivePersistenceH1Tests(unittest.TestCase):
    """Design 10 section 7.1, invasive persistence; owner-approved initial calibration (300 s, 15 min)."""
    def test_renewed_substantive_invasion_after_c1_is_ordinary_hostility(self):
        out=run_h1(*h1_game())
        self.assertEqual(lane(out,"CRUELTY")["decision"],"SOURCE_ADMITTED")
        g=lane(out,"HOSTILITY")
        self.assertEqual((g["decision"],g["gradeBandId"]),("SOURCE_ADMITTED","ORDINARY"))
        self.assertEqual(g["methodVersion"],"AOF_SV1E_INVASIVE_PERSISTENCE_1")
        self.assertEqual(g["familyId"],"INVASIVE_PERSISTENCE")
        self.assertEqual(g["pilotRuleId"],"E2E_DISTINCT_RUPTURE_ANTAGONISM")
        self.assertEqual((g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]),(1,2))
        kinds={c["kind"]:c for c in g["corroboration"]}
        self.assertEqual(set(kinds),{"RAID_V3_INVASIVE_RENEWAL","RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE",
                                     "RAID_V3_EARLIER_ADMITTED_C1"})
        self.assertEqual(kinds["RAID_V3_EARLIER_ADMITTED_C1"]["sourceDetectorId"],"prior-raid")
        self.assertEqual(kinds["RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE"]["sourceDetectorId"],"prior-raid")
        self.assertEqual(kinds["RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE"]["sourceEventIds"],[])
        SCHEMA_VALIDATOR.validate(out)

    def test_quiet_interval_and_opening_guard_boundaries(self):
        # Quiet interval: end of earlier pressure (last strong command) to start of the renewal.
        for end,ok in ((1200000,True),(1200001,False)):
            g=lane(run_h1(*h1_game(renewal_at=1500000,prior_end=end)),"HOSTILITY")
            self.assertEqual(g["decision"],"SOURCE_ADMITTED" if ok else "PENDING",end)
            if not ok:
                self.assertIn("RENEWAL_QUIET_INTERVAL_TOO_SHORT",g["missingEvidence"])
        for at,ok in ((900000,True),(899999,False)):
            g=lane(run_h1(*h1_game(renewal_at=at,prior_end=at-300000)),"HOSTILITY")
            self.assertEqual(g["decision"],"SOURCE_ADMITTED" if ok else "PENDING",at)
            if not ok:
                self.assertIn("RENEWAL_WITHIN_OPENING_GUARD",g["missingEvidence"])

    def test_nearest_negatives_never_make_cruelty_into_hostility(self):
        cases={"single C1 episode only":({"prior":False},"NO_EARLIER_SUBSTANTIVE_PRESSURE_ON_SAME_VICTIM"),
               "earlier raid on another victim":({"prior_victim":3},"NO_EARLIER_SUBSTANTIVE_PRESSURE_ON_SAME_VICTIM"),
               "earlier raid not substantive":({"prior_strong":3},"NO_EARLIER_SUBSTANTIVE_PRESSURE_ON_SAME_VICTIM"),
               "one continuous campaign (overlapping)":({"prior_end":1550000,"prior_span":100000},"RENEWAL_QUIET_INTERVAL_TOO_SHORT"),
               "renewal itself not substantive":({"strong":3},"ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE"),
               "dynamic diplomacy":({"locked":False},"PAIR_OPPOSITION_NOT_FIXED_OR_EFFECTIVE_DIPLOMACY_UNPROVEN")}
        for name,(kw,reason) in cases.items():
            with self.subTest(name):
                g=lane(run_h1(*h1_game(**kw)),"HOSTILITY")
                self.assertEqual(g["decision"],"PENDING")
                self.assertIsNone(g["gradeBandId"])
                self.assertIn(reason,g["missingEvidence"])
        # The single-episode Game still credits C1: Cruelty without Hostility.
        self.assertEqual(lane(run_h1(*h1_game(prior=False)),"CRUELTY")["decision"],"SOURCE_ADMITTED")

    def test_the_earlier_pressure_must_itself_be_an_admitted_c1_deed_not_the_renewal(self):
        # Reviewer case: the pair's only admitted C1 deed IS the renewal, and the earlier pressure
        # is substantive only in the statistics (never through the C1 fences). That is not H1.
        out=run_h1(*h1_game(),earlier_c1=False)
        self.assertEqual(lane(out,"CRUELTY")["decision"],"SOURCE_ADMITTED")
        g=lane(out,"HOSTILITY")
        self.assertEqual((g["decision"],g["gradeBandId"]),("PENDING",None))
        self.assertEqual(g["missingEvidence"],["EARLIER_ADMITTED_C1_DEED_MISSING_FOR_PAIR_AND_GAME"])
        # A C1 deed on a raid that starts after the renewal is not earlier pressure either.
        b,stats,events=h1_game()
        raids=next(p for p in stats["participants"] if p["playerId"]==1)["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"]
        later=deepcopy(raids[1]);later.update(raidId="later-raid",strongFirstAtMs=1600000,strongLastAtMs=1660000)
        raids.append(later)
        import social_v1_source_grades as grades
        original=grades._grade
        def later_c1(track,**kw):
            g=original(track,**kw)
            if track=="CRUELTY" and g["decision"]=="SOURCE_ADMITTED":
                g["corroboration"]=g["corroboration"]+[{"kind":"RAID_V3_ECONOMIC_PRESSURE",
                    "sourceDetectorId":"later-raid","sourceEventIds":[]}]
            return g
        grades._grade=later_c1
        try:
            out=run(b,stats,events)
        finally:
            grades._grade=original
        self.assertEqual(lane(out,"HOSTILITY")["missingEvidence"],["EARLIER_ADMITTED_C1_DEED_MISSING_FOR_PAIR_AND_GAME"])

    def test_constants_are_the_approved_initial_calibration(self):
        import social_v1_source_grades as grades
        self.assertEqual((grades.H1_MIN_QUIET_MS,grades.H1_OPENING_GUARD_MS),(300000,900000))
        self.assertEqual((grades.C1_MIN_STRONG_COMMANDS,grades.C1_MIN_EPISODE_SPAN_MS),(4,45000))


class AuthenticSourceAdmissionTests(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("AOF_SOC_V1E_AUTHENTIC")=="1",
                         "opt-in, hash-pinned original recording corpus")
    def test_genuine_four_formats_one_real_positive_and_matched_negative(self):
        from parse_replay import build_payload
        from analysis_dataset import build_analysis_dataset
        from statistics_projector import project_statistics_from_analysis
        from social_v1_context import project_social_v1_context
        verified=[]
        counts={}
        for fmt,(name,pinned) in PINS.items():
            with self.subTest(fmt=fmt):
                recording=private_fixtures()/name
                self.assertTrue(recording.is_file())
                self.assertEqual(sha256(recording.read_bytes()).hexdigest(),pinned)
                with tempfile.TemporaryDirectory(prefix="aof-v1e-"+fmt) as temp:
                    canonical=Path(temp)/"canonical"
                    build_payload(recording,canonical_dir=canonical,seal_mode="fast")
                    analysis=build_analysis_dataset(canonical,validate=False)
                    stats=project_statistics_from_analysis(analysis)
                    ctx=project_social_v1_context(statistics=stats)
                    original=analysis["actionEvents"]
                    metrics=project_social_source_measurements(
                        statistics=stats,context=ctx,action_events=original,lookback_ms=120000)
                    scope={**SCOPE,"gameGuid":"UNVERIFIED-"+fmt,
                           "gameId":"game-"+fmt}
                    out=admit_contextual_source_grades(
                        statistics=stats,context=ctx,source_measurements=metrics,
                        action_events=original,game_scope=scope)
                    SCHEMA_VALIDATOR.validate(out)
                    positives=[(group,g) for group in out["episodes"]
                        for g in group["perTrackGrades"] if g["decision"]=="SOURCE_ADMITTED"]
                    counts[fmt]=(len(out["episodes"]),len(positives))
                    by_track={k:sum(1 for _,grade in positives if grade["track"]==k)
                              for k in METHODS}
                    print("AUTHENTIC_SOC_V1E_TRACK_MATRIX "+json.dumps({
                        "recording":fmt,"episodes":len(out["episodes"]),
                        "sourceAdmittedByTrack":by_track,
                        "allMethodsRetainLIMITEDOriginals":True,
                        "officialWrites":False},sort_keys=True),flush=True)
                    for group,admitted in positives:
                        self.assertEqual(admitted["sourceCoverage"],"LIMITED")
                        self.assertEqual(admitted["methodCoverage"],"ADMITTED")
                        self.assertEqual(admitted["gradeBandId"],"ORDINARY")
                        self.assertGreaterEqual(len(admitted["sourceEventIds"]),2)
                        self.assertEqual(group["sourcePosition"]["order"],"ORDERED")
                        self.assertFalse(out["officialWrites"])
                        self.assertEqual(out["claims"],[])
                    if positives:
                        group, grade=next((row for row in positives if row[1]["track"]=="RIVALRY"),
                                           positives[0])
                        print("AUTHENTIC_SOC_V1E_POSITIVE "+json.dumps({
                            "recording":fmt,"sha256":pinned,
                            "track":grade["track"],"method":grade["methodVersion"],
                            "actor":group["actorReplayPlayerId"],
                            "counterpart":group["counterpartReplayPlayerId"],
                            "sourceEventIds":grade["sourceEventIds"][:12],
                            "firstSourceMoment":group["sourcePosition"],
                            "independentContext":grade["corroboration"][:3],
                            "groupKey":group["sourceIndependentContributionKey"],
                            "policy":out["policy"]["version"],
                            "officialWrites":False},sort_keys=True),flush=True)
                        verified.append((fmt,group,grade))
                    # Closest negative: same exact original recording+event refs,
                    # remove the independent opponent Raid V3 method context.
                    # A request count and skirmish are insufficient alone.
                    negative=deepcopy(stats)
                    for player in negative["participants"]:
                        military=(player.get("military") or {}).get("engagements") or {}
                        if "raidEvidence" in military:
                            military["raidEvidence"]["initiatedEpisodes"]=[]
                    # Recompute Context/measurement from the modified source
                    # projection, keeping original immutable event identities.
                    no_raid=admit_contextual_source_grades(
                        statistics=negative,context=ctx,source_measurements=metrics,
                        action_events=original,game_scope=scope)
                    SCHEMA_VALIDATOR.validate(no_raid)
                    self.assertFalse(any(x["decision"]=="SOURCE_ADMITTED"
                        and x["track"]=="RIVALRY"
                        for g in no_raid["episodes"] for x in g["perTrackGrades"]))
                    # It really is the nearest control: same original source
                    # episode ID and source event membership, without raid
                    # corroboration. No substitution of a different Game.
                    negative_by_id={g["sourceCandidateId"]:g for g in no_raid["episodes"]}
                    for original_group, positive in positives:
                        if positive["track"] != "RIVALRY":
                            continue
                        matched=negative_by_id[original_group["sourceCandidateId"]]
                        self.assertEqual(matched["sourceEventIds"],
                                         original_group["sourceEventIds"])
                        negative_lane=next(x for x in matched["perTrackGrades"]
                                           if x["track"]=="RIVALRY")
                        self.assertEqual(negative_lane["decision"],"PENDING")
                        self.assertIn("OPPONENT_RAID_V3_WITH_TWO_OWN_EVENTS_MISSING",
                                      negative_lane["missingEvidence"])
                    # Gallantry needs the same independent raid challenge: its nearest
                    # negative keeps the identical source events and withholds only it.
                    self.assertFalse(any(x["decision"]=="SOURCE_ADMITTED" and
                        x["track"] in ("RIVALRY","GALLANTRY")
                        for g in no_raid["episodes"] for x in g["perTrackGrades"]))
                    for original_group, positive in positives:
                        if positive["track"] != "GALLANTRY":
                            continue
                        matched=negative_by_id[original_group["sourceCandidateId"]]
                        self.assertEqual(matched["sourceEventIds"],
                                         original_group["sourceEventIds"])
                        negative_lane=next(x for x in matched["perTrackGrades"]
                                           if x["track"]=="GALLANTRY")
                        self.assertEqual(negative_lane["decision"],"PENDING")
                    # Bond and Chivalry need an independent third-party threat to the
                    # exact beneficiary. Withholding every raid removes both; removing
                    # only the raids against this positive's beneficiary is the nearest
                    # negative: same source events, same helper, different recipient.
                    self.assertFalse(any(x["decision"]=="SOURCE_ADMITTED" and
                        x["track"] in ("BOND","CHIVALRY")
                        for g in no_raid["episodes"] for x in g["perTrackGrades"]))
                    protective=[(grp,g) for grp,g in positives if g["track"] in ("BOND","CHIVALRY")]
                    for group, positive in protective:
                        beneficiary=group["counterpartReplayPlayerId"]
                        other=deepcopy(stats)
                        for player in other["participants"]:
                            military=(player.get("military") or {}).get("engagements") or {}
                            raids=(military.get("raidEvidence") or {}).get("initiatedEpisodes")
                            if raids:
                                military["raidEvidence"]["initiatedEpisodes"]=[
                                    r for r in raids if r["victimPlayerId"]!=beneficiary]
                        control=admit_contextual_source_grades(
                            statistics=other,context=ctx,source_measurements=metrics,
                            action_events=original,game_scope=scope)
                        SCHEMA_VALIDATOR.validate(control)
                        matched={g["sourceCandidateId"]:g for g in control["episodes"]}[
                            group["sourceCandidateId"]]
                        self.assertEqual(matched["sourceEventIds"],group["sourceEventIds"])
                        lane_=next(x for x in matched["perTrackGrades"] if x["track"]==positive["track"])
                        self.assertEqual(lane_["decision"],"PENDING")
                        self.assertIn("INDEPENDENT_PREENTRY_THIRD_PARTY_RECIPIENT_THREAT_MISSING",
                                      lane_["missingEvidence"])
                        self.assertNotEqual(group["actorReplayPlayerId"],beneficiary)
                    if fmt in ("1v1","FFA"):
                        # No third party exists in 1v1, and FFA diplomacy is dynamic:
                        # neither may become directed protection.
                        self.assertEqual(len(protective),0)
                    if fmt=="FFA":
                        # Unproven dynamic diplomacy is Pending, never an
                        # unaligned opponent contest or challenged offense.
                        self.assertEqual(sum(1 for _,g in positives
                            if g["track"] in ("RIVALRY","GALLANTRY")),0)
                    # C1 substantive economic pressure (design 09 section 8.1): genuine positives
                    # cite an attacker-owned, substantive Raid V3 episode against the exact
                    # counterpart; withholding every raid removes all of them; degrading only the
                    # positive's own episode to a brief single-command contact is the nearest negative.
                    self.assertFalse(any(x["decision"]=="SOURCE_ADMITTED" and x["track"]=="CRUELTY"
                        for g in no_raid["episodes"] for x in g["perTrackGrades"]))
                    cruelty=[(grp,g) for grp,g in positives if g["track"]=="CRUELTY"]
                    def initiated(statistics):
                        return [(p["playerId"],r) for p in statistics["participants"]
                                for r in ((((p.get("military") or {}).get("engagements") or {})
                                    .get("raidEvidence") or {}).get("initiatedEpisodes") or [])]
                    by_id={(pid,r["raidId"]):r for pid,r in initiated(stats)}
                    pairs=set()
                    for group,positive in cruelty:
                        pair=(group["actorReplayPlayerId"],group["counterpartReplayPlayerId"])
                        self.assertNotIn(pair,pairs,"one C1 deed per Game and directed pair")
                        pairs.add(pair)
                        self.assertEqual(positive["methodVersion"],"AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2")
                        self.assertEqual({e["kind"] for e in positive["corroboration"]},{"RAID_V3_ECONOMIC_PRESSURE"})
                        for evidence in positive["corroboration"]:
                            episode=by_id[(pair[0],evidence["sourceDetectorId"])]
                            self.assertEqual(episode["victimPlayerId"],pair[1])
                            self.assertGreaterEqual(episode["strongCommandCount"],4)
                            self.assertGreaterEqual(episode["strongLastAtMs"]-episode["strongFirstAtMs"],45000)
                            self.assertGreaterEqual(episode["strongEconomicCommandCount"],1)
                        brief=deepcopy(stats)
                        for pid,r in initiated(brief):
                            if (pid,r["victimPlayerId"])==pair:
                                r.update(strongCommandCount=1,strongLastAtMs=r["strongFirstAtMs"])
                        control=admit_contextual_source_grades(
                            statistics=brief,context=ctx,source_measurements=metrics,
                            action_events=original,game_scope=scope)
                        SCHEMA_VALIDATOR.validate(control)
                        matched={g["sourceCandidateId"]:g for g in control["episodes"]}[group["sourceCandidateId"]]
                        self.assertEqual(matched["sourceEventIds"],group["sourceEventIds"])
                        lane_=next(x for x in matched["perTrackGrades"] if x["track"]=="CRUELTY")
                        self.assertEqual(lane_["decision"],"PENDING")
                        self.assertIn("ECONOMIC_PRESSURE_EPISODE_NOT_SUBSTANTIVE",lane_["missingEvidence"])
                    # Genuine detector episodes that are NOT substantive stay unadmitted as C1.
                    cited={(pid,e["sourceDetectorId"]) for pid,_ in [(0,0)] for g_,x in cruelty for e in x["corroboration"]
                           for pid in [g_["actorReplayPlayerId"]]}
                    thin=[(pid,r) for pid,r in initiated(stats) if not _substantive(r)]
                    self.assertFalse([k for k in thin if (k[0],k[1]["raidId"]) in cited])
                    # H1 invasive persistence on genuine recordings: every admitted H1 renews
                    # substantive pressure on the same victim after a C1 deed for that pair, at least
                    # 300 s after the earlier pressure and at least 15 min into the Game; one per pair.
                    import social_v1_source_grades as grades_module
                    hostility=[(grp,g) for grp,g in positives if g["track"]=="HOSTILITY"]
                    h1_pairs=[(g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]) for _,g in hostility]
                    self.assertEqual(len(h1_pairs),len(set(h1_pairs)),"one H1 per Game and directed pair")
                    for _,g in hostility:
                        pair=(g["actorReplayPlayerId"],g["counterpartReplayPlayerId"])
                        self.assertIn(pair,pairs,"H1 needs the same pair's admitted C1 deed")
                        self.assertEqual(g["methodVersion"],"AOF_SV1E_INVASIVE_PERSISTENCE_1")
                        cites={e["kind"]:e["sourceDetectorId"] for e in g["corroboration"]}
                        renewal=by_id[(pair[0],cites["RAID_V3_INVASIVE_RENEWAL"])]
                        prior=by_id[(pair[0],cites["RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE"])]
                        anchor=by_id[(pair[0],cites["RAID_V3_EARLIER_ADMITTED_C1"])]
                        self.assertNotEqual(anchor["raidId"],renewal["raidId"])
                        self.assertLess(anchor["strongFirstAtMs"],renewal["strongFirstAtMs"])
                        self.assertTrue(_substantive(renewal) and _substantive(prior))
                        self.assertEqual((renewal["victimPlayerId"],prior["victimPlayerId"]),(pair[1],pair[1]))
                        self.assertGreaterEqual(renewal["strongFirstAtMs"],grades_module.H1_OPENING_GUARD_MS)
                        self.assertGreaterEqual(renewal["strongFirstAtMs"]-prior["strongLastAtMs"],grades_module.H1_MIN_QUIET_MS)
                    self.assertFalse(any(x["decision"]=="SOURCE_ADMITTED" and x["track"]=="HOSTILITY"
                        for g in no_raid["episodes"] for x in g["perTrackGrades"]))
                    print("AUTHENTIC_SOC_V1E_H1 "+json.dumps({"recording":fmt,"c1Pairs":len(pairs),
                        "h1SourceAdmitted":len(hostility)},sort_keys=True),flush=True)
                    if fmt=="FFA":
                        self.assertEqual(len(cruelty),0,"dynamic diplomacy is not fixed opposition")
                        self.assertEqual(len(hostility),0,"dynamic diplomacy is not fixed opposition")
                    print("AUTHENTIC_SOC_V1E_C1 "+json.dumps({"recording":fmt,
                        "raidEpisodes":len(initiated(stats)),"nonSubstantiveEpisodes":len(thin),
                        "c1SourceAdmitted":len(cruelty)},sort_keys=True),flush=True)
                    print("AUTHENTIC_SOC_V1E_NEAREST_NEGATIVE "+json.dumps({
                        "recording":fmt,"originalGroups":len(out["episodes"]),
                        "sameSourceGroups":len(no_raid["episodes"]),
                        "rivalrySourceAdmittedAfterWithholdingRaid":0,
                        "sourceEventsPreserved":True,"publicationAllowed":False,
                    },sort_keys=True),flush=True)
                    self.assertFalse(no_raid["officialWrites"])
        print("AUTHENTIC_SOC_V1E_COUNTS "+json.dumps(counts,sort_keys=True),flush=True)
        self.assertTrue(any(g["track"]=="RIVALRY" for _,_,g in verified),
                        "NO_GENUINE_SOURCE_VERIFIED_PAIR_CONTEST_POSITIVE")


class AuthenticInvasivePersistenceH1Tests(unittest.TestCase):
    """Genuine third-party 1v1 recording (hash-pinned): one H1 positive and its nearest negative."""
    RECORDING=("1v1.aoe2record",
               "ffcef31b311bf3ec094b47cdef2b449294dec9c51613c53d94c23f7cd481bb8f")

    @unittest.skipUnless(os.environ.get("AOF_SOC_V1E_AUTHENTIC")=="1",
                         "opt-in, hash-pinned original recording corpus")
    def test_genuine_renewed_invasion_is_h1_and_without_the_earlier_pressure_it_is_cruelty_only(self):
        from parse_replay import build_payload
        from analysis_dataset import build_analysis_dataset
        from statistics_projector import project_statistics_from_analysis
        from social_v1_context import project_social_v1_context
        import social_v1_source_grades as grades_module
        name,pinned=self.RECORDING
        recording=private_fixtures()/name
        self.assertEqual(sha256(recording.read_bytes()).hexdigest(),pinned)
        with tempfile.TemporaryDirectory(prefix="aof-h1-") as temp:
            build_payload(recording,canonical_dir=Path(temp)/"canonical",seal_mode="fast")
            analysis=build_analysis_dataset(Path(temp)/"canonical",validate=False)
        stats=project_statistics_from_analysis(analysis)
        def grade(statistics):
            ctx=project_social_v1_context(statistics=statistics)
            metrics=project_social_source_measurements(statistics=statistics,context=ctx,
                action_events=analysis["actionEvents"],lookback_ms=120000)
            out=admit_contextual_source_grades(statistics=statistics,context=ctx,source_measurements=metrics,
                action_events=analysis["actionEvents"],game_scope={**SCOPE,"gameGuid":"UNVERIFIED-1v1-h1"})
            SCHEMA_VALIDATOR.validate(out)
            return [g for e in out["episodes"] for g in e["perTrackGrades"] if g["decision"]=="SOURCE_ADMITTED"]
        admitted=grade(stats)
        h1=[g for g in admitted if g["track"]=="HOSTILITY"]
        self.assertEqual([(g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]) for g in h1],[(1,2)])
        self.assertIn((1,2),{(g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]) for g in admitted if g["track"]=="CRUELTY"})
        cites={e["kind"]:e["sourceDetectorId"] for e in h1[0]["corroboration"]}
        raids={r["raidId"]:r for p in stats["participants"] if p["playerId"]==1
               for r in p["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"]}
        renewal,prior=raids[cites["RAID_V3_INVASIVE_RENEWAL"]],raids[cites["RAID_V3_PRIOR_SUBSTANTIVE_PRESSURE"]]
        # The earlier pressure is itself a fully fenced C1 deed on a different, earlier raid.
        anchor=raids[cites["RAID_V3_EARLIER_ADMITTED_C1"]]
        self.assertNotEqual(anchor["raidId"],renewal["raidId"])
        self.assertLess(anchor["strongFirstAtMs"],renewal["strongFirstAtMs"])
        self.assertGreaterEqual(renewal["strongFirstAtMs"],grades_module.H1_OPENING_GUARD_MS)
        self.assertGreaterEqual(renewal["strongFirstAtMs"]-prior["strongLastAtMs"],grades_module.H1_MIN_QUIET_MS)
        # Nearest negative: the same genuine commands with every earlier substantive pressure on the
        # victim degraded to a brief contact. The renewal stays Cruelty-worthy pressure, never Hostility.
        degraded=deepcopy(stats)
        for p in degraded["participants"]:
            if p["playerId"]!=1:
                continue
            for r in p["military"]["engagements"]["raidEvidence"]["initiatedEpisodes"]:
                if r["victimPlayerId"]==2 and r["strongFirstAtMs"]<renewal["strongFirstAtMs"]:
                    r.update(strongCommandCount=1,strongLastAtMs=r["strongFirstAtMs"])
        negative=grade(degraded)
        self.assertFalse([g for g in negative if g["track"]=="HOSTILITY"])
        self.assertIn((1,2),{(g["actorReplayPlayerId"],g["counterpartReplayPlayerId"]) for g in negative if g["track"]=="CRUELTY"})
        print("AUTHENTIC_SOC_V1E_H1_POSITIVE "+json.dumps({"recording":name,"pair":[1,2],
            "renewalAtS":renewal["strongFirstAtMs"]//1000,
            "quietS":(renewal["strongFirstAtMs"]-prior["strongLastAtMs"])//1000},sort_keys=True),flush=True)


if __name__=="__main__":
    unittest.main()
