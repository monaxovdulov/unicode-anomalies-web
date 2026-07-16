import { expect, test } from "@playwright/test";

test("Visual Lab overview has a stable reduced-motion reference", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Visual baselines use the Chromium reference renderer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1720, height: 1280 });
  await page.goto("/");
  await page.waitForFunction(() => (
    window as Window & { __UFFFD_VISUAL_LAB__?: { ready: boolean } }
  ).__UFFFD_VISUAL_LAB__?.ready === true);

  await expect(page.locator(".visual-lab")).toHaveScreenshot("visual-lab-overview.png");
});
