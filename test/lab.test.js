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
  } finally {
    child.kill();
  }
});
