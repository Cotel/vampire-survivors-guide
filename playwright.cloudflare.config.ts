import { mkdirSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

import { SESSION_SECRET } from "./e2e/cloudflare/session.ts";

const baseURL = "http://localhost:8788";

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
  // The first write of a new install can take half a minute.
  timeout: 90_000,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command:
      "env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID alchemy dev --no-input --env-file /dev/null --stage e2e",
    env: {
      APP_ORIGIN: baseURL,
      HOME: home,
      SESSION_SECRET,
      STEAM_WEB_API_KEY: "never used",
    },
    gracefulShutdown: { signal: "SIGINT", timeout: 15_000 },
    reuseExistingServer: false,
    timeout: 180_000,
    // The web answers before the server does: this is a 503 until both are up.
    url: `${baseURL}/api/session`,
  },
  workers: 2,
});
