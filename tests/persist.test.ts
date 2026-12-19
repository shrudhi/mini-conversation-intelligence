import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "fs/promises";
import { after, before, describe, it } from "node:test";
import path from "path";
import { readJson, setDataDirForTests, usingBlobStore, writeJson } from "../lib/persist";

describe("local persistence", { concurrency: 1 }, () => {
  let dataDir = "";

  before(async () => {
    dataDir = await mkdtemp(path.join(process.cwd(), "data", ".test-store-"));
    setDataDirForTests(dataDir);
  });

  after(async () => {
    setDataDirForTests(null);
    await rm(dataDir, { recursive: true, force: true });
  });

  it("keeps tests on the isolated disk store", () => {
    assert.equal(usingBlobStore(), false);
  });

  it("round-trips JSON through the local data directory", async () => {
    await writeJson("sessions.json", [{ id: "s1" }]);
    const stored = await readJson<Array<{ id: string }>>("sessions.json", []);
    assert.deepEqual(stored, [{ id: "s1" }]);
    const raw = await readFile(path.join(dataDir, "sessions.json"), "utf8");
    assert.match(raw, /"id": "s1"/);
  });
});
