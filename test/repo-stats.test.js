import { test } from "node:test";
import assert from "node:assert/strict";
import { registerRepoStats } from "../src/tools/repo-stats.js";

// A fake server and fake fetch keep this test offline.
function load(fetchImpl) {
  let tool;
  registerRepoStats({ registerTool: (_name, config, handler) => { tool = { config, handler }; } }, fetchImpl);
  return tool;
}

test("repo_stats maps the API response", async () => {
  const { handler } = load(async () => Response.json({
    full_name: "a/b", stargazers_count: 3, forks_count: 2, open_issues_count: 1, language: "JavaScript"
  }));
  const result = await handler({ owner: "a", repo: "b" });
  assert.deepEqual(result.structuredContent, { name: "a/b", stars: 3, forks: 2, openIssues: 1, language: "JavaScript" });
});

test("repo_stats reports API and network failures as tool errors", async () => {
  assert.equal((await load(async () => new Response("", { status: 404 })).handler({ owner: "a", repo: "b" })).isError, true);
  assert.equal((await load(async () => { throw new Error("offline"); }).handler({ owner: "a", repo: "b" })).isError, true);
});

test("repo_stats rejects path tricks", () => {
  const { repo } = load().config.inputSchema;
  assert.equal(repo.safeParse("..").success, false);
  assert.equal(repo.safeParse("a/b").success, false);
});
