import { describe, expect, it } from "vitest";
import { createBuildId, isBuildId } from "./build-id.js";

describe("build ids", () => {
  it("combines UTC time with the short Git SHA", () => {
    expect(createBuildId(new Date("2026-07-16T21:30:00.000Z"), "e4ac85c36e2eb9ed")).toBe(
      "b20260716213000e4ac85c"
    );
  });

  it.each([
    "b20260716213000e4ac85c",
    "b12345678",
    `b${"a".repeat(32)}`
  ])("accepts router-compatible id %s", (value) => {
    expect(isBuildId(value)).toBe(true);
  });

  it.each([
    "",
    "bshort",
    `b${"a".repeat(33)}`,
    "b2026/escape",
    "b2026..escape",
    " B20260716213000E4AC85C ",
    "x20260716213000e4ac85c"
  ])("rejects unsafe id %s", (value) => {
    expect(isBuildId(value)).toBe(false);
  });
});
