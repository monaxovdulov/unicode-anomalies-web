import { constants } from "node:fs";
import { access, cp, lstat, mkdir, realpath, rename, rm, symlink, unlink } from "node:fs/promises";
import path from "node:path";
import { isBuildId } from "./build-id.js";
import { isPathInside, type DeploymentPaths } from "./paths.js";

export type LiveState =
  | Readonly<{ kind: "missing" }>
  | Readonly<{ kind: "artifact"; artifact: string; buildId: string }>;

export async function assertWebBuild(webOutput: string): Promise<void> {
  await requireIndexHtml(webOutput, "Web-сборка");
}

export async function stageArtifact(
  paths: DeploymentPaths,
  webOutput: string,
  buildId: string,
  pid = process.pid
): Promise<string> {
  if (!isBuildId(buildId)) throw new Error(`Неверный build id: ${buildId}`);
  await assertWebBuild(webOutput);

  const artifact = path.join(paths.artifacts, buildId);
  const temporary = path.join(paths.artifacts, `.${buildId}.${pid}.tmp`);
  if (await pathExists(artifact)) throw new Error(`Артефакт ${buildId} уже существует и не будет перезаписан.`);
  await rm(temporary, { recursive: true, force: true });

  try {
    await cp(webOutput, temporary, { recursive: true, force: false, errorOnExist: true });
    await requireIndexHtml(temporary, "Скопированный артефакт");
    await rename(temporary, artifact);
    return artifact;
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
}

export async function createPreviewLink(
  paths: DeploymentPaths,
  slug: string,
  buildId: string,
  artifact: string
): Promise<string> {
  if (!isBuildId(buildId)) throw new Error(`Неверный build id: ${buildId}`);
  await assertArtifactTarget(paths, artifact);
  const previewDirectory = path.join(paths.previews, slug);
  const preview = path.join(previewDirectory, buildId);
  await mkdir(previewDirectory, { recursive: true });
  const previewsRoot = await realpath(paths.previews);
  const realPreviewDirectory = await realpath(previewDirectory);
  if (!isPathInside(previewsRoot, realPreviewDirectory)) {
    throw new Error(`Preview-каталог выходит за пределы общего каталога previews: ${previewDirectory}`);
  }
  if (await pathExists(preview)) throw new Error(`Preview-ссылка уже существует: ${preview}`);
  await symlink(path.relative(previewDirectory, artifact), preview, "dir");
  if (await realpath(preview) !== await realpath(artifact)) {
    await unlink(preview);
    throw new Error("Preview-ссылка указывает не на новый артефакт.");
  }
  return preview;
}

export async function removePreviewLink(preview: string, expectedArtifact: string): Promise<void> {
  const stat = await lstatOrNull(preview);
  if (!stat) return;
  if (!stat.isSymbolicLink()) throw new Error(`Preview path не является символической ссылкой: ${preview}`);
  if (await realpath(preview) !== await realpath(expectedArtifact)) {
    throw new Error(`Preview-ссылка была изменена другим процессом и не будет удалена: ${preview}`);
  }
  await unlink(preview);
}

export async function readLiveState(paths: DeploymentPaths, slug: string): Promise<LiveState> {
  const live = path.join(paths.live, slug);
  const stat = await lstatOrNull(live);
  if (!stat) return { kind: "missing" };
  if (!stat.isSymbolicLink()) throw new Error(`Live path не является символической ссылкой: ${live}`);

  const artifact = await realpath(live);
  await assertArtifactTarget(paths, artifact);
  return { kind: "artifact", artifact, buildId: path.basename(artifact) };
}

export async function switchLive(
  paths: DeploymentPaths,
  slug: string,
  artifact: string,
  pid = process.pid
): Promise<void> {
  await assertArtifactTarget(paths, artifact);
  const live = path.join(paths.live, slug);
  const temporary = path.join(paths.live, `.${slug}.${pid}.${Date.now()}.tmp`);
  await rm(temporary, { force: true });
  try {
    await symlink(path.relative(paths.live, artifact), temporary, "dir");
    await rename(temporary, live);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export async function restoreLiveState(
  paths: DeploymentPaths,
  slug: string,
  state: LiveState,
  pid = process.pid
): Promise<void> {
  if (state.kind === "artifact") {
    await switchLive(paths, slug, state.artifact, pid);
    return;
  }

  const live = path.join(paths.live, slug);
  const stat = await lstatOrNull(live);
  if (!stat) return;
  if (!stat.isSymbolicLink()) throw new Error(`Live path не является символической ссылкой: ${live}`);
  await unlink(live);
}

async function assertArtifactTarget(paths: DeploymentPaths, artifact: string): Promise<void> {
  const artifactsRoot = await realpath(paths.artifacts);
  const realArtifact = await realpath(artifact);
  if (!isPathInside(artifactsRoot, realArtifact)) {
    throw new Error(`Артефакт выходит за пределы общего каталога artifacts: ${artifact}`);
  }
  if (!isBuildId(path.basename(realArtifact))) {
    throw new Error(`Каталог артефакта имеет неверный build id: ${realArtifact}`);
  }
  await requireIndexHtml(realArtifact, "Артефакт");
}

async function requireIndexHtml(directory: string, label: string): Promise<void> {
  try {
    await access(path.join(directory, "index.html"), constants.R_OK);
  } catch {
    throw new Error(`${label} не содержит доступный index.html: ${directory}`);
  }
}

async function pathExists(candidate: string): Promise<boolean> {
  return Boolean(await lstatOrNull(candidate));
}

async function lstatOrNull(candidate: string): Promise<Awaited<ReturnType<typeof lstat>> | null> {
  try {
    return await lstat(candidate);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return null;
    throw error;
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
