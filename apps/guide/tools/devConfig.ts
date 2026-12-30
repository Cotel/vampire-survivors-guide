export const devConfig = (env: NodeJS.ProcessEnv) => {
  const mode = env.GUIDE_MODE ?? "test";
  if (mode !== "test" && mode !== "steam") {
    throw new Error("GUIDE_MODE must be test or steam");
  }

  const port = env.WEB_PORT ?? "8788";
  if (!/^[1-9]\d{0,4}$/u.test(port) || Number(port) > 65_535) {
    throw new Error("WEB_PORT must be a port between 1 and 65535");
  }

  const local = `http://localhost:${port}`;
  const origin = new URL(env.APP_ORIGIN ?? local);
  if (
    origin.origin !== (env.APP_ORIGIN ?? local) ||
    (origin.origin !== local && origin.protocol !== "https:")
  ) {
    throw new Error(`APP_ORIGIN must be ${local} or an exact HTTPS origin`);
  }

  if (origin.protocol === "https:" && (origin.port || "443") === port) {
    throw new Error("Choose different ports for HTTPS and WEB_PORT");
  }

  const { stack, stage } =
    mode === "test"
      ? { stack: "practice.run.ts", stage: "practice" }
      : { stack: "alchemy.run.ts", stage: "steam" };
  return { local, mode, origin, port, stack, stage };
};
