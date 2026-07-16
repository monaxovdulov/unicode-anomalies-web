import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupDirectories, makeTestConfig } from "./test-helpers.js";
import { assertStorageLayout, createDeploymentPaths, isPathInside, resolveArtifact } from "./paths.js";

afterEach(cleanupDirectories);

describe("deployment paths", () => {
  it("recognizes only real child paths", () => {
    expect(isPathInside("/data/artifacts", "/data/artifacts/build")).toBe(true);
    expect(isPathInside("/data/artifacts", "/data/artifacts-other/build")).toBe(false);
    expect(isPathInside("/data/artifacts", "/data/escape")).toBe(false);
  });

  it("accepts an existing writable layout", async () => {
    const config = await makeTestConfig();
    await expect(assertStorageLayout(createDeploymentPaths(config))).resolves.toBeUndefined();
  });

  it("rejects a missing shared root instead of creating it", async () => {
    const config = await makeTestConfig();
    const missingConfig = { ...config, dataRoot: path.join(config.projectRoot, "missing-data") };
    await expect(assertStorageLayout(createDeploymentPaths(missingConfig))).rejects.toThrow(/не найден/i);
  });

  it("resolves an artifact with index.html", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const artifact = path.join(paths.artifacts, "b12345678");
    await mkdir(artifact);
    await writeFile(path.join(artifact, "index.html"), "ok");
    await expect(resolveArtifact(paths, "b12345678")).resolves.toBe(artifact);
  });

  it("rejects an artifact symlink outside the shared artifact root", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const outside = path.join(config.projectRoot, "outside");
    await mkdir(outside);
    await writeFile(path.join(outside, "index.html"), "unsafe");
    await symlink(outside, path.join(paths.artifacts, "b12345678"), "dir");
    await expect(resolveArtifact(paths, "b12345678")).rejects.toThrow(/предел/i);
  });

  it("rejects an artifact without index.html", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await mkdir(path.join(paths.artifacts, "b12345678"));
    await expect(resolveArtifact(paths, "b12345678")).rejects.toThrow(/index\.html/i);
  });
});
