import type { CommandRunner } from "./command.js";

export type GitState = Readonly<{
  branch: string;
  status: string;
  localSha: string;
  remoteSha: string;
}>;

export function validateGitState(state: GitState): string {
  const branch = state.branch.trim();
  if (branch !== "main") {
    throw new Error(`Деплой разрешён только из ветки main. Сейчас выбрана ветка ${branch || "неизвестно"}.`);
  }
  if (state.status.trim()) {
    throw new Error("Найдены незакоммиченные файлы. Сначала зафиксируйте или уберите изменения.");
  }

  const localSha = state.localSha.trim().toLowerCase();
  const remoteSha = state.remoteSha.trim().toLowerCase();
  if (!localSha || localSha !== remoteSha) {
    throw new Error("Локальная ветка main не совпадает с origin/main. Сначала синхронизируйте Git.");
  }
  return localSha;
}

export async function verifyGitState(runner: CommandRunner, projectRoot: string): Promise<string> {
  const branch = await gitOutput(runner, projectRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const status = await gitOutput(runner, projectRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
  if (branch.trim() !== "main" || status.trim()) {
    return validateGitState({ branch, status, localSha: "not-checked", remoteSha: "not-checked" });
  }

  await runner("git", ["fetch", "origin", "main:refs/remotes/origin/main"], {
    cwd: projectRoot,
    echo: true
  });
  const localSha = await gitOutput(runner, projectRoot, ["rev-parse", "HEAD"]);
  const remoteSha = await gitOutput(runner, projectRoot, ["rev-parse", "origin/main"]);
  return validateGitState({ branch, status, localSha, remoteSha });
}

export async function verifyGitStillClean(
  runner: CommandRunner,
  projectRoot: string,
  expectedSha: string
): Promise<void> {
  const branch = await gitOutput(runner, projectRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const status = await gitOutput(runner, projectRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
  const localSha = await gitOutput(runner, projectRoot, ["rev-parse", "HEAD"]);
  validateGitState({ branch, status, localSha, remoteSha: expectedSha });
}

async function gitOutput(runner: CommandRunner, cwd: string, args: readonly string[]): Promise<string> {
  return (await runner("git", args, { cwd })).stdout;
}
