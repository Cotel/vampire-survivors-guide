import { assert, describe, it } from "@effect/vitest";
import { Exit } from "effect";

import { rehearse } from "./Rehearsal.ts";

describe(rehearse, () => {
  it("reaches the end without waiting for anything, and lets nobody in", () => {
    assert.deepStrictEqual(rehearse(), Exit.succeed(401));
  });
});
