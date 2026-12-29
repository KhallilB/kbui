import { expect, test } from "bun:test";
import { evidenceAllowed, publicCopyIssues } from "./public-copy";

test("progress evidence belongs to this repository", () => {
  const repo = "https://github.com/KhallilB/kbui";
  expect(evidenceAllowed(repo + "/pull/42")).toBe(true);
  for (const url of [
    repo + "-other/pull/42",
    repo + "/../other/issues/1",
    repo.replace("github.com", "github.com.example"),
    repo.replace("github.com", "github.com@example.org"),
    repo + "/pull/42?redirect=elsewhere",
    "invalid",
  ])
    expect(evidenceAllowed(url)).toBe(false);
});

test("private details are identified without echoing the input", () => {
  for (const text of [
    ["control", "room"].join(" "),
    ["faceted", "operations"].join(" "),
    ["", "Users", "sample", "private"].join("/"),
    ["~", ".codex", "skills", "example"].join("/"),
    ["CI token", "has example rights"].join(" "),
    "https://github.com/example/private/pull/7",
  ]) {
    const issues = publicCopyIssues(text, ["example/private"]);
    expect(issues).toHaveLength(1);
    expect(issues.join()).not.toContain(text);
  }
  expect(publicCopyIssues("See the deployment workflow for v0.7.0.", [])).toEqual([]);
});
