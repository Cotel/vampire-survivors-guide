import { defineConfig } from "@playwright/test";

/**
 * Apart from `pnpm test:cloudflare`: this test starts and stops a server of its
 * own, and two at once would share Vite's cache.
 */
export default defineConfig({
  reporter: "list",
  testDir: "./e2e/cloudflare",
  testMatch: "restart.spec.ts",
  // Three starts, each of up to half a minute on a busy computer.
  timeout: 300_000,
  workers: 1,
});
