import { expect, test } from "@playwright/test";

type RendererDebug = {
  backend: string;
  webGpuFeatureEnabled: boolean;
  registryGlyphs: number;
  primaryCells: number;
  fallbackCells: number;
  nonColorMarkers: number;
  particleCount: number;
  frameCount: number;
  passGraph: {
    baseGlyphPass: string;
    emissivePass: string;
    bloomInput: string;
    nonEmissiveInBloom: boolean;
  };
};

test("boots on the explicit WebGL2 baseline with the complete registry", async ({ page }) => {
  await page.goto("/");
  await waitForLab(page);

  const debug = await getDebug(page);
  expect(debug.backend).toBe("webgl2");
  expect(debug.registryGlyphs).toBe(20);
  expect(debug.primaryCells).toBeGreaterThanOrEqual(20);
  expect(debug.fallbackCells).toBe(20);
  expect(debug.nonColorMarkers).toBeGreaterThan(20);
  expect(debug.particleCount).toBe(18);
  expect(debug.passGraph).toEqual({
    baseGlyphPass: "screen-crisp",
    emissivePass: "half-resolution-render-texture",
    bloomInput: "emissive-pass-only",
    nonEmissiveInBloom: false
  });

  const hasWebGl2 = await page.locator("canvas").evaluate((canvas) => (
    Boolean((canvas as HTMLCanvasElement).getContext("webgl2"))
  ));
  expect(hasWebGl2).toBe(true);
  await expect(page.getByTestId("renderer-backend")).toContainText("webgl2", { ignoreCase: true });
});

test("a renderer query cannot enable WebGPU without the build flag", async ({ page }) => {
  await page.goto("/?renderer=webgpu");
  await waitForLab(page);
  const debug = await getDebug(page);
  expect(debug.webGpuFeatureEnabled).toBe(false);
  expect(debug.backend).toBe("webgl2");
});

test("forced fallback stays in the same grid and covers all 20 registry entries", async ({ page }) => {
  await page.goto("/");
  await waitForLab(page);
  const canvasBefore = await page.locator("canvas").boundingBox();

  await page.getByLabel("Принудительный ASCII fallback").check();
  await page.waitForFunction(() => {
    const lab = (
      window as Window & { __UFFFD_VISUAL_LAB__?: { ready: boolean; getDebug: () => RendererDebug } }
    ).__UFFFD_VISUAL_LAB__;
    return lab?.ready && lab.getDebug().fallbackCells === 40;
  });

  const debug = await getDebug(page);
  const canvasAfter = await page.locator("canvas").boundingBox();
  expect(debug.fallbackCells).toBe(40);
  expect(canvasAfter).toEqual(canvasBefore);
  await expect(page.getByText("20 ASCII forms")).toBeVisible();
});

test("prefers-reduced-motion freezes animation on its final readable frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await waitForLab(page);
  const first = await getDebug(page);
  await page.waitForTimeout(250);
  const second = await getDebug(page);

  expect(first.reducedMotion).toBe(true);
  expect(second.frameCount).toBe(first.frameCount);
  await expect(page.getByTestId("renderer-backend")).toContainText("motion reduced");
});

async function waitForLab(page: import("@playwright/test").Page): Promise<void> {
  await page.waitForFunction(() => (
    window as Window & { __UFFFD_VISUAL_LAB__?: { ready: boolean } }
  ).__UFFFD_VISUAL_LAB__?.ready === true);
}

async function getDebug(page: import("@playwright/test").Page): Promise<RendererDebug & { reducedMotion: boolean }> {
  return page.evaluate(() => {
    const bridge = (
      window as Window & {
        __UFFFD_VISUAL_LAB__?: { ready: boolean; getDebug: () => RendererDebug & { reducedMotion: boolean } };
      }
    ).__UFFFD_VISUAL_LAB__;
    if (!bridge) {
      throw new Error("Visual Lab debug bridge is not ready");
    }
    return bridge.getDebug();
  });
}
