import { describe, expect, it } from "vitest";

import type { Progress } from "#contracts";
import * as Selection from "#ui/features/profile/utils/selection.ts";

const setup: Progress.Setup = {
  dlcs: ["moonspell", "foscari"],
  gameVersion: "1.0",
  platform: "steam",
};

describe("saved DLC selection", () => {
  it("recognizes the live update even if the answer was lost", () => {
    expect(Selection.isSavedAs(setup, ["foscari", "moonspell"])).toBeTruthy();
  });

  it("keeps a different choice available for retry", () => {
    expect(Selection.isSavedAs(setup, ["moonspell"])).toBeFalsy();
  });

  it("distinguishes a new profile from a saved base game", () => {
    expect(Selection.isSavedAs(null, [])).toBeFalsy();
    expect(Selection.isSavedAs({ ...setup, dlcs: [] }, [])).toBeTruthy();
  });
});
