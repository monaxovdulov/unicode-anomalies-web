import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { acquireDeploymentLock } from "./lock.js";
import { cleanupDirectories, makeTestConfig } from "./test-helpers.js";
import { createDeploymentPaths } from "./paths.js";

afterEach(cleanupDirectories);

describe("deployment lock", () => {
  it("blocks a second live process and becomes available after release", async () => {
    const paths = createDeploymentPaths(await makeTestConfig());
    const lockPath = path.join(paths.tmp, "unicode-anomalies.deploy.lock");
    const release = await acquireDeploymentLock(lockPath, { pid: 101, isProcessAlive: () => true });
    await expect(acquireDeploymentLock(lockPath, { pid: 202, isProcessAlive: () => true })).rejects.toThrow(
      /уже выполняется/i
    );
    await release();
    const releaseAgain = await acquireDeploymentLock(lockPath, { pid: 303, isProcessAlive: () => true });
    await releaseAgain();
  });

  it("replaces a stale lock whose process no longer exists", async () => {
    const paths = createDeploymentPaths(await makeTestConfig());
    const lockPath = path.join(paths.tmp, "unicode-anomalies.deploy.lock");
    const releaseStale = await acquireDeploymentLock(lockPath, { pid: 101, isProcessAlive: () => true });
    const release = await acquireDeploymentLock(lockPath, { pid: 202, isProcessAlive: () => false });
    await release();
    await releaseStale();
  });
});
