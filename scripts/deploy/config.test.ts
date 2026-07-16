import { describe, expect, it } from "vitest";
import { PRODUCTION_CONFIG } from "./config.js";

describe("production deployment config", () => {
  it("keeps the deployment scoped to the U+FFFD web app", () => {
    expect(PRODUCTION_CONFIG).toEqual({
      slug: "unicode-anomalies",
      productionUrl: "https://unicode-anomalies.apps.botops.ru",
      projectRoot: "/home/devuser/unicode-anomalies-web",
      dataRoot: "/home/devuser/codex-vibe-data",
      webOutput: "/home/devuser/unicode-anomalies-web/apps/web/dist"
    });
  });
});
