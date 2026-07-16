import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "./app.js";
import { parseServerEnv } from "./env.js";

let server: FastifyInstance | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe("server scaffold", () => {
  it("responds from the health endpoint", async () => {
    server = buildServer();
    const response = await server.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", service: "ufffd-renderer-spike" });
  });

  it("rejects an invalid port", () => {
    expect(() => parseServerEnv({ PORT: "70000" })).toThrow(/PORT/);
  });
});
