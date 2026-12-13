import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getTask, runTask } from "./pending-tasks";

describe("pending tasks", () => {
  it("is busy while running, then idle", async () => {
    let finish!: () => void;
    const p = runTask("t1", () => new Promise<void>((r) => (finish = r)));
    assert.equal(getTask("t1").busy, true);
    finish();
    await p;
    assert.deepEqual(getTask("t1"), { busy: false, error: null });
  });

  it("keeps the error the work returns or throws", async () => {
    await runTask("t2", async () => "Couldn't load");
    assert.equal(getTask("t2").error, "Couldn't load");
    await runTask("t2", async () => { throw new Error("boom"); });
    assert.equal(getTask("t2").error, "boom");
  });

  it("ignores a second run while one is going", async () => {
    let calls = 0;
    let finish!: () => void;
    const first = runTask("t3", () => { calls++; return new Promise<void>((r) => (finish = r)); });
    await runTask("t3", async () => { calls++; });
    finish();
    await first;
    assert.equal(calls, 1);
  });
});
