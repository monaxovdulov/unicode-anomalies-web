import { lstat, mkdir, readdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deployApplication } from "./deploy-workflow.js";
import { switchLive } from "./artifacts.js";
import { cleanupDirectories, makeTestConfig } from "./test-helpers.js";
import { createDeploymentPaths } from "./paths.js";

afterEach(cleanupDirectories);

const gitSha = "570ef572b0e1ba6ca6e78db31d99cde03bbe09c1";
const now = () => new Date("2026-07-16T21:30:00.000Z");

describe("production deployment workflow", () => {
  it("runs a dry run without creating artifact, preview or live links", async () => {
    const config = await preparedConfig();
    const paths = createDeploymentPaths(config);
    const commandRunner = vi.fn(async () => ({ stdout: "", stderr: "" }));
    const result = await deployApplication(config, { dryRun: true, now, pid: 101 }, {
      commandRunner,
      verifyGit: async () => gitSha,
      verifyGitAgain: async () => undefined,
      smoke: async () => undefined
    });

    expect(result.dryRun).toBe(true);
    expect(await readdir(paths.artifacts)).toEqual([]);
    expect(await readdir(paths.previews)).toEqual([]);
    expect(await readdir(paths.live)).toEqual([]);
    expect(commandRunner).toHaveBeenCalledTimes(5);
  });

  it("publishes an artifact after preview and production checks", async () => {
    const config = await preparedConfig();
    const paths = createDeploymentPaths(config);
    const smoke = vi.fn(async (_url: string) => undefined);
    const result = await deployApplication(config, { now, pid: 101 }, dependencies(smoke));

    expect(result.buildId).toBe("b20260716213000570ef57");
    expect(result.previousBuildId).toBeNull();
    expect(await realpath(path.join(paths.live, config.slug))).toBe(
      await realpath(path.join(paths.artifacts, result.buildId))
    );
    expect(smoke.mock.calls.map(([url]) => url)).toEqual([
      `https://unicode-anomalies-${result.buildId}.preview.botops.ru`,
      config.productionUrl
    ]);
    expect(await readdir(path.join(paths.previews, config.slug))).toEqual([]);
  });

  it("restores the previous live artifact when the production check fails", async () => {
    const config = await preparedConfig();
    const paths = createDeploymentPaths(config);
    const previous = await createArtifact(paths.artifacts, "b12345678", "old");
    await switchLive(paths, config.slug, previous, 101);
    const smoke = vi.fn(async (url: string) => {
      if (url === config.productionUrl) throw new Error("production unavailable");
    });

    await expect(deployApplication(config, { now, pid: 101 }, dependencies(smoke))).rejects.toThrow(
      /автоматический откат/i
    );
    expect(await realpath(path.join(paths.live, config.slug))).toBe(await realpath(previous));
    expect(await readdir(path.join(paths.previews, config.slug))).toEqual([]);
  });

  it("removes the live link after a failed first deployment", async () => {
    const config = await preparedConfig();
    const paths = createDeploymentPaths(config);
    const smoke = vi.fn(async (url: string) => {
      if (url === config.productionUrl) throw new Error("production unavailable");
    });
    await expect(deployApplication(config, { now, pid: 101 }, dependencies(smoke))).rejects.toThrow();
    await expect(lstat(path.join(paths.live, config.slug))).rejects.toThrow();
  });
});

function dependencies(smoke: (url: string) => Promise<void>) {
  return {
    commandRunner: async () => ({ stdout: "", stderr: "" }),
    verifyGit: async () => gitSha,
    verifyGitAgain: async () => undefined,
    smoke
  };
}

async function preparedConfig() {
  const config = await makeTestConfig();
  await writeFile(path.join(config.webOutput, "index.html"), '<div id="root"></div>');
  await mkdir(path.join(config.webOutput, "atlas"));
  await writeFile(path.join(config.webOutput, "atlas", "primary.png"), "png");
  return config;
}

async function createArtifact(root: string, buildId: string, content: string): Promise<string> {
  const artifact = path.join(root, buildId);
  await mkdir(artifact);
  await writeFile(path.join(artifact, "index.html"), content);
  return artifact;
}
