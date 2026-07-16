import { constants } from "node:fs";
import { access, realpath } from "node:fs/promises";
import path from "node:path";
import { isBuildId } from "./build-id.js";
import type { DeploymentConfig } from "./config.js";

export type DeploymentPaths = Readonly<{
  dataRoot: string;
  artifacts: string;
  previews: string;
  live: string;
  tmp: string;
}>;

export function createDeploymentPaths(config: DeploymentConfig): DeploymentPaths {
  return {
    dataRoot: config.dataRoot,
    artifacts: path.join(config.dataRoot, "artifacts"),
    previews: path.join(config.dataRoot, "previews"),
    live: path.join(config.dataRoot, "live"),
    tmp: path.join(config.dataRoot, "tmp")
  };
}

export async function assertStorageLayout(paths: DeploymentPaths): Promise<void> {
  let root: string;
  try {
    root = await realpath(paths.dataRoot);
  } catch {
    throw new Error(`Общее хранилище не найдено: ${paths.dataRoot}`);
  }

  for (const directory of [paths.artifacts, paths.previews, paths.live, paths.tmp]) {
    let realDirectory: string;
    try {
      realDirectory = await realpath(directory);
    } catch {
      throw new Error(`Обязательный каталог хранилища не найден: ${directory}`);
    }
    if (!isPathInside(root, realDirectory)) {
      throw new Error(`Каталог выходит за пределы общего хранилища: ${directory}`);
    }
    try {
      await access(realDirectory, constants.R_OK | constants.W_OK);
    } catch {
      throw new Error(`Нет прав на чтение и запись каталога: ${directory}`);
    }
  }
}

export async function resolveArtifact(paths: DeploymentPaths, buildId: string): Promise<string> {
  if (!isBuildId(buildId)) {
    throw new Error(`Неверный build id: ${buildId}`);
  }

  const artifactsRoot = await realpath(paths.artifacts);
  const candidate = path.join(paths.artifacts, buildId);
  let artifact: string;
  try {
    artifact = await realpath(candidate);
  } catch {
    throw new Error(`Артефакт не найден: ${buildId}`);
  }
  if (!isPathInside(artifactsRoot, artifact)) {
    throw new Error(`Артефакт выходит за пределы общего каталога artifacts: ${buildId}`);
  }
  try {
    await access(path.join(artifact, "index.html"), constants.R_OK);
  } catch {
    throw new Error(`В артефакте ${buildId} нет доступного index.html.`);
  }
  return artifact;
}

export function isPathInside(parent: string, child: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === "" || (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative));
}
