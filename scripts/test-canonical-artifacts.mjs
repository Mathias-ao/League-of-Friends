import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import test from "node:test";
import { readCanonicalStore } from "./lib/canonical-artifacts.mjs";

test("canonical consumer reads and verifies later chunks before filtering", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "aof-chunks-"));
  try {
    const chunks = [];
    for (let i = 0; i < 2; i++) {
      const data = gzipSync(JSON.stringify({ operationOrdinal: i, keep: i === 1 }) + "\n");
      const uri = `chunk-${i}.jsonl.gz`;
      await writeFile(path.join(directory, uri), data);
      chunks.push({ uri, sha256: createHash("sha256").update(data).digest("hex"),
        byteLength: data.length, encoding: "jsonl_gzip", recordCount: 1, firstOrdinal: i, lastOrdinal: i });
    }
    const store = { recordCount: 2, chunks };
    assert.deepEqual(await readCanonicalStore(directory, store, value => value.keep), [{ operationOrdinal: 1, keep: true }]);
    await writeFile(path.join(directory, chunks[1].uri), "corruption");
    await assert.rejects(readCanonicalStore(directory, store), /artifact/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
