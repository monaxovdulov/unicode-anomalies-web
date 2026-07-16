import path from "node:path";
import {
  assertWebBuild,
  createPreviewLink,
  readLiveState,
  removePreviewLink,
  restoreLiveState,
  stageArtifact,
  switchLive,
  type LiveState
} from "./artifacts.js";
import { createBuildId } from "./build-id.js";
import { runCommand, type CommandRunner } from "./command.js";
import { previewUrlFor, type DeploymentConfig } from "./config.js";
import { verifyGitState, verifyGitStillClean } from "./git-state.js";
import { acquireDeploymentLock } from "./lock.js";
import { assertStorageLayout, createDeploymentPaths } from "./paths.js";
import { checkPublishedHtml } from "./smoke-test.js";

export type DeployOptions = Readonly<{
  dryRun?: boolean;
  now?: () => Date;
  pid?: number;
}>;

export type DeployResult = Readonly<{
  dryRun: boolean;
  buildId: string;
  gitSha: string;
  productionUrl: string;
  previousBuildId: string | null;
}>;

type DeployDependencies = Readonly<{
  commandRunner: CommandRunner;
  verifyGit: (runner: CommandRunner, projectRoot: string) => Promise<string>;
  verifyGitAgain: (runner: CommandRunner, projectRoot: string, expectedSha: string) => Promise<void>;
  smoke: (url: string) => Promise<void>;
  log: (message: string) => void;
}>;

const defaultDependencies: DeployDependencies = {
  commandRunner: runCommand,
  verifyGit: verifyGitState,
  verifyGitAgain: verifyGitStillClean,
  smoke: checkPublishedHtml,
  log: console.log
};

export async function deployApplication(
  config: DeploymentConfig,
  options: DeployOptions = {},
  overrides: Partial<DeployDependencies> = {}
): Promise<DeployResult> {
  const dependencies: DeployDependencies = { ...defaultDependencies, ...overrides };
  const paths = createDeploymentPaths(config);
  const pid = options.pid ?? process.pid;
  const releaseLock = await acquireDeploymentLock(path.join(paths.tmp, `${config.slug}.deploy.lock`), { pid });
  let preview: string | null = null;
  let artifact: string | null = null;

  try {
    await assertStorageLayout(paths);
    const gitSha = await dependencies.verifyGit(dependencies.commandRunner, config.projectRoot);
    const buildId = createBuildId((options.now ?? (() => new Date()))(), gitSha);
    const dryRun = options.dryRun === true;
    dependencies.log(`Режим: ${dryRun ? "безопасный dry run" : "production deploy"}`);
    dependencies.log(`Адрес: ${config.productionUrl}`);
    dependencies.log(`Commit: ${gitSha}`);
    dependencies.log(`Build id: ${buildId}`);

    await runBuildCommands(dependencies.commandRunner, config);
    await assertWebBuild(config.webOutput);
    await dependencies.verifyGitAgain(dependencies.commandRunner, config.projectRoot, gitSha);

    if (dryRun) {
      dependencies.log("Dry run завершён: production и артефакты не изменялись.");
      return { dryRun: true, buildId, gitSha, productionUrl: config.productionUrl, previousBuildId: null };
    }

    artifact = await stageArtifact(paths, config.webOutput, buildId, pid);
    preview = await createPreviewLink(paths, config.slug, buildId, artifact);
    await dependencies.smoke(previewUrlFor(config, buildId));
    const previous = await readLiveState(paths, config.slug);
    await switchLive(paths, config.slug, artifact, pid);
    try {
      await dependencies.smoke(config.productionUrl);
    } catch (error) {
      await restoreLiveState(paths, config.slug, previous, pid);
      throw new Error(`Production не прошёл проверку; выполнен автоматический откат. ${errorMessage(error)}`);
    }

    const previousBuildId = buildIdFromState(previous);
    dependencies.log(`Production опубликован: ${config.productionUrl}`);
    dependencies.log(previousBuildId
      ? `Rollback: pnpm rollback:prod -- ${previousBuildId}`
      : "Это первый артефакт проекта; предыдущей версии для rollback пока нет.");
    return { dryRun: false, buildId, gitSha, productionUrl: config.productionUrl, previousBuildId };
  } finally {
    try {
      if (preview && artifact) await removePreviewLink(preview, artifact);
    } finally {
      await releaseLock();
    }
  }
}

async function runBuildCommands(runner: CommandRunner, config: DeploymentConfig): Promise<void> {
  const common = { cwd: config.projectRoot, echo: true } as const;
  await runner("pnpm", ["install", "--frozen-lockfile"], common);
  await runner("pnpm", ["atlas:generate"], common);
  await runner("pnpm", ["typecheck"], common);
  await runner("pnpm", ["test:unit"], common);
  await runner("pnpm", ["--filter", "@ufffd/web", "build"], {
    ...common,
    env: { VITE_ENABLE_WEBGPU: "0" }
  });
}

function buildIdFromState(state: LiveState): string | null {
  return state.kind === "artifact" ? state.buildId : null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
