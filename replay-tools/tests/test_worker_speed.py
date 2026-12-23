"""Release boundary checks against current and synthetic inputs."""
import ast
import base64
import io
import json
from pathlib import Path
import struct
import sys
import unittest
import zlib
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
from helpers.recordings import lowelo
import canonical_stream
from canonical_io import strict_decoder
from upload_worker import Handler


class ReleaseTests(unittest.TestCase):
    def test_worker_does_not_import_unfingerprinted_helpers(self):
        names = {p.stem for p in (TOOLS / "helpers").glob("*.py")} | {"helpers"}
        for path in TOOLS.glob("*.py"):
            for node in ast.walk(ast.parse(path.read_bytes())):
                if isinstance(node, ast.Import):
                    imports = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom):
                    imports = [node.module or ""]
                else:
                    continue
                for name in imports:
                    self.assertNotIn(name.split(".")[0], names, path.name)

    def test_unsupported_build_and_save_held_on_both_routes(self):
        source = lowelo() / "1v1_arena_elo900.aoe2record"
        original = source.read_bytes()
        length, = struct.unpack_from("<I", original)
        header = zlib.decompress(original[8:length], -15)
        self.assertEqual(struct.unpack_from("<f", header, 8), (-1.0,))
        self.assertEqual(struct.unpack_from("<I", header, 16), (188329,))
        for offset, value in ((16, 188330), (12, 69 * 65536)):
            mutated = bytearray(header)
            struct.pack_into("<I", mutated, offset, value)
            packed = zlib.compress(mutated, wbits=-15)
            sample = struct.pack("<I", len(packed) + 8) + original[4:8] + packed + original[length:]
            for route in ("/process", "/process-native-v1"):
                with self.subTest(offset=offset, route=route):
                    self.assertEqual(self.request(route, sample),
                                     [(422, {"code": "UNSUPPORTED_RECORDING_VERSION"})])
                    self.assertEqual(self.request(route, sample[:16])[0][0], 400)
        self.assertEqual(source.read_bytes(), original)

    def test_unrecognized_edition_requires_intact_version_fields_and_body(self):
        # Synthetic version-boundary tests only. Never feed these to qualification.
        data = (lowelo() / "1v1_arena_elo900.aoe2record").read_bytes()
        length, = struct.unpack_from("<I", data)
        header = zlib.decompress(data[8:length], -15)

        def sample(label, fields=header[8:], body=data[length:]):
            encoder = zlib.compressobj(wbits=-15)
            packed = encoder.compress(label + fields) + encoder.flush()
            return struct.pack("<I", len(packed) + 8) + data[4:8] + packed + body

        for route in ("/process", "/process-native-v1"):
            for label in (b"VER 9.G\x00", b"VER 10.\x00"):
                self.assertEqual(self.request(route, sample(label)),
                                 [(422, {"code": "UNSUPPORTED_RECORDING_VERSION"})])
                for corrupt in (sample(label, body=b""), sample(label, fields=header[8:12]),
                                sample(label, fields=bytes(24)), sample(b"garbage\x00")):
                    self.assertEqual(self.request(route, corrupt)[0][0], 400)

    @staticmethod
    def request(route, data):
        body = json.dumps({"fileName": "input.aoe2record",
                           "replayBase64": base64.b64encode(data).decode()}).encode()
        handler = Handler.__new__(Handler)
        handler.path = route
        handler.headers = {"authorization": "Bearer test", "content-length": str(len(body))}
        handler.rfile = io.BytesIO(body)
        replies = []
        handler._json = lambda status, result: replies.append((status, result))
        with patch.dict("os.environ", {"AOF_REPLAY_WORKER_AUTH_TOKEN": "test",
                                       "AOF_EXPERIMENTAL_NATIVE_REPLAY_ENDPOINT": "1"}, clear=True):
            handler.do_POST()
        return replies

    def test_native_framing_keeps_offsets_and_unframed_tails(self):
        data = struct.pack("<IIIffI", 2, 14, 3, 3.0, 4.0, 15)
        for suffix in (b"", bytes(32), struct.pack("<III", 2, 2, 0), b"x" * 9):
            for i in range(len(data) + 1):
                block = b"abc" + data[:i] + suffix
                def read(decoder):
                    stream = io.BytesIO(block)
                    stream.seek(3)
                    return list(decoder(stream, len(block)))
                self.assertEqual(read(canonical_stream.native_frames), read(canonical_stream.frames))

    def test_strict_decoder_reuse(self):
        decoder = strict_decoder()
        for row in ('{"key":1,"key":2}', 'NaN', 'Infinity', '-Infinity', '[] []'):
            with self.assertRaises(ValueError):
                decoder.decode(row)
            self.assertEqual(decoder.decode('{"key":3}'), {"key": 3})
