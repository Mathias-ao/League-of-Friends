from __future__ import annotations

import base64
import recording_version
import gzip
import hashlib
import io
import json
import hmac
import os
import re
import tempfile
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from parse_replay import build_payload
from statistics_projector import project_statistics


MAX_REPLAY_BYTES = 32 * 1024 * 1024
MAX_REQUEST_BYTES = 48 * 1024 * 1024
DIAGNOSTIC_UUID = re.compile(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}")


def _diagnostic_scope() -> bool:
    project = os.environ.get("GCLOUD_PROJECT") or os.environ.get("GOOGLE_CLOUD_PROJECT") or ""
    return os.environ.get("AOF_REPLAY_WORKER_PERF_TRACE") == "1" and (
        project == "age-of-friends-staging" or
        os.environ.get("FUNCTIONS_EMULATOR") == "true" and project.startswith("demo-")
    )


def _diagnostic_timings(raw: dict, depth: int = 0) -> dict:
    """Only fixed numeric stages, never payload/header/identity values."""
    if not isinstance(raw, dict) or depth > 3:
        return {}
    fields = ("recordedEventsExtractionAndVerifiedHydrationMs sourcePreflightHeaderMs decoderAndEventWriteMs "
        "verifiedEventReadAndOptionalHydrationMs statisticsAndSocialProjectionMs statisticsJsonAndGzipMs totalLocalPackageMs "
        "analysisValidationAndCatalogMs actionIndexMs buildOrderMs raidDetectionMs openingMs resourceCommitmentMs economyMs militaryMs "
        "skirmishDetectionMs engagementInferenceMs executionMs mapPresenceMs forwardEconomyMs participantAssemblyMs resultAndPairSocialMs "
        "pairEpisodeContextMs statisticsSchemaValidationMs directSharedPackingMs httpResponseJsonAndSendMs authenticatedWorkerRequestMs").split()
    result = {key: raw[key] for key in fields if type(raw.get(key)) in (int, float) and 0 <= raw[key] < float("inf")}
    for key in ("recordedEventsSubsteps", "statisticsSubsteps"):
        if key in raw:
            result[key] = _diagnostic_timings(raw[key], depth + 1)
    return result


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def zip_bundle(directory: Path) -> bytes:
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for path in sorted(p for p in directory.rglob("*") if p.is_file()):
            info = zipfile.ZipInfo(path.relative_to(directory).as_posix())
            info.date_time = (1980, 1, 1, 0, 0, 0)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o600 << 16
            archive.writestr(info, path.read_bytes())
    return output.getvalue()


def process_replay(file_name: str, replay_base64: str, *, timing_sink: dict[str, Any] | None = None) -> dict[str, Any]:
    """Existing worker processing; optionally report safe stage timings.

    Timings contain durations and byte counts only, never names, replay content,
    identifiers, chat, hashes, or statistics. Default worker output is unchanged.
    """
    total_started = time.perf_counter()
    def elapsed_ms(started: float) -> float:
        return round((time.perf_counter() - started) * 1000, 3)

    safe_name = Path(file_name).name
    if Path(safe_name).suffix.lower() not in {".aoe2record", ".mgz"}:
        raise ValueError("Only .aoe2record or .mgz recordings are accepted.")

    decode_started = time.perf_counter()
    try:
        replay_bytes = base64.b64decode(replay_base64, validate=True)
    except Exception as error:
        raise ValueError("replayBase64 is not valid base64.") from error

    if not replay_bytes or len(replay_bytes) > MAX_REPLAY_BYTES:
        raise ValueError("Replay must contain 1 byte to 32 MiB.")

    if timing_sink is not None:
        timing_sink["base64DecodeMs"] = elapsed_ms(decode_started)
        timing_sink["sourceBytes"] = len(replay_bytes)

    with tempfile.TemporaryDirectory(prefix="aof-upload-worker-") as temp:
        root = Path(temp)
        replay_path = root / safe_name
        bundle_dir = root / "canonical"
        io_started = time.perf_counter()
        replay_path.write_bytes(replay_bytes)
        recording_version.require_current(replay_path)
        if timing_sink is not None:
            timing_sink["sourceWriteMs"] = elapsed_ms(io_started)

        extract_started = time.perf_counter()
        parser_timings: dict[str, Any] | None = {} if timing_sink is not None else None
        adapter = build_payload(replay_path, bundle_dir, timing_sink=parser_timings)
        if timing_sink is not None:
            timing_sink["canonicalExtractionMs"] = elapsed_ms(extract_started)
            timing_sink["parserStages"] = parser_timings
        if not adapter["payload"]["body"]["bodyParseComplete"]:
            raise ValueError("Replay body extraction is incomplete.")

        # build_payload seals and validates the CanonicalReplay bundle once.
        # Do not repeat the full bundle validation before projection.
        projection_started = time.perf_counter()
        statistics = project_statistics(bundle_dir, validate=False)
        if timing_sink is not None:
            timing_sink["statisticsProjectionMs"] = elapsed_ms(projection_started)
        statistics_path = bundle_dir / "statistics.json"
        serialization_started = time.perf_counter()
        statistics_path.write_text(
            json.dumps(statistics, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )
        if timing_sink is not None:
            timing_sink["fullStatisticsJsonWriteMs"] = elapsed_ms(serialization_started)
            timing_sink["statisticsJsonBytes"] = statistics_path.stat().st_size

        extraction = json.loads((bundle_dir / "extraction-manifest.json").read_text(encoding="utf-8"))
        zip_started = time.perf_counter()
        bundle_bytes = zip_bundle(bundle_dir)
        if timing_sink is not None:
            timing_sink["canonicalBundleZipMs"] = elapsed_ms(zip_started)
            timing_sink["canonicalBundleBytes"] = len(bundle_bytes)

        from native_worker_transport import native_processor_revision

        envelope_started = time.perf_counter()
        result = {
            "processorRevision": native_processor_revision(),
            "sourceHash": adapter["sourceHash"],
            "sourceFileName": adapter["sourceFileName"],
            "parserName": adapter["parserName"],
            "parserVersion": adapter["parserVersion"],
            "adapterSchemaVersion": adapter["schemaVersion"],
            "canonicalSchemaVersion": statistics["source"]["canonicalSchemaVersion"],
            "extractionRunId": extraction["extractionRunId"],
            "sourcePlayers": adapter["sourcePlayers"],
            "replayMeta": adapter["payload"]["replay"],
            "warnings": adapter.get("warnings", []),
            "statistics": statistics,
            "canonicalBundleBase64": base64.b64encode(bundle_bytes).decode("ascii"),
            "canonicalBundleSha256": sha256_bytes(bundle_bytes),
            "canonicalBundleBytes": len(bundle_bytes),
        }
        if timing_sink is not None:
            timing_sink["workerEnvelopeMs"] = elapsed_ms(envelope_started)
            timing_sink["workerCoreMs"] = elapsed_ms(total_started)
        return result


class Handler(BaseHTTPRequestHandler):
    server_version = "AgeOfFriendsReplayWorker/1"

    def _json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        # Cloud Run sends at most 32 MiB in a plain response, and the grades of a very long Game are larger.
        packed = len(body) > 1024 * 1024 and "gzip" in self.headers.get("accept-encoding", "")
        if packed:
            body = gzip.compress(body, compresslevel=1, mtime=0)
        self.send_response(status)
        self.send_header("content-type", "application/json")
        if packed:
            self.send_header("content-encoding", "gzip")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._json(200, {"ok": True, "service": "aof-replay-worker"})
            return
        self._json(404, {"error": "not_found"})

    def do_POST(self) -> None:
        expected_token = os.environ.get("AOF_REPLAY_WORKER_AUTH_TOKEN")
        # A Cloud Run service can expose /process as well as /process-native-v1.
        # No hosted route may accidentally become anonymous if a secret is
        # absent during deployment. Local emulator behavior remains unchanged.
        if os.environ.get("K_SERVICE") and not expected_token:
            self._json(503, {"error": "worker_auth_not_configured"})
            return
        if expected_token:
            supplied = self.headers.get("authorization", "")
            if not hmac.compare_digest(supplied, "Bearer " + expected_token):
                self._json(401, {"error": "unauthorized"})
                return
        progression_route = self.path == "/social-e2e-progression-v1"
        if progression_route:
            project = os.environ.get("GCLOUD_PROJECT") or os.environ.get("GOOGLE_CLOUD_PROJECT") or ""
            if (os.environ.get("AOF_SOCIAL_E2E_ENDPOINT") != "1" or not expected_token or
                os.environ.get("FUNCTIONS_EMULATOR") != "true" or not project.startswith("demo-")):
                self._json(404, {"error":"not_found"})
                return
        hosted_grade_route = self.path == "/social-hosted-grade-v1"
        if hosted_grade_route:
            projects = [os.environ.get(k) for k in ("GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT") if os.environ.get(k)]
            if (os.environ.get("AOF_SOCIAL_HOSTED_GRADE_V1_ENDPOINT") != "1" or not expected_token or
                os.environ.get("AOF_EU_TEST_PROGRESSION") != "v1" or
                not projects or any(p != "age-of-friends-staging-eu" for p in projects) or
                os.environ.get("FUNCTION_REGION") != "europe-west1" or
                os.environ.get("FUNCTIONS_EMULATOR", "false") != "false" or
                any(os.environ.get(k) for k in ("FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST",
                    "FIREBASE_STORAGE_EMULATOR_HOST", "STORAGE_EMULATOR_HOST"))):
                self._json(404, {"error": "not_found"})
                return
        grade_route = self.path == "/social-grade-preview-v1"
        candidates_route = self.path == "/social-grade-candidates-preview-v1"
        if grade_route or candidates_route:
            project = os.environ.get("GCLOUD_PROJECT") or os.environ.get("GOOGLE_CLOUD_PROJECT") or ""
            if (os.environ.get("AOF_INT_C1_ENDPOINT") != "1" or not expected_token or
                (candidates_route and os.environ.get("AOF_INT_C2A_ENDPOINT") != "1") or
                not (project == "age-of-friends-staging" or
                    os.environ.get("FUNCTIONS_EMULATOR") == "true" and project.startswith("demo-"))):
                self._json(404, {"error": "not_found"})
                return
        social_route = self.path == "/social-evidence-v1a"
        if social_route and (os.environ.get("AOF_SOCIAL_EVIDENCE_V1A_ENDPOINT") != "1" or not expected_token):
            self._json(404, {"error": "not_found"})
            return
        native_route = self.path == "/process-native-v1"
        if native_route:
            # A separate API, NEVER the default legacy upload. Require both
            # explicit operator opt-in and an actual authentication secret.
            if os.environ.get("AOF_EXPERIMENTAL_NATIVE_REPLAY_ENDPOINT") != "1":
                self._json(404, {"error": "not_found"})
                return
            if not expected_token:
                self._json(503, {"error": "native_auth_not_configured"})
                return
        elif not social_route and not grade_route and not candidates_route and not progression_route and not hosted_grade_route and self.path != "/process":
            self._json(404, {"error": "not_found"})
            return

        # A trusted upstream supplies an opaque per-attempt UUID only after its
        # own admission. It never affects evidence identity, claims or output.
        supplied_trace = self.headers.get("X-AoF-Upload-Trace-Id") if native_route else None
        if supplied_trace is not None and DIAGNOSTIC_UUID.fullmatch(supplied_trace) is None:
            self._json(400, {"error": "invalid_diagnostic_trace"})
            return
        diagnostic_trace_id = supplied_trace if native_route and _diagnostic_scope() else None
        worker_request_started = time.perf_counter()
        trace: dict[str, Any] | None = None

        def diagnostic_failure(code: str) -> None:
            if diagnostic_trace_id:
                timings = trace if trace is not None else {}
                timings["authenticatedWorkerRequestMs"] = round((time.perf_counter() - worker_request_started) * 1000, 3)
                try:
                    print(json.dumps({"event": "AOF_WORKER_PERFORMANCE_V1", "diagnosticTraceId": diagnostic_trace_id,
                        "status": "FAILED", "failureCode": code, "route": "/process-native-v1",
                        "timings": _diagnostic_timings(timings)}, sort_keys=True), flush=True)
                except Exception:
                    pass  # Diagnostic output must not change the HTTP outcome.

        try:
            length = int(self.headers.get("content-length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_REQUEST_BYTES:
            self._json(413, {"error": "request_too_large"})
            diagnostic_failure("REQUEST_SIZE_REJECTED")
            return

        try:
            request = json.loads(self.rfile.read(length))
            trace: dict[str, Any] | None = {} if os.environ.get("AOF_REPLAY_WORKER_PERF_TRACE") == "1" else None
            if progression_route or hosted_grade_route:
                from int_c2b_progression import process_progression
                result = process_progression(request)
            elif candidates_route:
                from int_c2a_preview import process_candidates_preview
                result = process_candidates_preview(request)
            elif grade_route:
                from int_c1_preview import process_preview
                result = process_preview(request)
            elif social_route:
                from social_evidence_v1a import project_social_evidence
                result = project_social_evidence(statistics=request.get("statistics"),
                    league_context=request.get("leagueContext"), offset=request.get("offset", 0))
            elif native_route:
                from native_worker_transport import process_native_replay
                result = process_native_replay(
                    str(request.get("fileName") or ""), str(request.get("replayBase64") or ""),
                    timing_sink=trace,
                )
            else:
                result = process_replay(
                    str(request.get("fileName") or ""), str(request.get("replayBase64") or ""),
                    timing_sink=trace,
                )
            response_started = time.perf_counter()
            self._json(200, result)
            if trace is not None:
                trace["httpResponseJsonAndSendMs"] = round((time.perf_counter() - response_started) * 1000, 3)
                if "workerCoreMs" in trace:
                    trace["observedWorkerRequestMs"] = round(
                        trace["workerCoreMs"] + trace["httpResponseJsonAndSendMs"], 3
                    )
                record = {"event": "AOF_WORKER_PERFORMANCE_V1", "timings": trace}
                if diagnostic_trace_id:
                    trace["authenticatedWorkerRequestMs"] = round((time.perf_counter() - worker_request_started) * 1000, 3)
                    record.update(diagnosticTraceId=diagnostic_trace_id, status="SUCCEEDED", route="/process-native-v1", timings=_diagnostic_timings(trace))
                if diagnostic_trace_id:
                    try:
                        print(json.dumps(record, ensure_ascii=True, sort_keys=True), flush=True)
                    except Exception:
                        pass
                else:
                    print(json.dumps(record, ensure_ascii=True, sort_keys=True), flush=True)
        except recording_version.UnsupportedGameSettings:
            self._json(422, {"code": "UNSUPPORTED_GAME_SETTINGS"})
            diagnostic_failure("UNSUPPORTED_GAME_SETTINGS")
        except recording_version.UnsupportedRecordingVersion:
            self._json(422, {"code": "UNSUPPORTED_RECORDING_VERSION"})
            diagnostic_failure("UNSUPPORTED_RECORDING_VERSION")
        except (ValueError, RuntimeError, FileExistsError) as error:
            self._json(400, {"error": "replay_rejected", "message": str(error)})
            diagnostic_failure("REPLAY_REJECTED")
        except Exception:
            self._json(500, {"error": "worker_failed", "message": "Replay processing failed."})
            diagnostic_failure("WORKER_FAILED")

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("AOF_REPLAY_WORKER_LOG") == "1":
            super().log_message(format, *args)


def main() -> None:
    host = os.environ.get("AOF_REPLAY_WORKER_BIND", "127.0.0.1")
    port = int(os.environ.get("PORT", os.environ.get("AOF_REPLAY_WORKER_PORT", "8090")))
    server = ThreadingHTTPServer((host, port), Handler)
    print(f"Age of Friends replay worker listening on http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
