export type ServerEnv = {
  readonly host: string;
  readonly port: number;
  readonly nodeEnv: "development" | "test" | "production";
};

export function parseServerEnv(source: NodeJS.ProcessEnv): ServerEnv {
  const rawPort = source.PORT ?? "3001";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535; received ${rawPort}`);
  }

  const rawNodeEnv = source.NODE_ENV ?? "development";
  if (rawNodeEnv !== "development" && rawNodeEnv !== "test" && rawNodeEnv !== "production") {
    throw new Error(`NODE_ENV must be development, test, or production; received ${rawNodeEnv}`);
  }

  return Object.freeze({
    host: source.HOST?.trim() || "127.0.0.1",
    port,
    nodeEnv: rawNodeEnv
  });
}
