import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { executeExpression } from "./executor.js";
import { createOAuthRouter } from "./oauth.js";
import { registerRepoStats } from "./tools/repo-stats.js";

const app = express();
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));

const PORT = Number(process.env.PORT ?? 3000);
const BASE_URL = (process.env.PUBLIC_BASE_URL ?? `http://127.0.0.1:${PORT}`).replace(/\/$/, "");
const base = new URL(BASE_URL);
if (base.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(base.hostname) ||
    base.pathname !== "/" || base.search || base.hash || base.username || base.password) {
  throw new Error("Learning lab requires a loopback HTTP base URL.");
}
// OAuth metadata is built from PUBLIC_BASE_URL, so a different PORT sends clients to the wrong server.
if (Number(base.port || 80) !== PORT) {
  throw new Error(`PORT (${PORT}) and PUBLIC_BASE_URL (${BASE_URL}) must use the same port. Update both in .env.`);
}
// Reject unexpected Host and browser Origin headers (basic DNS-rebinding protection).
app.use((req, res, next) => {
  const allowedHosts = new Set([base.host, `localhost:${PORT}`, `127.0.0.1:${PORT}`]);
  if (!allowedHosts.has(req.headers.host) ||
      (req.headers.origin && req.headers.origin !== base.origin)) {
    return res.status(403).json({ error: "unexpected_host_or_origin" });
  }
  next();
});
const oauth = createOAuthRouter(app, BASE_URL);

app.get("/", (_req, res) => {
  res.type("text").send("Node MCP Learning Lab is running. MCP endpoint: /mcp");
});

function createMcpServer() {
  const server = new McpServer({ name: "node-mcp-learning-lab", version: "1.0.0" });

  // A TOOL is an action the MCP client/LLM can ask this server to perform.
  server.registerTool(
    "calculate_expression",
    {
      description: "Evaluate a restricted JavaScript arithmetic expression. Examples: 2 + 3 * 4, Math.sqrt(81).",
      inputSchema: { expression: z.string().min(1).max(2000) },
      outputSchema: { expression: z.string(), result: z.number() }
    },
    async ({ expression }) => {
      try {
        const result = executeExpression(expression);
        return {
          content: [{ type: "text", text: String(result) }],
          structuredContent: { expression, result }
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error.message }]
        };
      }
    }
  );

  // A tool that calls a real API. Copy this pattern for your own app.
  registerRepoStats(server);

  // A RESOURCE is read-only context exposed by the server.
  server.registerResource(
    "learning-notes",
    "learning://mcp/notes",
    { description: "Read-only notes about MCP", mimeType: "text/markdown" },
    async (uri) => ({
      contents: [{
        uri: uri.href,
        mimeType: "text/markdown",
        text: "# MCP concepts\n\n- Host: the AI application.\n- Client: maintains a connection to a server.\n- Server: exposes tools, resources and prompts.\n- Transport: carries JSON-RPC messages.\n- Tool: an action the model may request."
      }]
    })
  );

  // A PROMPT is a reusable prompt template discoverable by MCP clients.
  server.registerPrompt(
    "explain-result",
    {
      description: "Explain a calculation result step by step.",
      argsSchema: { expression: z.string(), result: z.string() }
    },
    ({ expression, result }) => ({
      messages: [{
        role: "user",
        content: { type: "text", text: `Explain this expression step by step: ${expression}. Its result is ${result}.` }
      }]
    })
  );

  return server;
}

// Streamable HTTP endpoint. Stateless mode: create a fresh transport/server
// for each request. This keeps the example simple and avoids shared sessions.
async function handleMcp(req, res) {
  const authHeader = req.headers.authorization ?? "";
  // Auth scheme names are case-insensitive (RFC 9110), so "bearer" must work too.
  const token = authHeader.match(/^Bearer +(\S+)$/i)?.[1] ?? "";
  if (!oauth.isTokenValid(token)) {
    res.setHeader(
      "WWW-Authenticate",
      `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource", scope="mcp:tools"`
    );
    return res.status(401).json({ error: "unauthorized" });
  }

  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}

app.post("/mcp", (req, res, next) => handleMcp(req, res).catch(next));
app.get("/mcp", (_req, res) => res.set("Allow", "POST").sendStatus(405));
app.delete("/mcp", (_req, res) => res.set("Allow", "POST").sendStatus(405));

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  // Malformed bodies and oversized inputs are client errors, not server failures.
  if (err.status === 400) return res.status(400).json({ error: "invalid_request" });
  if (err.status === 413) return res.status(413).json({ error: "payload_too_large" });
  if (err.status === 415) return res.status(415).json({ error: "unsupported_media_type" });
  console.error(err);
  res.status(500).json({ error: "internal_error" });
});

app.listen(PORT, "127.0.0.1", (error) => {
  // Express 5 passes startup errors to this callback instead of throwing them.
  if (error) {
    console.error(error.code === "EADDRINUSE"
      ? `EADDRINUSE: port ${PORT} is already in use. Stop the other process, or set PORT and PUBLIC_BASE_URL to a free port in .env.`
      : error);
    process.exitCode = 1;
    return;
  }
  console.log(`Learning Lab: ${BASE_URL}`);
  console.log(`MCP endpoint: ${BASE_URL}/mcp`);
  console.log(`OAuth metadata: ${BASE_URL}/.well-known/oauth-authorization-server`);
  console.log(`Protected resource: ${BASE_URL}/.well-known/oauth-protected-resource`);
});
