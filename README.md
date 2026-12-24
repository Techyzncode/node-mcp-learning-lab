# Node MCP Learning Lab

[![MIT license](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![CI](https://github.com/Techyzncode/node-mcp-learning-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/Techyzncode/node-mcp-learning-lab/actions/workflows/ci.yml)

**An open-source educational starting point by TechyznCode.** Learn how MCP works, fork this repository, experiment with the code, and build your own MCP server under the MIT license.

A deliberately small, annotated project for understanding how a remote MCP server fits together:

- MCP over **Streamable HTTP**
- one executable **tool**
- one read-only **resource**
- one reusable **prompt**
- OAuth discovery via `.well-known`
- Dynamic Client Registration (DCR)
- Authorization Code + **PKCE S256 only**
- token exchange and revocation

> **Learning/demo code, not production authentication.** OAuth state is stored in memory, there is no real user identity provider, and the consent screen is intentionally simplistic. The code executor accepts arithmetic expressions only. The server binds to loopback only. Do not expose it to the public internet or tunnel it to an external host.

## 1. Requirements and run

Use Node.js 22.9+ (Node 22 LTS recommended).

```bash
git clone https://github.com/Techyzncode/node-mcp-learning-lab.git
cd node-mcp-learning-lab
npm ci
cp .env.example .env
npm start
```

The server listens on `http://127.0.0.1:3000` by default. On Windows PowerShell use `Copy-Item .env.example .env`. The `--env-file-if-exists` flag loads configuration when starting; the defaults work without a .env file.

In a second terminal:

```bash
npm run demo
```

This is a real SDK client, not a mocked tool. It locally auto-approves the **demo-only** consent form, proves wrong PKCE and code reuse are rejected, initializes MCP, lists and calls the tool, reads a resource, gets a prompt, revokes the token and checks that access is denied.

```bash
npm test
```

Tests start their own loopback server on an available port. They do not require the server started by `npm start`. GitHub Actions runs these tests on Node 22 for pushes and pull requests.

## 2. Understand the architecture

```text
AI application (MCP host)
        |
        | MCP client sends JSON-RPC messages
        v
POST /mcp  ---- Bearer access token check
        |
        v
StreamableHTTPServerTransport
        |
        v
McpServer
   |       |        |
 tools  resources  prompts
   |
 calculate_expression
   |
 restricted expression evaluator
```

- **Host**: the AI application the user interacts with.
- **MCP client**: the component inside the host that speaks MCP.
- **MCP server**: this Node process; it advertises tools/resources/prompts.
- **Transport**: moves MCP JSON-RPC messages. This project uses Streamable HTTP.
- **Tool**: callable action (`calculate_expression`).
- **Resource**: read-only context (`learning://mcp/notes`).
- **Prompt**: reusable message template (`explain-result`).

MCP is not the same thing as REST. The `/mcp` route carries MCP JSON-RPC messages; the SDK handles protocol framing and method dispatch.

## 3. Files

| File | Why it exists |
|---|---|
| `src/server.js` | Express app, MCP server registration, HTTP transport and auth gate |
| `src/oauth.js` | Discovery metadata and a simplified OAuth authorization-code flow |
| `src/executor.js` | Tokenizer and recursive-descent expression evaluator (no eval) |
| `scripts/demo.js` | Complete local OAuth and MCP client walkthrough |
| `test/lab.test.js` | Unit and end-to-end tests |
| `package-lock.json` | Reproducible dependency resolution |
| `.github/workflows/ci.yml` | Automated npm tests |
| `.env.example` | Local configuration |
| `package.json` | Dependencies and scripts |

## 4. The `.well-known` endpoints

Open these in your browser:

- `GET /.well-known/oauth-authorization-server`
- `GET /.well-known/oauth-protected-resource/mcp` (path-specific metadata)
- `GET /.well-known/oauth-protected-resource` (root alias)

The first document tells a client where the authorization, token, registration and revocation endpoints live, and advertises `code_challenge_methods_supported: ["S256"]`.

The second document identifies this MCP resource and the authorization server trusted to issue tokens for it.

These are **HTTP metadata endpoints**, not files sitting in a folder. The server generates the JSON at runtime.

## 5. OAuth flow (simplified)

1. Client reads authorization-server metadata.
2. Client registers using `POST /oauth/register` and receives a `client_id`.
3. Client creates a random `code_verifier`, then calculates `code_challenge = BASE64URL(SHA256(code_verifier))`.
4. Client opens `/oauth/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `code_challenge`, `code_challenge_method=S256`, and `state`.
5. User approves on the local demo consent page; the server redirects with a short-lived, one-use authorization code.
6. Client posts the code, verifier, client ID and redirect URI to `/oauth/token`.
7. Server recomputes the S256 challenge. Only a matching verifier receives a bearer token.
8. Client calls `/mcp` with `Authorization: Bearer <access_token>`.
9. Client can revoke the token using `POST /oauth/revoke`.

The lab accepts loopback HTTP redirect URIs only. Authorization requests expire in five minutes, codes in one minute and access tokens in one hour. Client IDs, consent requests, codes and tokens use in-memory maps. An explicitly supplied resource must match the MCP endpoint. This is an educational OAuth subset, not a complete OAuth/MCP authorization implementation.

The project intentionally has no `/oauth/revoke` response body. Successful revocation returns HTTP 200, including for an unknown token.

### Important production gaps

A real deployment must use a trusted identity provider or a carefully reviewed OAuth authorization server, durable storage, TLS, secure client/redirect validation, CSRF protections, rate limits, audit logs, token audience validation, expiry/rotation policies, and proper user authentication/consent. This demo's in-memory tokens disappear on restart. Do not treat it as a complete OAuth provider.

## 6. Test discovery and the auth gate

```bash
curl -i http://127.0.0.1:3000/.well-known/oauth-authorization-server
curl -i http://127.0.0.1:3000/.well-known/oauth-protected-resource
curl -i -X POST http://127.0.0.1:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl-test","version":"1.0"}}}'
```

The last request should receive `401` because no bearer token was supplied.

## 7. Test the OAuth flow manually

Register a client (replace the redirect URI with a callback server you control):

```bash
curl -X POST http://127.0.0.1:3000/oauth/register \
  -H "Content-Type: application/json" \
  -d '{"client_name":"local-test","redirect_uris":["http://localhost:4321/callback"]}'
```

For the rest of the flow, generate a cryptographically random verifier and S256 challenge in your client. Do not reuse verifiers. Open the authorize URL in a browser, approve, capture the `code` at the callback, and exchange it at `/oauth/token`.

## 8. Connect with MCP Inspector

After obtaining a valid bearer token, use the MCP Inspector's HTTP connection mode and configure the authorization header if your Inspector version supports it. The MCP endpoint is:

```text
http://127.0.0.1:3000/mcp
```

The Inspector is useful because it lets you inspect tool discovery and invoke tools without building your own MCP client first.

## 9. Learn by changing one thing at a time

1. Change the tool description and observe the tool list in Inspector.
2. Add a second tool with a Zod input schema.
3. Change the resource text and read it from the client.
4. Add a prompt argument and inspect the returned prompt messages.
5. Send a wrong `code_verifier`; observe `invalid_grant`.
6. Try `code_challenge_method=plain`; observe that authorization is rejected.
7. Revoke a token, then call `/mcp` again; observe `401`.

## 10. Why code execution is intentionally restricted

The tool is named `calculate_expression`, not `run_any_javascript`. It tokenizes numbers, operators, parentheses and selected Math functions, then parses addition/subtraction, multiplication/division/remainder and unary expressions in precedence order. Each stage returns a numeric value. Only approved Math functions may be invoked. Input length, token count and nesting depth are bounded; nonfinite results are rejected. There is no eval, Function, VM, shell, filesystem or network execution.

Supported: `2+3*4`, `Math.sqrt(81)`, `Math.pow(2,3)`, `-(1+2)`.
Not supported: JS statements, variables, imports, object access, exponent operator or arbitrary functions.

For a genuine untrusted-code runner, use separate OS-level isolation, CPU/memory/time quotas, no network by default, a read-only filesystem and strict cleanup. A Node VM alone is not a security boundary.

## 11. Trace an actual tool call (JSON-RPC)

The SDK client in scripts/demo.js sends an initialization request, negotiates the version and sends the initialized notification. Then it asks for tools and calls one. These are example message bodies (the current SDK chooses the negotiated protocol version):

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
```

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"calculate_expression","arguments":{"expression":"2 + Math.sqrt(81) * 3"}}}
```

A successful result contains text content and structuredContent with expression and numeric result 29. JSON-RPC IDs correlate each response with its request; notifications have no ID. The HTTP client sends the bearer token in the Authorization header, Content-Type application/json, and accepts application/json and text/event-stream. The SDK manages protocol details for you.

```mermaid
sequenceDiagram
    participant C as MCP client
    participant S as Express /mcp
    participant O as OAuth token store
    participant M as MCP SDK
    participant E as Expression evaluator
    C->>S: POST tools/call + Bearer token
    S->>O: Validate access token
    O-->>S: Valid or invalid
    S->>M: handleRequest
    M->>M: Match registered tool and validate schema
    M->>E: executeExpression
    E-->>M: Numeric result
    M-->>C: JSON-RPC result
```

This lab uses stateless Streamable HTTP with JSON responses. Each POST builds a fresh transport and server. GET and DELETE return 405 because this lab has no persistent streaming sessions to open or terminate.

## 12. Understand OAuth and PKCE with the demo

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Authorization server
    participant U as Local demo consent
    participant M as MCP resource
    C->>M: POST without token
    M-->>C: 401 + resource metadata URL
    C->>A: Fetch metadata and register
    A-->>C: client_id
    C->>C: Generate verifier and SHA-256 challenge
    C->>A: Authorize with challenge and state
    A->>U: Display demo consent
    U->>A: Approve
    A-->>C: Redirect with code and state
    C->>A: Code and original verifier
    A->>A: Recompute challenge and compare
    A-->>C: Access token
    C->>M: Authenticated tools/call
```

PKCE binds the authorization code to the client instance that generated the secret verifier. The challenge is not the verifier. An intercepted code alone does not allow token exchange. The client checks state to correlate its callback. Read the following code in scripts/demo.js and reproduce it with node:

```js
import { randomBytes, createHash } from "node:crypto";
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
```

Authorization codes, access tokens and PKCE verifiers have different responsibilities. A code is a single-use intermediate credential. A bearer token is what authorizes calls to /mcp. Never print real tokens or commit them. This lab stores no durable user accounts. Consent is demonstrative and cannot identify a real user.

## 13. Debugging and checkpoints

| Symptom | What to inspect |
|---|---|
| 401 Unauthorized | Bearer header, token expiry and revocation; inspect WWW-Authenticate |
| 403 Unexpected host/origin | Use 127.0.0.1 and the configured port; browser origins other than the configured origin are blocked |
| 400 invalid_grant | Verify code, matching client ID/redirect URI, verifier, resource, expiry and reuse |
| 405 GET or DELETE | Stateless lab accepts MCP POST only |
| Tool not listed | Check registerTool name and MCP initialization |
| Tool error | Inspect input validation and arithmetic grammar |
| EADDRINUSE | Change PORT and PUBLIC_BASE_URL together |
| Tokens suddenly invalid | Restarting the process clears in-memory state |

Recommended learning order: run the tests, read server.js from the HTTP handler downward, add a simple tool, trace demo.js, then read oauth.js and executor.js. Use debugger breakpoints at handleMcp, the tool callback, and the token exchange handler.

## 14. Production boundary

Publishing source code on GitHub is different from deploying the service. This local-only lab is deliberately **not** a public ChatGPT MCP connector. For a remote connector, redesign around a real authorization server and authenticated users, HTTPS, current MCP authorization requirements, secure token audience and scope handling, durable storage with cleanup, abuse prevention, origin validation, CSRF protection and reviewed execution isolation. The sample does not implement refresh tokens, production consent, persistent identities, or all client registration/revocation policies.

## 15. Fork it and build your own MCP server

This project is yours to learn from and adapt. You don't need to ask us before cloning or modifying it. Keep the MIT copyright and permission notice with copies or substantial portions of the software.

1. Click **Fork** on [GitHub](https://github.com/Techyzncode/node-mcp-learning-lab), or clone the upstream repository to experiment locally.
2. Clone your fork, replace YOUR_USERNAME with your GitHub username, and create a feature branch:

```bash
git clone https://github.com/YOUR_USERNAME/node-mcp-learning-lab.git
cd node-mcp-learning-lab
git switch -c feat/my-first-mcp-tool
npm ci
```

3. Open `src/server.js` and find `createMcpServer()`. Below the existing tool registration, add a second tool before the function returns the server. The existing imports already include Zod.

```js
server.registerTool(
  "greet_user",
  {
    description: "Return a personalized greeting.",
    inputSchema: { name: z.string().min(1).max(80) }
  },
  async ({ name }) => ({
    content: [{ type: "text", text: `Hello, ${name}!` }]
  })
);
```

4. Start the server with `npm start`. In another terminal run `npm run demo` to confirm the original client flow is still working. In `scripts/demo.js`, after `client.listTools()`, add a call to your new tool:

```js
const greeting = await client.callTool({
  name: "greet_user",
  arguments: { name: "MCP developer" }
});
console.log(greeting.content);
```

5. Run `npm test`, add an assertion for your new tool, and commit your changes.
6. Push your branch to your fork with `git push -u origin feat/my-first-mcp-tool`. If your fork has GitHub Actions enabled, CI can run your tests.

### What to build next

- A GitHub issue tool using the GitHub API and narrowly scoped credentials.
- A task tracker with tools to list and create tasks.
- A read-only database query tool with strict parameterization and access controls.
- A documentation assistant exposing your own files as MCP resources.

Start small, use schemas and handle errors. Add authentication and authorization appropriate to the data and operations before exposing any real service. Never publish credentials or expose the local demo OAuth server as a remote production connector. GitHub Actions verifies code; it does not deploy or host the MCP endpoint.

## Contributing

Bug reports, fixes, documentation improvements and educational examples are welcome. Keep changes small, explain what you changed, and make sure `npm test` passes before opening a pull request. Do not include private data, credentials, or real user tokens.

## License

[MIT License](LICENSE) — Copyright (c) 2026 TechyznCode. You may use, copy, modify, distribute and build on this software subject to the license terms. It is provided as-is, without warranty. Third-party dependencies retain their own licenses.

## Official references

- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [MCP server concepts and transports](https://ts.sdk.modelcontextprotocol.io/server)
- [MCP authorization tutorial](https://modelcontextprotocol.org/docs/2026-07-28/tutorials/security/authorization)
- [OAuth 2.0 Authorization Server Metadata (RFC 8414)](https://www.rfc-editor.org/rfc/rfc8414)
- [OAuth 2.0 Protected Resource Metadata (RFC 9728)](https://www.rfc-editor.org/rfc/rfc9728)
- [OAuth 2.0 PKCE (RFC 7636)](https://www.rfc-editor.org/rfc/rfc7636)
