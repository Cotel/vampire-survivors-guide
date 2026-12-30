import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";

import { devConfig } from "./devConfig.ts";
import { serveLan } from "./lan.ts";

if (existsSync(".env")) {
  loadEnvFile();
}

const { local, mode, origin, port, stack, stage } = devConfig(process.env);
const directory = path.resolve(".alchemy", stage);
const home = path.join(directory, "home");
mkdirSync(home, { recursive: true, mode: 0o700 });

if (mode === "steam" && (process.env.STEAM_WEB_API_KEY ?? "").trim() === "") {
  throw new Error("Steam needs STEAM_WEB_API_KEY");
}

const lan =
  origin.protocol === "https:" ? await serveLan(origin, local) : undefined;
const child = spawn(
  "alchemy",
  ["dev", stack, "--no-input", "--env-file", "/dev/null", "--stage", stage],
  {
    env: {
      PATH: process.env.PATH,
      HOME: home,
      ALCHEMY_DIR: directory,
      APP_ORIGIN: origin.origin,
      STEAM_WEB_API_KEY:
        mode === "steam" ? process.env.STEAM_WEB_API_KEY : undefined,
      WEB_PORT: port,
    },
    stdio: "inherit",
  }
);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    child.kill(signal);
  });
}

console.log(`Guide (${mode}): ${origin.origin}`);
child.on("exit", (code) => {
  lan?.close();
  process.exitCode = code ?? 1;
});
