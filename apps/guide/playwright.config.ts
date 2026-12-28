import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined;
const port = Number(process.env.E2E_PORT ?? 4173);
const apiPort = Number(process.env.API_PORT ?? port + 1);
const baseURL = `http://127.0.0.1:${port}`;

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
      command: "node test/server/local.ts",
      env: { PORT: String(apiPort) },
      port: apiPort,
      reuseExistingServer: false,
    },
    {
      command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${port} --strictPort`,
      env: { API_PORT: String(apiPort) },
      reuseExistingServer: false,
      url: baseURL,
    },
  ],
});
