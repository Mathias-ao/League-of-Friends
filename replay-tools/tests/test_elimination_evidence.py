"""Finishing order from resignations. Synthetic FFA cases plus the reading itself on genuine team Games."""
import copy
from pathlib import Path
import struct
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from canonical_stream import native_frames
from elimination_evidence import VERSION, project_elimination_evidence
from helpers.recordings import recordings_root
from native_ingestion import prepare_native_upload

END = 9000


def resign(slot, at, ordinal, **changes):
    return {"replaySlot": slot, "atMs": at, "operationOrdinal": ordinal, "sourceEventId": f"op-{ordinal}",
            "disconnected": False, "commandLayout": "de_legacy_resign_v1", **changes}


def command(slot, at, ordinal, objects=(7,), name="MOVE", status="decoded"):
    return {"actorPlayerId": slot, "timestampMs": at, "operationOrdinal": ordinal, "eventId": f"op-{ordinal}",
            "objectInstanceIds": list(objects), "sourceActionName": name, "decode": {"status": status}}


def ffa():
    """Player 1 wins. 5, 4, 3 and 2 resign in that order, each active until just before."""
    resigns = [resign(5, 3000, 30), resign(4, 5000, 50), resign(3, 7000, 70), resign(2, END, 90)]
    actions = [command(5, 2900, 29), command(4, 4900, 49), command(3, 6900, 69), command(2, 8900, 89),
               command(1, 8950, 89)]
    facts = {
        "source": {"replaySha256": "a" * 64}, "players": [{"playerId": n, "lobbyTeamIdRaw": 1} for n in range(1, 6)],
        "game": {"observedDurationMs": END, "bodyParseComplete": True, "resignationCommandCount": 4},
        "headerFieldCandidates": {"map.restore_time": 0}, "rules": {"lockTeams": {"value": True}},
        "diplomacy": {"commandTimelines": {}},
        "result": {"resignationEvidence": resigns, "postgameEvidence": [
            {"timestampMs": END, "operationOrdinal": 91, "decoded": {"world_time": END}}]}}
    return {"actionEvents": actions}, facts


class EliminationEvidenceTests(unittest.TestCase):
    def project(self, change=lambda analysis, facts: None):
        analysis, facts = ffa()
        change(analysis, facts)
        before = copy.deepcopy((analysis, facts))
        evidence = project_elimination_evidence(analysis, facts)
        self.assertEqual((analysis, facts), before)
        return evidence

    def refused(self, limit, change):
        evidence = self.project(change)
        self.assertEqual(evidence["coverage"], "INCOMPLETE")
        self.assertIn(limit, evidence["limits"])
        self.assertEqual(evidence["eliminations"], [])
        return evidence

    def test_complete_order_is_bound_to_its_source_events(self):
        evidence = self.project()
        self.assertEqual((evidence["adapterVersion"], evidence["coverage"], evidence["limits"]), (VERSION, "COMPLETE", []))
        self.assertEqual((evidence["sourceHash"], evidence["diplomacyEnabled"], evidence["restoredGame"]),
                         ("a" * 64, False, False))
        self.assertEqual([(r["replayPlayerId"], r["atMs"], r["sourceEventId"], r["outcome"]) for r in evidence["eliminations"]],
                         [(5, 3000, "op-30", "ELIMINATED"), (4, 5000, "op-50", "ELIMINATED"),
                          (3, 7000, "op-70", "ELIMINATED"), (2, END, "op-90", "ELIMINATED")])

    def test_distinct_lobby_teams_are_still_a_free_for_all(self):
        def change(_, facts):
            for row in facts["players"]:
                row["lobbyTeamIdRaw"] = row["playerId"] + 1
        self.assertEqual(self.project(change)["coverage"], "COMPLETE")

    def test_later_resignation_after_silence_does_not_prove_a_later_defeat(self):
        # 3 was last active before 4 resigned, so 3 may already have been beaten.
        evidence = self.refused("ORDER_NOT_PROVEN", lambda a, f: a["actionEvents"][2].update(timestampMs=4999))
        self.assertEqual(evidence["unprovenPairs"], [[3, 4]])
        self.assertEqual(len(evidence["departures"]), 4)

    def test_a_command_at_the_same_moment_is_enough(self):
        self.assertEqual(self.project(lambda a, f: a["actionEvents"][2].update(timestampMs=5000))["coverage"], "COMPLETE")

    def test_flares_and_unread_commands_do_not_prove_a_player_is_in_the_game(self):
        self.refused("ORDER_NOT_PROVEN", lambda a, f: a["actionEvents"][2].update(objectInstanceIds=[], sourceActionName="FLARE"))
        self.refused("ORDER_NOT_PROVEN", lambda a, f: a["actionEvents"][2]["decode"].update(status="failed"))

    def test_the_resignation_that_ends_the_game_needs_no_command(self):
        def change(analysis, _):
            del analysis["actionEvents"][3]
        self.assertEqual(self.project(change)["coverage"], "COMPLETE")

    def test_two_players_leaving_in_the_last_moment_are_not_ordered(self):
        evidence = self.refused("ORDER_NOT_PROVEN", lambda a, f: f["result"]["resignationEvidence"][2].update(atMs=END))
        self.assertIn([3, 2], evidence["unprovenPairs"])
        self.assertIn([2, 3], evidence["unprovenPairs"])

    def test_defeat_without_resignation_and_early_end_stay_incomplete(self):
        def beaten(_, facts):
            facts["result"]["resignationEvidence"].pop(1)
            facts["game"]["resignationCommandCount"] = 3
        self.refused("RESIGNATION_MISSING", beaten)

        def recorder_left(_, facts):
            facts["result"]["resignationEvidence"].pop()
            facts["game"].update(resignationCommandCount=3, observedDurationMs=7000)
            facts["result"]["postgameEvidence"] = []
        evidence = self.refused("RESIGNATION_MISSING", recorder_left)
        self.assertIn("END_NOT_AT_LAST_RESIGNATION", evidence["limits"])

    def test_disconnect_restore_diplomacy_and_teams_are_refused(self):
        for value in (True, None):
            self.refused("DISCONNECTED_OR_UNREAD_DEPARTURE",
                         lambda a, f, v=value: f["result"]["resignationEvidence"][0].update(disconnected=v))
        self.refused("RESTORED_OR_UNKNOWN_START", lambda a, f: f["headerFieldCandidates"].update({"map.restore_time": 5}))
        self.refused("RESTORED_OR_UNKNOWN_START", lambda a, f: f["headerFieldCandidates"].clear())
        self.assertIs(self.refused("DIPLOMACY_NOT_EXCLUDED",
                                   lambda a, f: f["rules"]["lockTeams"].update(value=False))["diplomacyEnabled"], True)
        self.assertIsNone(self.refused("DIPLOMACY_NOT_EXCLUDED", lambda a, f: f["rules"].clear())["diplomacyEnabled"])
        self.refused("DIPLOMACY_NOT_EXCLUDED",
                     lambda a, f: f["diplomacy"]["commandTimelines"].update({"1->2": [{"diplomacyMode": 0}]}))
        for team in (2, None, 0):
            self.refused("NOT_A_FREE_FOR_ALL", lambda a, f, t=team: [row.update(lobbyTeamIdRaw=t) for row in f["players"][:2]])

    def test_contradictions_and_gaps_are_refused(self):
        self.refused("CONTRADICTORY_DEPARTURE", lambda a, f: a["actionEvents"].append(command(5, 3100, 31)))
        self.refused("CONTRADICTORY_DEPARTURE", lambda a, f: f["result"]["resignationEvidence"][0].update(replaySlot=4))
        self.refused("INCOMPLETE_RECORDING", lambda a, f: f["game"].update(bodyParseComplete=False))
        self.refused("INCOMPLETE_RECORDING", lambda a, f: f["game"].update(resignationCommandCount=5))
        self.refused("END_NOT_AT_LAST_RESIGNATION", lambda a, f: f["game"].update(observedDurationMs=END + 1))
        self.refused("END_NOT_AT_LAST_RESIGNATION", lambda a, f: f["result"]["postgameEvidence"].clear())


def raw_departures(source):
    """Read resignations from the source bytes, without the shared projector."""
    clock, rows = 0, []
    with source.open("rb") as handle:
        header, = struct.unpack("<I", handle.read(4))
        from mgz.fast import meta
        handle.seek(header)
        meta(handle)
        for ordinal, (kind, _, _, _, raw, _) in enumerate(native_frames(handle, source.stat().st_size)):
            if kind == "SYNC":
                clock += struct.unpack_from("<I", raw, 4)[0]
            elif kind == "ACTION" and raw[8] == 11:
                # The command carries the Game clock too.
                assert struct.unpack("<I", raw[-4:])[0] == clock
                rows.append((raw[9], clock, f"op-{ordinal:09d}", bool(raw[11])))
    return rows


class GenuineTeamGameTests(unittest.TestCase):
    """The reading only. A team Game never yields places."""

    def test_departures_match_the_source_bytes_and_close_exits_stay_unproven(self):
        for name, slots, unproven in (("3v3_arena_elo700-900", [2, 6, 4], [[6, 2]]),
                                      ("4v4_arabia_elo600-700", [5, 7, 1, 3], [])):
            with self.subTest(name), tempfile.TemporaryDirectory() as temp:
                source = recordings_root() / "current-188329-lowelo" / (name + ".aoe2record")
                manifest = prepare_native_upload(source, Path(temp) / "package", fast_action_windows=True)
                evidence = manifest["matchFacts"]["result"]["eliminationOutcomeEvidence"]
                rows = [(r["replayPlayerId"], r["atMs"], r["sourceEventId"], r["disconnected"]) for r in evidence["departures"]]
                self.assertEqual(rows, raw_departures(source))
                self.assertEqual([row[0] for row in rows], slots)
                self.assertEqual(evidence["unprovenPairs"], unproven)
                self.assertIn("NOT_A_FREE_FOR_ALL", evidence["limits"])
                self.assertEqual((evidence["coverage"], evidence["eliminations"]), ("INCOMPLETE", []))


if __name__ == "__main__":
    unittest.main()
