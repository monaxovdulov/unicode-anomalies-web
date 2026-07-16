import { mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { switchLive } from "./artifacts.js";
import { createDeploymentPaths } from "./paths.js";
import { rollbackApplication } from "./rollback-workflow.js";
import { cleanupDirectories, makeTestConfig } from "./test-helpers.js";

afterEach(cleanupDirectories);

describe("production rollback workflow", () => {
  it("switches production to an existing artifact", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const first = await createArtifact(paths.artifacts, "b12345678");
    const second = await createArtifact(paths.artifacts, "b87654321");
    await switchLive(paths, config.slug, first, 101);
    const result = await rollbackApplication(config, "b87654321", { pid: 101 }, {
      smoke: async () => undefined
    });
    expect(result.previousBuildId).toBe("b12345678");
    expect(await realpath(path.join(paths.live, config.slug))).toBe(await realpath(second));
  });

  it("restores the current version when the selected artifact fails its check", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const first = await createArtifact(paths.artifacts, "b12345678");
    await createArtifact(paths.artifacts, "b87654321");
    await switchLive(paths, config.slug, first, 101);
    await expect(rollbackApplication(config, "b87654321", { pid: 101 }, {
      smoke: async () => { throw new Error("unavailable"); }
    })).rejects.toThrow(/возвращена исходная версия/i);
    expect(await realpath(path.join(paths.live, config.slug))).toBe(await realpath(first));
  });

  it("rejects an invalid or missing artifact before switching", async () => {
    const config = await makeTestConfig();
    await expect(rollbackApplication(config, "../escape", { pid: 101 }, {
      smoke: vi.fn(async () => undefined)
    })).rejects.toThrow(/build id/i);
    await expect(rollbackApplication(config, "b12345678", { pid: 101 }, {
      smoke: vi.fn(async () => undefined)
    })).rejects.toThrow(/не найден/i);
  });
});

async function createArtifact(root: string, buildId: string): Promise<string> {
  const artifact = path.join(root, buildId);
  await mkdir(artifact);
  await writeFile(path.join(artifact, "index.html"), '<div id="root"></div>');
  return artifact;
}
