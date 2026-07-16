import { describe, expect, it, vi } from "vitest";
import { checkPublishedHtml } from "./smoke-test.js";

describe("published HTML smoke test", () => {
  it("accepts HTTP 200 with the React root", async () => {
    const fetchFn = vi.fn(async () => new Response('<html><div class="app" id="root"></div></html>', { status: 200 }));
    await expect(checkPublishedHtml("https://example.test", { fetchFn, sleep: async () => undefined })).resolves
      .toBeUndefined();
  });

  it("retries a temporary error and then succeeds", async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(new Response("broken", { status: 500 }))
      .mockResolvedValueOnce(new Response('<div id="root"></div>', { status: 200 }));
    await checkPublishedHtml("https://example.test", {
      fetchFn,
      attempts: 2,
      sleep: async () => undefined
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("rejects HTTP 200 without the application root", async () => {
    const fetchFn = vi.fn(async () => new Response("<html>wrong app</html>", { status: 200 }));
    await expect(checkPublishedHtml("https://example.test", {
      fetchFn,
      attempts: 1,
      sleep: async () => undefined
    })).rejects.toThrow(/root/i);
  });

  it("reports the final error after all attempts", async () => {
    const fetchFn = vi.fn(async () => new Response("unavailable", { status: 503 }));
    await expect(checkPublishedHtml("https://example.test", {
      fetchFn,
      attempts: 3,
      sleep: async () => undefined
    })).rejects.toThrow(/503/);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});
