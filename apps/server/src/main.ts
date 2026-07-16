import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { buildServer } from "./app.js";
import { parseServerEnv } from "./env.js";

export async function startServer(): Promise<void> {
  const localEnv = resolve(import.meta.dirname, "../../../.env");
  if (existsSync(localEnv)) {
    process.loadEnvFile(localEnv);
  }
  const env = parseServerEnv(process.env);
  const server = buildServer();

  const close = async (signal: NodeJS.Signals): Promise<void> => {
    server.log.info({ signal }, "shutting down");
    await server.close();
  };

  process.once("SIGINT", () => void close("SIGINT"));
  process.once("SIGTERM", () => void close("SIGTERM"));

  await server.listen({ host: env.host, port: env.port });
}

const entryUrl = process.argv[1] ? pathToFileURL(process.argv[1]).href : undefined;
if (entryUrl === import.meta.url) {
  startServer().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
