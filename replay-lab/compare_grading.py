"""What a Game earned must not change with a worker release (design 08 §4.5).

python replay-lab/compare_grading.py EARLIER_CHECKOUT RECORDING

The earlier approved worker reads the recording and grades it, as it did when the Game was played. This worker then
grades the same stored files, as it does when a kept answer is lost or the Game is corrected. Both answers must be
equal except for the worker's name. A Game that was too large for the earlier worker has no earned grades to change,
so this worker may grade it. Each worker runs in its own interpreter. Nothing is kept and no name is printed.
"""
import base64
import gzip
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def request(package):
    """The server's request for this package. League identities are controlled."""
    manifest = json.loads((package / "manifest.json").read_bytes())
    files = {name: {**manifest[key], "generation": "1"} for name, key in (("STATISTICS", "statistics"), ("RECORDED_EVENTS", "recordedEvents"))}
    data = {name: (package / meta["path"]).read_bytes() for name, meta in files.items()}
    facts, source = json.loads(gzip.decompress(data["STATISTICS"]))["matchFacts"], manifest["source"]["sha256"]
    packed = {name: {"metadata": files[name], "base64": base64.b64encode(data[name]).decode()} for name in files}
    return {
        "snapshot": {
            "contract": "AOF_SOCIAL_V1_SHARED_1", "authorityRevision": "a" * 64, "battleId": "battle", "matchId": "battle",
            "gameId": "game", "eventId": "event", "seasonId": "season", "gameGuid": facts["game"]["guid"], "sourceHash": source,
            "statisticsRevision": 1, "mappingDigest": "b" * 64, "eventAdmissionDigest": "0" * 64,
            "artifactRefs": [{"kind": kind, "digest": digest, "generation": "1"} for kind, digest in
                             (("ORIGINAL", source), *((name, meta["sha256"]) for name, meta in files.items()))],
            "outcome": {"qualification": "UNRESOLVED", "resultRevision": None, "winningPlayerIds": None},
            "roster": [{"replaySlot": row["replaySlot"], "playerId": f"player-{row['replaySlot']}",
                        "teamId": None if row["lobbyTeamIdRaw"] is None else str(row["lobbyTeamIdRaw"])} for row in facts["players"]]},
        "events": packed["RECORDED_EVENTS"], "statisticsArtifact": packed["STATISTICS"],
        "historicalOrder": {"leagueOrderKey": None, "gameNumber": 1, "order": "UNKNOWN"}}


def work(tree, recording, package, answer):
    sys.path.insert(0, str(tree / "replay-tools"))
    if not package.exists():
        from native_ingestion import prepare_native_upload
        prepare_native_upload(recording, package, fast_action_windows=True)
    from int_c2b_progression import process_progression
    try:
        result = process_progression(request(package))
    except ValueError as error:  # The server gets no answer, for example for a Game above the size limits.
        result = {"refused": str(error)}
    answer.write_text(json.dumps(result))


def compare(earlier, recording):
    with tempfile.TemporaryDirectory() as temp:
        answers = []
        for name, tree in (("earlier", earlier), ("today", ROOT)):
            path = Path(temp) / f"{name}.json"
            subprocess.run([sys.executable, "-B", __file__, "--work", tree, recording, Path(temp) / "package", path], check=True)
            answers.append(json.loads(path.read_bytes()))
    if answers[0].get("refused") and answers[0] == answers[1]:
        print(f"PASS: neither worker grades this Game ({answers[0]['refused']})")
        return
    if answers[0].get("refused", "").endswith("_BUDGET_EXCEEDED") and "refused" not in answers[1]:
        print(f"PASS: this Game was too large for the earlier worker ({answers[0]['refused']}) and is graded now")
        return
    if any("refused" in answer for answer in answers):
        raise ValueError(f"Only one worker grades this Game: {[answer.get('refused') for answer in answers]}")
    workers = [answer["compatibility"]["legacy"].pop("processorRevision") for answer in answers]
    if answers[0] != answers[1]:
        raise ValueError(f"Worker {workers[1][:8]} grades a Game of {workers[0][:8]} differently")
    grades = sum(grade["decision"] == "SOURCE_ADMITTED" for episode in answers[0]["admission"]["episodes"] for grade in episode["perTrackGrades"])
    print(f"PASS: {workers[0][:8]} and {workers[1][:8]} give the same {grades} accepted grades")


if __name__ == "__main__":
    if sys.argv[1] == "--work":
        work(*map(Path, sys.argv[2:6]))
    else:
        compare(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
