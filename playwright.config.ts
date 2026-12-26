import { defineConfig, devices } from "@playwright/test";

const isCI = process.env.CI !== undefined;
const port = Number(process.env.E2E_PORT ?? 4173);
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
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    reuseExistingServer: false,
    url: baseURL,
  },
});
