import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";

import { devConfig } from "./devConfig.ts";
import { serveLan } from "./lan.ts";

if (existsSync(".env")) {
  loadEnvFile();
}

const { local, mode, origin, port, stage } = devConfig(process.env);
const directory = path.resolve(".alchemy", stage);
const home = path.join(directory, "home");
mkdirSync(home, { recursive: true, mode: 0o700 });

const sessionSecret = () => {
  if (mode === "steam") {
    const secret = process.env.SESSION_SECRET;
    if (
      secret === undefined ||
      secret.length < 32 ||
      (process.env.STEAM_WEB_API_KEY ?? "").trim() === ""
    ) {
      throw new Error(
        "Steam needs SESSION_SECRET (32+ characters) and STEAM_WEB_API_KEY"
      );
    }

    return secret;
  }

  const file = path.join(directory, ".env.session");
  if (!existsSync(file)) {
    writeFileSync(file, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  }

  return readFileSync(file, "utf-8");
};

const secret = sessionSecret();
const lan =
  origin.protocol === "https:" ? await serveLan(origin, local) : undefined;
const child = spawn(
  "alchemy",
  ["dev", "--no-input", "--env-file", "/dev/null", "--stage", stage],
  {
    env: {
      PATH: process.env.PATH,
      HOME: home,
      ALCHEMY_DIR: directory,
      APP_ORIGIN: origin.origin,
      SESSION_SECRET: secret,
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
