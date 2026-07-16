import Fastify, { type FastifyInstance } from "fastify";

export function buildServer(): FastifyInstance {
  const server = Fastify({
    logger: process.env.NODE_ENV !== "test"
  });

  server.get("/health", async () => ({
    status: "ok" as const,
    service: "ufffd-renderer-spike" as const
  }));

  return server;
}
