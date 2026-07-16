import { expect, test } from "@playwright/test";
import { PNG } from "pngjs";

test("bloom halo is sourced only from the emissive glyph", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Pixel thresholds use the Chromium reference renderer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?fixture=bloom");
  await page.waitForFunction(() => (
    window as Window & { __UFFFD_VISUAL_LAB__?: { ready: boolean; getDebug: () => { width: number } } }
  ).__UFFFD_VISUAL_LAB__?.getDebug().width === 480);

  const png = PNG.sync.read(await page.locator("canvas").screenshot());
  const leftHalo = ringLuminance(png, 140, 120, 70, 90);
  const rightHalo = ringLuminance(png, 340, 120, 70, 90);

  expect(leftHalo).toBeLessThan(0.1);
  expect(rightHalo).toBeGreaterThan(leftHalo + 0.25);
});

function ringLuminance(png: PNG, centerX: number, centerY: number, innerRadius: number, outerRadius: number): number {
  let total = 0;
  let samples = 0;
  for (let y = Math.max(0, centerY - outerRadius); y < Math.min(png.height, centerY + outerRadius); y += 2) {
    for (let x = Math.max(0, centerX - outerRadius); x < Math.min(png.width, centerX + outerRadius); x += 2) {
      const distance = Math.hypot(x - centerX, y - centerY);
      if (distance < innerRadius || distance > outerRadius) continue;
      const offset = (y * png.width + x) * 4;
      const red = png.data[offset] ?? 0;
      const green = png.data[offset + 1] ?? 0;
      const blue = png.data[offset + 2] ?? 0;
      total += red * 0.2126 + green * 0.7152 + blue * 0.0722;
      samples += 1;
    }
  }
  return samples === 0 ? 0 : total / samples;
}
