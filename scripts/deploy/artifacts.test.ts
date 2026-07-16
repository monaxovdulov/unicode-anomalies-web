import { access, lstat, mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createPreviewLink,
  readLiveState,
  removePreviewLink,
  restoreLiveState,
  stageArtifact,
  switchLive
} from "./artifacts.js";
import { cleanupDirectories, makeTestConfig } from "./test-helpers.js";
import { createDeploymentPaths } from "./paths.js";

afterEach(cleanupDirectories);

describe("deployment artifacts", () => {
  it("copies the complete web build through a temporary directory", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await writeFile(path.join(config.webOutput, "index.html"), '<div id="root"></div>');
    await mkdir(path.join(config.webOutput, "assets"));
    await writeFile(path.join(config.webOutput, "assets", "app.js"), "ready");

    const artifact = await stageArtifact(paths, config.webOutput, "b12345678", 101);
    expect(await readFile(path.join(artifact, "assets", "app.js"), "utf8")).toBe("ready");
  });

  it("does not overwrite an existing artifact", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await writeFile(path.join(config.webOutput, "index.html"), "new");
    const existing = path.join(paths.artifacts, "b12345678");
    await mkdir(existing);
    await writeFile(path.join(existing, "index.html"), "old");
    await expect(stageArtifact(paths, config.webOutput, "b12345678", 101)).rejects.toThrow(/существует/i);
    expect(await readFile(path.join(existing, "index.html"), "utf8")).toBe("old");
  });

  it("rejects a web build without index.html and cleans its temporary directory", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await expect(stageArtifact(paths, config.webOutput, "b12345678", 101)).rejects.toThrow(/index\.html/i);
    await expect(access(path.join(paths.artifacts, ".b12345678.101.tmp"))).rejects.toThrow();
  });

  it("creates and removes a preview link to the artifact", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await writeFile(path.join(config.webOutput, "index.html"), "ok");
    const artifact = await stageArtifact(paths, config.webOutput, "b12345678", 101);
    const preview = await createPreviewLink(paths, config.slug, "b12345678", artifact);
    expect(await realpath(preview)).toBe(await realpath(artifact));
    await removePreviewLink(preview, artifact);
    await expect(lstat(preview)).rejects.toThrow();
  });

  it("rejects a preview directory redirected outside the shared preview root", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    await writeFile(path.join(config.webOutput, "index.html"), "ok");
    const artifact = await stageArtifact(paths, config.webOutput, "b12345678", 101);
    const outside = path.join(config.projectRoot, "outside-preview");
    await mkdir(outside);
    await symlink(outside, path.join(paths.previews, config.slug), "dir");
    await expect(createPreviewLink(paths, config.slug, "b12345678", artifact)).rejects.toThrow(/предел/i);
  });

  it("switches live atomically and restores the previous artifact", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const first = await createArtifact(paths.artifacts, "b12345678", "first");
    const second = await createArtifact(paths.artifacts, "b87654321", "second");
    await switchLive(paths, config.slug, first, 101);
    const previous = await readLiveState(paths, config.slug);
    await switchLive(paths, config.slug, second, 101);
    await restoreLiveState(paths, config.slug, previous, 101);
    expect(await realpath(path.join(paths.live, config.slug))).toBe(await realpath(first));
  });

  it("restores a failed first deployment to no live link", async () => {
    const config = await makeTestConfig();
    const paths = createDeploymentPaths(config);
    const artifact = await createArtifact(paths.artifacts, "b12345678", "first");
    const previous = await readLiveState(paths, config.slug);
    expect(previous.kind).toBe("missing");
    await switchLive(paths, config.slug, artifact, 101);
    await restoreLiveState(paths, config.slug, previous, 101);
    await expect(lstat(path.join(paths.live, config.slug))).rejects.toThrow();
  });
});

async function createArtifact(root: string, buildId: string, content: string): Promise<string> {
  const artifact = path.join(root, buildId);
  await mkdir(artifact);
  await writeFile(path.join(artifact, "index.html"), content);
  return artifact;
}
