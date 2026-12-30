import { assert, describe, it } from "@effect/vitest";

import { devConfig } from "../../tools/devConfig.ts";

describe("pnpm dev configuration", () => {
  it("keeps practice separate even when Steam credentials exist", () => {
    const practice = devConfig({ STEAM_WEB_API_KEY: "unused" });
    const steam = devConfig({ GUIDE_MODE: "steam" });

    assert.equal(practice.mode, "test");
    assert.equal(practice.stack, "practice.run.ts");
    assert.equal(steam.stack, "alchemy.run.ts");
    assert.notEqual(practice.stage, steam.stage);
    assert.throws(() => {
      devConfig({ GUIDE_MODE: "stema" });
    });
  });

  it("uses the chosen loopback port and preserves the exact HTTPS origin", () => {
    const local = devConfig({ WEB_PORT: "8931" });
    const lan = devConfig({ APP_ORIGIN: "https://guide.lan:9443" });

    assert.equal(local.origin.origin, "http://localhost:8931");
    assert.equal(lan.origin.origin, "https://guide.lan:9443");
    assert.equal(lan.local, "http://localhost:8788");
  });

  it("rejects insecure LAN, ambiguous and mismatched origins", () => {
    for (const origin of [
      "http://guide.lan:9443",
      "http://localhost:8931",
      "https://guide.lan:8788",
      "https://guide.lan/",
      "https://guide.lan/path",
      "https://guide.lan?query",
      "https://user@guide.lan",
    ]) {
      assert.throws(() => {
        devConfig({ APP_ORIGIN: origin });
      });
    }
  });
});
