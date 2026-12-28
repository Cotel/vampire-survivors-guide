import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Only for the browser tests. Under `alchemy dev` the Gateway Worker answers.
  preview: {
    proxy: {
      "/api": {
        target: `http://localhost:${process.env.API_PORT ?? 8788}`,
        ws: true,
      },
    },
  },
  test: {
    // The planner tests take under a second alone, but this machine is often busy.
    testTimeout: 20_000,
    include: ["{src,data,test}/**/*.test.{ts,tsx}"],
  },
  worker: { format: "es" },
});
