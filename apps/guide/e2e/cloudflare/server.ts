import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { expect } from "@playwright/test";

import { SESSION_SECRET } from "./session.ts";

const START_LIMIT = 120_000;
const STOP_LIMIT = 20_000;

/** `SIGINT` closes it as Ctrl+C does; `SIGKILL` gives it no time to save. */
type Stop = "SIGINT" | "SIGKILL";

export interface Server {
  readonly origin: string;
  readonly stop: (signal: Stop) => Promise<void>;
}

/** Where a server of its own lives, for as long as one test takes. */
export interface Place {
  readonly directory: string;
  readonly port: number;
}

const freePort = async (): Promise<number> => {
  const probe = createServer().listen(0);
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  await once(probe, "close");

  if (address === null || typeof address === "string") {
    throw new Error("The system gave no port");
  }

  return address.port;
};

export const makePlace = async (): Promise<Place> => ({
  directory: await mkdtemp(path.join(tmpdir(), "guide-restart-")),
  port: await freePort(),
});

export const removePlace = async ({ directory }: Place): Promise<void> => {
  await rm(directory, { force: true, recursive: true });
};

/** The status of the session route, or `null` while nobody listens. */
export const statusOf = async (origin: string): Promise<number | null> => {
  try {
    const response = await fetch(`${origin}/api/session`);
    await response.body?.cancel();

    return response.status;
  } catch {
    return null;
  }
};

/** A process and everything it started, even in groups of their own. */
const treeOf = (root: number): readonly number[] => {
  const processes = execFileSync("ps", ["-A", "-o", "pid=,ppid="], {
    encoding: "utf-8",
  })
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/u).map(Number));
  const withChildren = (parent: number): readonly number[] => [
    parent,
    ...processes
      .filter(([, ppid]) => ppid === parent)
      .flatMap(([pid]) => (pid === undefined ? [] : withChildren(pid))),
  ];

  return withChildren(root);
};

const killAll = (pids: readonly number[]) => {
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
};

/** Starting twice in the same place is restarting: the storage is the same. */
export const startServer = async ({
  directory,
  port,
}: Place): Promise<Server> => {
  const origin = `http://localhost:${port}`;
  const home = path.join(directory, "home");
  await mkdir(home, { recursive: true });

  // An empty home and no account: nothing can be deployed.
  const {
    CLOUDFLARE_ACCOUNT_ID: _account,
    CLOUDFLARE_API_TOKEN: _token,
    ...inherited
  } = process.env;
  const child = spawn(
    path.resolve("node_modules/.bin/alchemy"),
    [
      "dev",
      "e2e/cloudflare/alchemy.run.ts",
      "--no-input",
      "--env-file",
      "/dev/null",
      "--stage",
      "restart",
    ],
    {
      env: {
        ...inherited,
        ALCHEMY_DIR: path.join(directory, "storage"),
        APP_ORIGIN: origin,
        HOME: home,
        SESSION_SECRET,
        STEAM_WEB_API_KEY: "never used",
        WEB_PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  let output = "";
  const keep = (chunk: Buffer) => {
    output = `${output}${chunk.toString()}`.slice(-4000);
  };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);

  const tree = () => (child.pid === undefined ? [] : treeOf(child.pid));
  const isRunning = () => child.exitCode === null && child.signalCode === null;
  /** On failure, nothing stays running and the server's own words are shown. */
  const waitFor = async (
    status: number | null,
    timeout: number,
    check?: () => void
  ) => {
    try {
      await expect
        .poll(
          async () => {
            check?.();

            return await statusOf(origin);
          },
          { timeout }
        )
        .toBe(status);
    } catch (error) {
      killAll(tree());
      throw new Error(`Waiting for ${status}, the server said:\n${output}`, {
        cause: error,
      });
    }
  };
  const stop = async (signal: Stop) => {
    const pids = tree();

    if (isRunning()) {
      const exited = once(child, "exit");

      if (signal === "SIGKILL") {
        killAll(pids);
      } else {
        child.kill(signal);
      }

      await Promise.race([exited, sleep(STOP_LIMIT)]);
    }

    // Nothing it started may outlive it, or the next start would not be one.
    killAll(pids);
    await waitFor(null, STOP_LIMIT);
  };

  // The web answers before the Api does: 503 until both are up.
  await waitFor(401, START_LIMIT, () => {
    if (!isRunning()) {
      throw new Error("The server closed by itself");
    }
  });

  return { origin, stop };
};
