import { mkdirSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

import { origin, SESSION_SECRET, webPort } from "./e2e/cloudflare/session.ts";

/** An empty home: Alchemy finds no Cloudflare account, so nothing is deployed. */
const home = path.resolve("node_modules/.cache/cloudflare-e2e");
mkdirSync(home, { recursive: true });

/** The web and the server on Cloudflare's own runtime, on this computer. */
export default defineConfig({
  expect: { timeout: 30_000 },
  fullyParallel: true,
  projects: [{ name: "cloudflare", use: { ...devices["Desktop Chrome"] } }],
  reporter: "list",
  testDir: "./e2e/cloudflare",
  // It starts its own server: `pnpm test:restart`.
  testIgnore: "restart.spec.ts",
  // The first write of a new install can take half a minute.
  timeout: 90_000,
  use: { baseURL: origin, trace: "retain-on-failure" },
  webServer: {
    command:
      "env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID alchemy dev e2e/cloudflare/alchemy.run.ts --no-input --env-file /dev/null --stage e2e",
    env: {
      APP_ORIGIN: origin,
      HOME: home,
      SESSION_SECRET,
      STEAM_WEB_API_KEY: "never used",
      WEB_PORT: webPort,
    },
    gracefulShutdown: { signal: "SIGINT", timeout: 15_000 },
    reuseExistingServer: false,
    timeout: 180_000,
    // The web answers before the server does: this is a 503 until both are up.
    url: `${origin}/api/session`,
  },
  workers: 2,
});
