<p align="center">
  <a href="https://techyzncode.com"><strong>TechyznCode</strong></a>
</p>

<h1 align="center">Node MCP Learning Lab</h1>

<p align="center">
  Learn MCP by building it. Understand the protocol, authentication and tool execution — then create your own MCP server.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js-22.9%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.9+">
  <a href="https://github.com/Techyzncode/node-mcp-learning-lab/actions/workflows/ci.yml"><img src="https://github.com/Techyzncode/node-mcp-learning-lab/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="https://techyzncode.com/blog/how-mcp-works-build-server"><strong>Read the tutorial</strong></a> ·
  <a href="#build-your-own-tool"><strong>Build your own tool</strong></a> ·
  <a href="https://github.com/Techyzncode/node-mcp-learning-lab/fork"><strong>Fork this project</strong></a>
</p>

---

> **New to MCP?** Start with the free TechyznCode guide: [How MCP works and how to build your own server](https://techyzncode.com/blog/how-mcp-works-build-server). Then come back here and run the code yourself.

This is an MIT-licensed, local learning project. It is designed for developers who want to understand what happens between an AI application and an MCP server, rather than just copy a generated project.

You'll see a real Node.js server, a real MCP SDK client and a complete local OAuth demonstration. No API key, AI subscription or database is required to run the lab.

> [!IMPORTANT]
> This is educational code, not a production OAuth provider or a public MCP connector. It binds to your local machine only. The consent screen does not authenticate a real user, tokens are stored in memory, and the execution tool evaluates arithmetic only. The example `repo_stats` tool calls `api.github.com`, only when you use it. Do not expose or tunnel this server to the internet.

## What you will learn

| Concept | Simple explanation |
| --- | --- |
| MCP | A common protocol that lets AI applications connect to external capabilities. |
| Streamable HTTP | A transport that carries MCP messages over HTTP. |
| Tools | Functions an MCP client can request the server to execute. |
| Resources | Data or read-only context a client can retrieve. |
| Prompts | Reusable message templates a client can request. |
| JSON-RPC | The message format used to request actions and receive results. |
| OAuth | How a client obtains permission to access the server. |
| Well-known metadata | How a client finds the resource and authorization endpoints. |
| PKCE S256 | How a client proves it is the same instance that started authorization. |
| Code execution | How a validated request reaches the restricted arithmetic evaluator. |

## Quick start

### 1. Install the project

You need [Node.js](https://nodejs.org/) 22.9 or newer (Node 22 LTS recommended) and Git. Check Node first:

```bash
node --version
npm --version
```

These commands work in macOS, Linux and Windows PowerShell:

```bash
git clone https://github.com/Techyzncode/node-mcp-learning-lab.git
cd node-mcp-learning-lab
npm ci
npm start
```

The server starts at **http://127.0.0.1:3000**. Keep this terminal running. Open that URL in your browser to verify the server is alive.

The default configuration works without an environment file. For custom settings, copy `.env.example` to `.env`:

**macOS / Linux / Git Bash**

```bash
cp .env.example .env
```

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

### 2. Run your first MCP client

Open a second terminal **inside the same project folder**:

```bash
npm run demo
```

Expected output (npm may print additional lines):

```text
1. Discovered protected resource and authorization metadata.
2. Registered client, generated PKCE S256 and received authorization code.
3. Exchanged code for bearer token; wrong verifier and code reuse rejected.
4. MCP initialize, list/call tools, read resource and get prompt succeeded; result = 29.
5. Revoked token; subsequent MCP request rejected.
```

Congratulations: you just connected an MCP client, completed OAuth authorization and called a tool. The demo automatically approves the **local teaching consent form** and revokes its token at the end.

### 3. Run the tests

```bash
npm test
```

Tests start a separate local server automatically. They cover the arithmetic parser, OAuth discovery, PKCE, MCP initialization, tool calls, resources, prompts and token revocation.

[View GitHub Actions runs](https://github.com/Techyzncode/node-mcp-learning-lab/actions). GitHub Actions tests the project; it does not deploy or host the server.

## How MCP works

Imagine an AI application wants to calculate something, query an API or fetch useful context. Rather than adding a custom integration for every AI application, the MCP server advertises capabilities through a common interface.

```mermaid
flowchart TD
    H["AI application (host)"] --> C["MCP client"]
    C -->|"JSON-RPC over Streamable HTTP"| S["Express: POST /mcp"]
    S --> A{"Valid bearer token?"}
    A -->|"No"| X["401 Unauthorized + discovery metadata"]
    A -->|"Yes"| M["MCP SDK"]
    M --> T["Tools"]
    M --> R["Resources"]
    M --> P["Prompts"]
    T --> E["Restricted expression evaluator"]
```

The host may use a language model to decide which tool to call. This learning lab uses a Node.js client directly, so you can learn the protocol without needing a model or an external API key.

### Follow the code

| File | What to read |
| --- | --- |
| [src/server.js](src/server.js) | Start here. Express routes, MCP server and tool registration, auth check and HTTP transport. |
| [scripts/demo.js](scripts/demo.js) | Watch the client discover, authorize, connect and call the server. |
| [src/oauth.js](src/oauth.js) | Understand well-known metadata, registration, PKCE and tokens. |
| [src/tools/repo-stats.js](src/tools/repo-stats.js) | See how a tool wraps a real API, with validation, a timeout and error handling. |
| [src/executor.js](src/executor.js) | Learn how arithmetic is tokenized, parsed and evaluated. |
| [test/lab.test.js](test/lab.test.js) | Learn how the complete flow is tested. |
| [test/repo-stats.test.js](test/repo-stats.test.js) | Learn how to test an API tool without the network. |
| [package.json](package.json) | Dependencies, Node version and npm commands. |
| [package-lock.json](package-lock.json) | Locked dependency versions for repeatable installs. |
| [environment settings](.env.example) | Local port and base URL configuration. |
| [CI workflow](.github/workflows/ci.yml) | Automatic npm install and test checks on GitHub. |

## Tools, resources and prompts

| Kind | Name or URI | What it does |
| --- | --- | --- |
| Tool | `calculate_expression` | Evaluates a restricted arithmetic expression. |
| Tool | `repo_stats` | Returns live stats for a public GitHub repository. |
| Resource | `learning://mcp/notes` | Returns read-only notes about MCP. |
| Prompt | `explain-result` | Returns a message template for explaining a calculation. |

When the client connects, it initializes the MCP session and negotiates the protocol version. Then it can discover tools with `tools/list` and call a tool using `tools/call`.

Here is an example JSON-RPC request body, shown for learning:

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "calculate_expression",
    "arguments": {
      "expression": "2 + Math.sqrt(81) * 3"
    }
  }
}
```

The result includes text content and structured data. The calculation returns `29`.

```json
{
  "expression": "2 + Math.sqrt(81) * 3",
  "result": 29
}
```

The SDK handles message framing, protocol negotiation, correlation IDs and method dispatch. The example uses stateless Streamable HTTP with JSON responses; the server creates a new transport for each POST. GET and DELETE on `/mcp` return 405 because this lab does not support persistent streaming sessions.

### How code execution works

The input first goes through the tool's Zod schema. Then the executor:

1. Splits the expression into tokens.
2. Parses operators in precedence order.
3. Evaluates numbers and approved Math functions.
4. Rejects unsupported tokens and nonfinite results.

Try changing the expression in `scripts/demo.js` and updating the expected numeric assertion.

| Accepted | Rejected |
| --- | --- |
| `2 + 3 * 4` | Arbitrary JS statements |
| `Math.sqrt(81)` | `process.exit()` |
| `Math.pow(2, 3)` | File or network operations |
| `-(1 + 2)` | Shell commands |

The evaluator has length, token count and depth limits. It does not use eval, Function, a Node VM or a shell. This is an arithmetic interpreter, **not a general-purpose JavaScript execution environment**.

## OAuth and well-known discovery

An unauthenticated client cannot call `POST /mcp`. The server tells it where to find resource metadata in the `WWW-Authenticate` header.

With the server running, try these commands:

```bash
curl -i http://127.0.0.1:3000/.well-known/oauth-protected-resource/mcp
curl -i http://127.0.0.1:3000/.well-known/oauth-authorization-server
curl -i -X POST http://127.0.0.1:3000/mcp
```

On Windows PowerShell use `curl.exe` instead of `curl`. The first two return JSON; the last returns HTTP 401.

### Endpoint reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/` | Check the server is running. |
| GET | `/.well-known/oauth-protected-resource/mcp` | Discover the resource and authorization server. |
| GET | `/.well-known/oauth-protected-resource` | Root alias for resource metadata. |
| GET | `/.well-known/oauth-authorization-server` | Discover OAuth endpoints and S256 support. |
| POST | `/oauth/register` | Register a public demo OAuth client. |
| GET | `/oauth/authorize` | Start the local authorization and consent flow. |
| POST | `/oauth/authorize/approve` | Submit the local demo consent decision. |
| POST | `/oauth/token` | Exchange the authorization code and verifier for a token. |
| POST | `/oauth/revoke` | Revoke a bearer token; returns HTTP 200. |
| POST | `/mcp` | Execute authorized MCP JSON-RPC requests. |

The well-known routes are generated JSON responses, not static configuration files.

### PKCE S256 in simple language

PKCE prevents a stolen authorization code alone from being enough to obtain a token. Think of the challenge as a fingerprint of a secret verifier. The client sends the fingerprint first and proves it owns the original verifier during token exchange.

Try this Node.js command in your terminal:

```bash
node --input-type=module -e "import { randomBytes, createHash } from 'node:crypto'; const verifier = randomBytes(32).toString('base64url'); console.log({ verifier, challenge: createHash('sha256').update(verifier).digest('base64url') });"
```

This command generates a fresh **example** verifier and challenge locally for teaching. Never log real OAuth credentials. Only S256 is accepted by the lab; plain PKCE is rejected.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as OAuth server
    participant U as Local consent
    participant M as MCP server
    C->>M: Request without token
    M-->>C: 401 + metadata URL
    C->>A: Discover endpoints and register
    A-->>C: client ID
    C->>C: Create verifier, S256 challenge and state
    C->>A: Authorization request with challenge
    A->>U: Show consent
    U->>A: Approve
    A-->>C: Redirect with code and state
    C->>A: Code + original verifier
    A->>A: Verify challenge
    A-->>C: Bearer token
    C->>M: Authenticated tools/call
    M-->>C: Tool result
    C->>A: Revoke token
```

The lab allows loopback redirect URLs only. Consent requests expire after five minutes, authorization codes after one minute and access tokens after one hour. Codes are single-use. The client checks state, verifies invalid verifiers fail and revokes its token. All in-memory data is lost on restart.

## Build your own tool

Now the fun part: create something yourself.

### Step 1 — Open the server file

Open [src/server.js](src/server.js). Find `createMcpServer()` and paste this block **inside the function, before the line `return server;`**. The file already imports Zod as `z`.

```javascript
server.registerTool(
  "greet_user",
  {
    description: "Return a personalized greeting.",
    inputSchema: {
      name: z.string().min(1).max(80)
    }
  },
  async ({ name }) => ({
    content: [
      { type: "text", text: "Hello, " + name + "!" }
    ]
  })
);
```

### Step 2 — Call your new tool

In [scripts/demo.js](scripts/demo.js), find `const listing = await client.listTools();` and paste this block immediately below it:

```javascript
const greeting = await client.callTool({
  name: "greet_user",
  arguments: { name: "MCP developer" }
});

console.log(greeting.content[0].text);
```

### Step 3 — Run it

Stop the old server with Ctrl+C. Then run:

```bash
npm start
```

In your other terminal:

```bash
npm run demo
```

Along with the normal demo output, you should now see `Hello, MCP developer!`.

Run `npm test` to check that the original behavior still works. Then add your own test for the greeting tool. To reload the server automatically while editing, use `npm run dev` instead of `npm start`.

<details>
<summary><strong>Optional: inspect tools with MCP Inspector</strong></summary>

The [official MCP Inspector](https://github.com/modelcontextprotocol/inspector) is a useful development UI for inspecting MCP servers.

```bash
npx @modelcontextprotocol/inspector
```

Choose the Streamable HTTP transport and use `http://127.0.0.1:3000/mcp` as the endpoint. Authentication is required. Inspector versions differ in how they handle OAuth and custom headers, and this local educational OAuth subset is not guaranteed to support every version. If Inspector cannot authenticate, use the bundled demo client, which is tested end to end.

</details>

### Wrap a real API

[`src/tools/repo-stats.js`](src/tools/repo-stats.js) calls GitHub's public API (no key needed) and returns live stats. Copy the file, change the URL, the input schema and the returned fields, then register it in `createMcpServer()`. Keep any API key in `.env`, never in code.

To call it, paste this block in [scripts/demo.js](scripts/demo.js) below `const listing = await client.listTools();`, then restart the server and run the demo:

```javascript
const stats = await client.callTool({
  name: "repo_stats",
  arguments: { owner: "Techyzncode", repo: "node-mcp-learning-lab" }
});

console.log(stats.content[0].text);
```

You should see the repository's name, stars, forks, open issues and language. Without a key, GitHub allows only a limited number of requests per hour.

## Fork it and make it yours

You can use this MIT-licensed source code as a starting point. Keep the copyright and MIT permission notice with copies or substantial parts of the software.

1. [Fork this repository](https://github.com/Techyzncode/node-mcp-learning-lab/fork).
2. Clone your fork using its GitHub clone URL.
3. Create a branch:

```bash
git switch -c feat/my-first-mcp-tool
npm ci
```

4. Add your own tool and test it.
5. Commit and push your branch:

```bash
git add src/server.js scripts/demo.js
git commit -m "Add my first MCP tool"
git push -u origin feat/my-first-mcp-tool
```

If you want to contribute back, open a pull request to TechyznCode. Include a short explanation of your change and how to test it.

### Project ideas

- **GitHub assistant:** list issues using GitHub's API and narrowly scoped credentials.
- **Task manager:** create and retrieve tasks.
- **Documentation server:** expose your own docs as resources.
- **Database assistant:** provide limited, parameterized, read-only queries.
- **Developer tools:** inspect local development data that users have authorized.

Start small. Add one tool at a time, define its input schema, handle errors and write a test before moving on.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Node version too old | Install Node.js 22.9+ and check `node --version`. |
| Connection refused | Start the server in the first terminal. |
| `401 Unauthorized` | The endpoint requires a valid bearer token; run the demo client. |
| `403` host/origin error | Use the configured loopback URL. Other browser origins are blocked. |
| `400 invalid_grant` | Check the code, verifier, redirect, client ID, resource, expiry and reuse. |
| `405 Method Not Allowed` | The lab expects POST on `/mcp`, not a browser GET. |
| `EADDRINUSE` | Another process is using the port. Stop it, or set both PORT and PUBLIC_BASE_URL to a free matching port in `.env`. `npm run demo` reads the same file. |
| New tool not found | Restart the server and check the registered tool name. |
| Token suddenly invalid | Restarting the server clears in-memory OAuth state. |

## Before deploying a real MCP server

The lab is intentionally local-only. It is not a complete OAuth server, a hosted ChatGPT connector or an arbitrary code runner.

For a production service, use real user authentication and consent, HTTPS, the current MCP authorization requirements, proper client and redirect validation, audience and scope checks, durable storage, expiry cleanup, CSRF and origin protection, auditing and abuse prevention. If you execute untrusted code, use a separate reviewed OS-level isolation boundary with resource limits and restricted filesystem and network access.

## Continue learning

- [TechyznCode — How MCP works and how to build a server](https://techyzncode.com/blog/how-mcp-works-build-server) — start here.
- [Official MCP documentation](https://modelcontextprotocol.org/) — protocol concepts and specifications.
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) — implementation examples.
- [OAuth authorization server metadata (RFC 8414)](https://www.rfc-editor.org/rfc/rfc8414).
- [OAuth protected resource metadata (RFC 9728)](https://www.rfc-editor.org/rfc/rfc9728).
- [PKCE (RFC 7636)](https://www.rfc-editor.org/rfc/rfc7636).

## Contributing and license

Have an improvement or a good educational example? [Open an issue](https://github.com/Techyzncode/node-mcp-learning-lab/issues) or submit a pull request. Please run `npm test` before contributing and never commit secrets, real user data or access tokens.

Released under the [MIT License](LICENSE), Copyright (c) 2026 TechyznCode. Third-party dependencies retain their own licenses.

---

<p align="center">
  <strong>Clone it. Understand it. Build something of your own.</strong><br>
  Built by <a href="https://techyzncode.com">TechyznCode</a> for developers.
</p>
