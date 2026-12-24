import crypto from "node:crypto";

const clients = new Map();
const authorizationCodes = new Map();
const accessTokens = new Map();

const b64url = (value) => Buffer.from(value).toString("base64url");
const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

export function createOAuthRouter(app, baseUrl) {
  // OAuth Authorization Server Metadata (RFC 8414-style endpoint).
  app.get("/.well-known/oauth-authorization-server", (_req, res) => {
    res.json({
      issuer: baseUrl,
      registration_endpoint: `${baseUrl}/oauth/register`,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      revocation_endpoint: `${baseUrl}/oauth/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["mcp:tools"]
    });
  });

  // Protected Resource Metadata (RFC 9728).
  app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"], (_req, res) => {
    res.json({
      resource: `${baseUrl}/mcp`,
      authorization_servers: [baseUrl],
      bearer_methods_supported: ["header"],
      scopes_supported: ["mcp:tools"]
    });
  });

  // Dynamic Client Registration (simplified, in-memory demo).
  app.post("/oauth/register", (req, res) => {
    const { redirect_uris, client_name } = req.body ?? {};
    if (!Array.isArray(redirect_uris) || redirect_uris.length === 0 ||
        redirect_uris.some((uri) => !isLoopbackRedirect(uri))) {
      return res.status(400).json({ error: "invalid_redirect_uri" });
    }
    const client_id = crypto.randomUUID();
    clients.set(client_id, { redirect_uris, client_name: client_name ?? "Learning client" });
    res.status(201).json({
      client_id,
      client_name: client_name ?? "Learning client",
      redirect_uris,
      token_endpoint_auth_method: "none"
    });
  });

  // Authorization Code + PKCE S256. A real server must authenticate/consent
  // the resource owner here. This demo uses an explicit local approval page.
  app.get("/oauth/authorize", (req, res) => {
    const { response_type, client_id, redirect_uri, code_challenge,
      code_challenge_method, state, resource, scope } = req.query;
    const client = clients.get(client_id);
    if (response_type !== "code" || !client ||
        (resource !== undefined && resource !== `${baseUrl}/mcp`) ||
        (scope !== undefined && scope !== "mcp:tools") ||
        !client.redirect_uris.includes(redirect_uri) ||
        code_challenge_method !== "S256" ||
        typeof code_challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code_challenge)) {
      return res.status(400).send("Invalid authorization request. PKCE S256 is required.");
    }

    const pendingId = crypto.randomUUID();
    app.locals.pendingAuthorizations ??= new Map();
    app.locals.pendingAuthorizations.set(pendingId, {
      client_id, redirect_uri, code_challenge, state, expiresAt: Date.now() + 300_000
    });

    res.type("html").send(`<!doctype html>
      <html><head><meta charset="utf-8"><title>Local OAuth consent</title></head>
      <body style="font:16px system-ui;max-width:620px;margin:48px auto">
        <h1>Authorize learning client?</h1>
        <p>This local demo client requests access to <code>mcp:tools</code>.</p>
        <form method="post" action="/oauth/authorize/approve">
          <input type="hidden" name="pending_id" value="${pendingId}">
          <button name="decision" value="approve">Approve</button>
          <button name="decision" value="deny">Deny</button>
        </form>
      </body></html>`);
  });

  app.post("/oauth/authorize/approve", (req, res) => {
    const { pending_id, decision } = req.body ?? {};
    const pending = app.locals.pendingAuthorizations?.get(pending_id);
    if (!pending || pending.expiresAt < Date.now()) return res.status(400).send("Authorization request expired.");
    app.locals.pendingAuthorizations.delete(pending_id);
    const redirect = new URL(pending.redirect_uri);
    if (decision !== "approve") {
      redirect.searchParams.set("error", "access_denied");
    } else {
      const code = b64url(crypto.randomBytes(32));
      authorizationCodes.set(code, { ...pending, expiresAt: Date.now() + 60_000 });
      redirect.searchParams.set("code", code);
    }
    if (pending.state) redirect.searchParams.set("state", pending.state);
    res.redirect(redirect.toString());
  });

  app.post("/oauth/token", (req, res) => {
    const { grant_type, code, redirect_uri, client_id, code_verifier, resource } = req.body ?? {};
    res.set("Cache-Control", "no-store");
    if (grant_type !== "authorization_code") {
      return res.status(400).json({ error: "unsupported_grant_type" });
    }
    const saved = authorizationCodes.get(code);
    if (!saved || saved.expiresAt < Date.now()) {
      authorizationCodes.delete(code);
      return res.status(400).json({ error: "invalid_grant" });
    }
    if (saved.client_id !== client_id || saved.redirect_uri !== redirect_uri ||
        (resource !== undefined && resource !== `${baseUrl}/mcp`) ||
        typeof code_verifier !== "string" || code_verifier.length < 43 ||
        code_verifier.length > 128 ||
        !/^[A-Za-z0-9._~-]+$/.test(code_verifier) ||
        b64url(sha256(code_verifier)) !== saved.code_challenge) {
      return res.status(400).json({ error: "invalid_grant" });
    }
    authorizationCodes.delete(code); // Authorization codes are single-use.
    const access_token = b64url(crypto.randomBytes(32));
    accessTokens.set(access_token, { client_id, expiresAt: Date.now() + 3600_000 });
    res.json({ access_token, token_type: "Bearer", expires_in: 3600, scope: "mcp:tools" });
  });

  app.post("/oauth/revoke", (req, res) => {
    // RFC 7009-style behavior: respond 200 even if the token is unknown.
    accessTokens.delete(req.body?.token);
    res.status(200).send();
  });

  return { isTokenValid };

  function isTokenValid(token) {
    const record = accessTokens.get(token);
    if (!record || record.expiresAt < Date.now()) {
      accessTokens.delete(token);
      return false;
    }
    return true;
  }
}


// This lab permits only local callback URLs; it is not a production DCR policy.
function isLoopbackRedirect(value) {
  try {
    const uri = new URL(value);
    return typeof value === "string" && uri.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(uri.hostname) &&
      !uri.username && !uri.password && !uri.hash;
  } catch {
    return false;
  }
}
