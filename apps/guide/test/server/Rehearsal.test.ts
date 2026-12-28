import { assert, describe, it } from "@effect/vitest";
import { Exit } from "effect";

import { rehearse, rehearseSessions } from "../../src/server/Rehearsal.ts";

describe(rehearse, () => {
  it("reaches the end without waiting for anything, and lets nobody in", () => {
    assert.deepStrictEqual(rehearse(), Exit.succeed(401));
  });
});

describe(rehearseSessions, () => {
  it("asks Better Auth without a database", async () => {
    assert.isTrue(await rehearseSessions());
  });
});
