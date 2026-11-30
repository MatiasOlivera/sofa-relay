# plan.md - `007-relay-mcp-browser-session`

## Architecture

One Node.js process, bound to `127.0.0.1` only, holds one Playwright Chromium session and serves all local MCP clients through a single HTTP endpoint.

- `src/config.ts` — read the upstream URL from `--upstream` or `SOFA_RELAY_UPSTREAM`, the port from `--port` or `SOFA_RELAY_PORT` (default `3847`), and headed mode from `--headed`. Validate URL scheme and port range. Fail at startup with a generic message when the upstream is missing; never print or log configuration values.
- `src/browser.ts` — launch Chromium (headless by default, headed with `--headed`), create one browser context, navigate its page to the upstream origin, and wait for the CDN challenge to clear. Own the browser-to-Node response path: a page-exposed callback delivers status, headers, and body chunks to the request handler, with an abort callback for client disconnects. Use Playwright's `Page` type directly so tests can inject a stub page; no wrapper layer.
- `src/relay.ts` — the `http.createServer` handler. Accept only `/mcp`; buffer the request body in memory, drop headers the browser must compute, forward the rest as received, and stream SOFA's status, headers, and body to the client. Correlate concurrent requests in memory by request id and remove the entry on completion or abort. Log only generic failure messages; never log headers, body, URLs with query values, or credentials.
- `src/index.ts` — bootstrap: parse config, start the browser session, then bind the loopback server. On startup failure, exit non-zero without leaking configuration values.

Data flow: client → loopback HTTP server → browser page `fetch` to SOFA (same-origin) → status/header/body callbacks → client response. The browser context keeps the CDN-cleared cookies across requests; the relay keeps no data store.

Sequencing: config and fake-upstream test harness → relay handler against a stub page → real Playwright session → CLI wiring → full gate and real-browser check → pull request to `develop`. Issue #8 owns verification with real clients from the affected network and is not part of this change.

## Data models

None persisted. Per request only: a buffered body, a request id mapped to the active client response, and an abort callback. All are removed when the request ends. The browser context's cookie jar is browser state, not relay storage.

## API contracts

- Loopback endpoint: `GET|POST|DELETE /mcp` at `http://127.0.0.1:3847/mcp` by default; any other path returns 404. Other methods are forwarded so SOFA decides their validity.
- Request: method, body bytes, and headers forwarded as received except `host`, `connection`, `content-length`, and `transfer-encoding`. No credential is generated, rewritten, or retained.
- Response: upstream status, body bytes, and application headers forwarded back. Hop-by-hop headers, `content-encoding`, and `content-length` are dropped because the browser decodes bodies but still reports the original encoding; `set-cookie` stays in the browser jar and is not replayed. Settled by the spike and owner decision on 2026-11-29.
- Errors: startup without a valid upstream, or a browser session that cannot clear the challenge, exits non-zero with a generic message. A failed forwarded request returns a generic 502 without echoing the request.
- Upstream: a single URL supplied at startup; the browser page must share its origin. No default URL is baked in.

## Decisions

- `docs/decisions/0003-sofa-upstream-forwarding.md` records the transparent forwarding choice and the rejected MCP-server and browser-context-API options; ADR 0001 and 0002 remain the authority for stack and tooling.
- Port 3847 with an override, all-header forwarding with browser-computed exceptions, one `/mcp` path, and SSE preservation are owner decisions recorded in `spec.md`, not reopened here.
- Playwright `1.65.1` is pinned exactly from the npm registry check on 2026-11-29. No MCP SDK runtime dependency is added.

## Risks

- Headless Chromium may not clear the challenge on the affected network. Mitigation: headed fallback and real-network verification in #8.
- A browser `fetch` decodes compressed bodies but reports the upstream `content-encoding` header, and hides `set-cookie` from page scripts. Resolved by the owner decision above: drop rewritten transport headers and keep the browser's cookie jar as the session holder. The client still sees SOFA's MCP message and application headers unchanged.
- An upstream endpoint on a different origin than the challenged page would hit CORS. Mitigation: confirm the origin when the real URL is supplied; escalate rather than adding per-client work.
- Long-lived SSE GET streams and concurrent requests can leak state if callbacks are not correlated and aborted. Mitigation: request ids, awaited chunk callbacks for backpressure, and abort propagation on client close.
- Credentials could leak through error paths. Mitigation: sentinel-value tests asserting absence from logs, files, and error bodies.
- Real SOFA behaviour cannot be tested until the upstream URL is supplied. Mitigation: fake upstream for automated checks; #8 for the real endpoint.

## Assumptions

- Node 26.13.1 and pnpm 12.23.0 are available locally; Playwright 1.65.1 is the current release (source: `node --version`, `pnpm --version`, `npm view playwright version`, 2026-11-29). Verify compatibility by running the full gate after install.
- Playwright's `page.evaluate`, `page.exposeBinding`, and response events support the streaming bridge (source: Context7 Playwright docs, 2026-11-29). Verify with the spike before relying on it.
- The MCP SDK's Streamable HTTP transport defines the request and response shapes this relay forwards (source: Context7 MCP TypeScript SDK docs, 2026-11-29). Verify against the real SOFA endpoint in #8.
