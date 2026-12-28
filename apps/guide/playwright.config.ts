import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined;
const port = Number(process.env.E2E_PORT ?? 4173);
const apiPort = Number(process.env.API_PORT ?? port + 1);
const baseURL = `http://localhost:${port}`;

/** An empty home: Alchemy finds no Cloudflare account, so nothing is deployed. */
const home = path.resolve("node_modules/.cache/cloudflare-e2e");
mkdirSync(home, { recursive: true });

/** Away from the project's disk: every write of the server waits for it. */
const state = path.join(tmpdir(), `guide-browser-${apiPort}`);

export default defineConfig({
  forbidOnly: isCI,
  fullyParallel: true,
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
    { name: "móvil", use: { ...devices["Pixel 7"] } },
  ],
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  testDir: "./e2e",
  // Those need the Cloudflare runtime: `pnpm test:cloudflare`.
  testIgnore: "cloudflare/**",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: [
    {
      command:
        'rm -rf "$ALCHEMY_DIR" && env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID alchemy dev e2e/cloudflare/alchemy.run.ts --no-input --env-file /dev/null --stage browser',
      env: {
        ALCHEMY_DIR: state,
        APP_ORIGIN: baseURL,
        HOME: home,
        STEAM_WEB_API_KEY: "never used",
        WEB_PORT: String(apiPort),
      },
      gracefulShutdown: { signal: "SIGINT", timeout: 15_000 },
      reuseExistingServer: false,
      timeout: 180_000,
      // The web answers before the server does: this is a 503 until both are up.
      url: `http://localhost:${apiPort}/api/session`,
    },
    // The built web, as players get it, with the server above behind it.
    {
      command: `pnpm build && pnpm exec vite preview --host localhost --port ${port} --strictPort`,
      env: { API_PORT: String(apiPort) },
      reuseExistingServer: false,
      url: baseURL,
    },
  ],
});
