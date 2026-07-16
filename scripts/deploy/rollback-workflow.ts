import path from "node:path";
import {
  readLiveState,
  restoreLiveState,
  switchLive,
  type LiveState
} from "./artifacts.js";
import type { DeploymentConfig } from "./config.js";
import { acquireDeploymentLock } from "./lock.js";
import { assertStorageLayout, createDeploymentPaths, resolveArtifact } from "./paths.js";
import { checkPublishedHtml } from "./smoke-test.js";

export type RollbackOptions = Readonly<{ pid?: number }>;

export type RollbackResult = Readonly<{
  buildId: string;
  previousBuildId: string | null;
  productionUrl: string;
}>;

type RollbackDependencies = Readonly<{
  smoke: (url: string) => Promise<void>;
  log: (message: string) => void;
}>;

const defaultDependencies: RollbackDependencies = {
  smoke: checkPublishedHtml,
  log: console.log
};

export async function rollbackApplication(
  config: DeploymentConfig,
  buildId: string,
  options: RollbackOptions = {},
  overrides: Partial<RollbackDependencies> = {}
): Promise<RollbackResult> {
  const dependencies: RollbackDependencies = { ...defaultDependencies, ...overrides };
  const paths = createDeploymentPaths(config);
  const pid = options.pid ?? process.pid;
  const releaseLock = await acquireDeploymentLock(path.join(paths.tmp, `${config.slug}.deploy.lock`), { pid });

  try {
    await assertStorageLayout(paths);
    const artifact = await resolveArtifact(paths, buildId);
    const previous = await readLiveState(paths, config.slug);
    await switchLive(paths, config.slug, artifact, pid);
    try {
      await dependencies.smoke(config.productionUrl);
    } catch (error) {
      await restoreLiveState(paths, config.slug, previous, pid);
      throw new Error(`Rollback не прошёл проверку; возвращена исходная версия. ${errorMessage(error)}`);
    }

    dependencies.log(`Production переключён на ${buildId}: ${config.productionUrl}`);
    return {
      buildId,
      previousBuildId: buildIdFromState(previous),
      productionUrl: config.productionUrl
    };
  } finally {
    await releaseLock();
  }
}

function buildIdFromState(state: LiveState): string | null {
  return state.kind === "artifact" ? state.buildId : null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
