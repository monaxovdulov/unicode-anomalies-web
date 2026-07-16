import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { DeploymentConfig } from "./config.js";

const directories: string[] = [];

export async function makeTestConfig(dataRoot?: string): Promise<DeploymentConfig> {
  const projectRoot = await mkdtemp(path.join(tmpdir(), "ufffd-project-"));
  directories.push(projectRoot);
  const actualDataRoot = dataRoot ?? await mkdtemp(path.join(tmpdir(), "ufffd-data-"));
  if (!dataRoot) directories.push(actualDataRoot);
  const webOutput = path.join(projectRoot, "apps", "web", "dist");
  await mkdir(webOutput, { recursive: true });
  for (const name of ["artifacts", "previews", "live", "tmp"]) {
    await mkdir(path.join(actualDataRoot, name), { recursive: true });
  }
  return {
    slug: "unicode-anomalies",
    productionUrl: "https://unicode-anomalies.apps.botops.ru",
    projectRoot,
    dataRoot: actualDataRoot,
    webOutput
  };
}

export async function cleanupDirectories(): Promise<void> {
  await Promise.all(directories.splice(0).map(async (directory) => rm(directory, { recursive: true, force: true })));
}
