import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { executeExpression } from "../src/executor.js";
import { runDemo } from "../scripts/demo.js";

test("arithmetic grammar preserves precedence and supports approved functions", () => {
  assert.equal(executeExpression("2 + 3 * 4"), 14);
  assert.equal(executeExpression("Math.sqrt(81) + Math.pow(2, 3)"), 17);
  assert.equal(executeExpression("-(1 + 2) * 2"), -6);
  for (const input of ["process.exit()", "Math.constructor()", "1/0", "1;2", "1**2", "1 2", " ".repeat(10), "(".repeat(50)+"1"+")".repeat(50)]) {
    assert.throws(() => executeExpression(input), undefined, input);
  }
});

test("OAuth discovery, PKCE and authenticated MCP end-to-end", { timeout: 20000 }, async () => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ["src/server.js"], {
    env: { ...process.env, PORT: String(port), PUBLIC_BASE_URL: base },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.pipe(process.stderr);
  try {
    await Promise.race([
      new Promise(resolve => child.stdout.on("data", chunk => {
        if (String(chunk).includes("Learning Lab:")) resolve();
      })),
      once(child, "exit").then(([code]) => { throw new Error(`Server exited: ${code}`); })
    ]);
    await runDemo(base, () => {});

    // Regression cases: malformed or unsafe HTTP requests should be rejected cleanly.
    const request = (path, options) => fetch(base + path, options);
    const invalidJson = await request("/oauth/register", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{"
    });
    assert.equal(invalidJson.status, 400);
    assert.equal((await invalidJson.json()).error, "invalid_request");

    const oversized = await request("/oauth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_name: "a".repeat(33000) })
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error, "payload_too_large");

    assert.equal((await request("/oauth/authorize/approve", { method: "POST" })).status, 400);
    assert.equal((await request("/", { headers: { Origin: "https://example.invalid" } })).status, 403);
    assert.equal((await request("/mcp")).status, 405);
    assert.equal((await request("/mcp", { method: "DELETE" })).status, 405);
    assert.equal((await request("/oauth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["https://example.invalid/callback"] })
    })).status, 400);
  } finally {
    child.kill();
  }
});
