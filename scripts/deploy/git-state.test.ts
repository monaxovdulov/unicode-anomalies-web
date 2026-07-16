import { describe, expect, it } from "vitest";
import { validateGitState } from "./git-state.js";

const sha = "570ef572b0e1ba6ca6e78db31d99cde03bbe09c1";

describe("Git deployment gate", () => {
  it("accepts a clean main synchronized with origin", () => {
    expect(validateGitState({ branch: "main", status: "", localSha: sha, remoteSha: sha })).toBe(sha);
  });

  it("rejects another branch", () => {
    expect(() => validateGitState({
      branch: "agent/production-deploy",
      status: "",
      localSha: sha,
      remoteSha: sha
    })).toThrow(/main/);
  });

  it("rejects tracked and untracked changes", () => {
    expect(() => validateGitState({
      branch: "main",
      status: "?? local-file.txt",
      localSha: sha,
      remoteSha: sha
    })).toThrow(/незакоммиченные/i);
  });

  it("rejects a main that differs from origin/main", () => {
    expect(() => validateGitState({
      branch: "main",
      status: "",
      localSha: sha,
      remoteSha: "d11fb18f5dd15bb95398722a4ed7b1c000000000"
    })).toThrow(/origin\/main/);
  });
});
