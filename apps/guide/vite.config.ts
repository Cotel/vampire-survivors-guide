import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const localServer = `http://127.0.0.1:${process.env.API_PORT ?? 8787}`;

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // The local server: `node test/server/local.ts`. `vite preview` uses it too.
  // Under `alchemy dev` the Gateway Worker answers instead.
  server:
    mode === "cloudflare"
      ? {}
      : { proxy: { "/api": { target: localServer, ws: true } } },
  test: {
    // The planner tests take under a second alone, but this machine is often busy.
    testTimeout: 20_000,
    include: ["{src,data,test}/**/*.test.{ts,tsx}"],
  },
  worker: { format: "es" },
}));
