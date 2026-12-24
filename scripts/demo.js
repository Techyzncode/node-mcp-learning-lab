import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { pathToFileURL } from "node:url";

// Only run against your own local learning server. The approval is automated
// solely to demonstrate the complete demo flow, not a real user's consent.
export async function runDemo(base = "http://127.0.0.1:3000", log = console.log) {
  base = base.replace(/\/$/, "");
  const origin = new URL(base);
  assert(["127.0.0.1", "localhost"].includes(origin.hostname));
  assert.equal(origin.protocol, "http:");
  const resource = `${base}/mcp`;
  const request = (path, options) => fetch(new URL(path, base), { redirect: "manual", ...options });
  const form = (data) => ({ method: "POST", body: new URLSearchParams(data) });
  const unauth = await request("/mcp", { method: "POST" });
  assert.equal(unauth.status, 401);
  assert.match(unauth.headers.get("www-authenticate"), /resource_metadata/);
  const resourceMetadata = await (await request("/.well-known/oauth-protected-resource/mcp")).json();
  assert.equal(resourceMetadata.resource, resource);
  const oauth = await (await request("/.well-known/oauth-authorization-server")).json();
  assert.deepEqual(oauth.code_challenge_methods_supported, ["S256"]);
  log("1. Discovered protected resource and authorization metadata.");

  const redirect_uri = "http://127.0.0.1:4321/callback";
  const registration = await request(oauth.registration_endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ redirect_uris: [redirect_uri], client_name: "Lab demo" })
  });
  assert.equal(registration.status, 201);
  const { client_id } = await registration.json();
  const code_verifier = randomBytes(32).toString("base64url");
  const code_challenge = createHash("sha256").update(code_verifier).digest("base64url");
  const state = randomBytes(16).toString("hex");
  const authorize = new URL(oauth.authorization_endpoint);
  authorize.search = new URLSearchParams({ response_type: "code", client_id, redirect_uri,
    code_challenge, code_challenge_method: "S256", state, resource, scope: "mcp:tools" });
  const bad = new URL(authorize);
  bad.searchParams.set("code_challenge_method", "plain");
  assert.equal((await request(bad)).status, 400);
  const consent = await request(authorize);
  assert.equal(consent.status, 200);
  const pending_id = (await consent.text()).match(/name="pending_id" value="([^"]+)"/)?.[1];
  assert.ok(pending_id);
  const approval = await request("/oauth/authorize/approve", form({ pending_id, decision: "approve" }));
  assert.equal(approval.status, 302);
  const callback = new URL(approval.headers.get("location"));
  assert.equal(callback.searchParams.get("state"), state);
  const code = callback.searchParams.get("code");
  assert.ok(code);
  log("2. Registered client, generated PKCE S256 and received authorization code.");

  const params = { grant_type: "authorization_code", code, client_id, redirect_uri, code_verifier, resource };
  const invalid = await request(oauth.token_endpoint, form({ ...params, code_verifier: randomBytes(32).toString("base64url") }));
  assert.equal(invalid.status, 400);
  const exchange = await request(oauth.token_endpoint, form(params));
  assert.equal(exchange.status, 200);
  const { access_token } = await exchange.json();
  assert.ok(access_token);
  assert.equal((await request(oauth.token_endpoint, form(params))).status, 400);
  log("3. Exchanged code for bearer token; wrong verifier and code reuse rejected.");

  const client = new Client({ name: "learning-client", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { Authorization: `Bearer ${access_token}` } }
  });
  try {
    await client.connect(transport);
    const listing = await client.listTools();
    assert.ok(listing.tools.some(tool => tool.name === "calculate_expression"));
    const result = await client.callTool({ name: "calculate_expression", arguments: { expression: "2 + Math.sqrt(81) * 3" } });
    assert.equal(result.structuredContent.result, 29);
    const rejected = await client.callTool({ name: "calculate_expression", arguments: { expression: "process.exit()" } });
    assert.equal(rejected.isError, true);
    assert.ok((await client.listResources()).resources.some(r => r.uri === "learning://mcp/notes"));
    assert.match((await client.readResource({ uri: "learning://mcp/notes" })).contents[0].text, /MCP concepts/);
    assert.ok((await client.listPrompts()).prompts.some(p => p.name === "explain-result"));
    assert.match((await client.getPrompt({ name: "explain-result", arguments: { expression: "2+2", result: "4" } })).messages[0].content.text, /2\+2/);
    log("4. MCP initialize, list/call tools, read resource and get prompt succeeded; result = 29.");
  } finally {
    await client.close();
    await request(oauth.revocation_endpoint, form({ token: access_token }));
  }
  const revoked = await request("/mcp", { method: "POST", headers: { Authorization: `Bearer ${access_token}` } });
  assert.equal(revoked.status, 401);
  log("5. Revoked token; subsequent MCP request rejected.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Same settings as the server, so a custom port in .env works here too.
  await runDemo(process.argv[2] ?? process.env.PUBLIC_BASE_URL ??
    `http://127.0.0.1:${process.env.PORT ?? 3000}`);
}
