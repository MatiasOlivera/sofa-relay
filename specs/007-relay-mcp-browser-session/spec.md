# spec.md - `007-relay-mcp-browser-session`

## Context

Issue [#7](https://github.com/MatiasOlivera/sofa-relay/issues/7) asks for one local relay that lets unattended MCP clients reach SOFA from networks where the CDN challenges non-browser clients before SOFA's authentication runs. The accepted direction ([ADR 0001](../../docs/decisions/0001-technical-direction.md)) fixes TypeScript on Node.js 26, an npm CLI, MCP Streamable HTTP on loopback, and an automated browser session; [ADR 0002](../../docs/decisions/0002-scaffold-tooling.md) fixes the toolchain. Issue #6 delivered the scaffold. `SCOPE.md` sets the boundary: SOFA is the only upstream, credentials stay with the client, and no per-client work is allowed.

## User stories

- As a coding-agent user on an affected network, I want to point my client at one local URL and keep using SOFA's contribution tools without stepping through a browser.
- As a user with several agent clients, I want one relay process to serve all of them without client-specific wrappers or configuration.
- As a user who supplies credentials to my client, I want the relay to pass them to SOFA unchanged and keep no copy of them.
- As a maintainer, I want SOFA's answers to reach the client unchanged so the relay adds no behavior of its own.

## Acceptance criteria (BDD)

```gherkin
Scenario: A client uses SOFA through the relay from an affected network
  Given the relay is running on the local machine with SOFA configured as its only upstream
  And the machine is on a network where the CDN challenges non-browser clients
  When an MCP client sends a contribution request to the relay's loopback URL
  Then SOFA receives the request and performs the contribution
  And no human browser step is required

Scenario: One relay serves several clients
  Given two different MCP clients are each configured with the same relay URL
  When both clients send requests at the same time
  Then each receives its own correct SOFA response
  And neither client needed relay-specific software or settings

Scenario: The response is returned unchanged
  Given a client sends an MCP request with a distinctive body and header values
  When SOFA answers with a given status, headers, and body
  Then the client receives that status, those application headers, and that body byte for byte
  And headers the browser necessarily rewrites are not replayed
  And streaming responses remain streaming for the client

Scenario: Credentials are forwarded and not retained
  Given a client sends a request carrying a credential value
  When the relay completes the request
  Then SOFA received the same credential value from that request
  And the credential does not appear in the relay's logs, output, or files
  And the relay holds no credential after the request ends

Scenario: No state survives a restart
  Given a client has made one successful request through the relay
  When the relay is stopped and started again
  Then the next client request succeeds without any migration or setup step
  And no data store was created by the relay

Scenario: The relay is local only
  Given the relay is running
  When another machine on the network tries to connect to its port
  Then the connection is refused
```

## Approach decisions

The following choices were settled with the owner on 2026-11-29:

- Forwarding: a transparent HTTP bridge that carries each MCP request through a browser-side `fetch` and streams SOFA's response back unchanged. Rejected: an MCP SDK server plus client (re-serializes responses and duplicates MCP behavior) and Playwright `context.request` (Context7 docs confirm it uses Node's HTTP stack, so it would still be challenged at the CDN edge; ADR 0001 already rejected plain HTTP with cookies).
- Upstream: supplied at startup through `--upstream <url>` with `SOFA_RELAY_UPSTREAM` as fallback; no default URL is baked in. SOFA remains the only upstream.
- Loopback: bind `127.0.0.1:3847` by default, overridable with `--port` / env var.
- Browser: headless Chromium clears the CDN challenge automatically; a headed mode is available as a fallback. No human browser step per request.
- Headers: forward the client's request headers as received, except headers the browser must compute (`host`, `connection`, `content-length`). Credentials are never originated, stored, or logged.
- Endpoint: a single `/mcp` path on loopback; SOFA's status, application headers, and body are returned as received, including streamed SSE responses. Transport headers the browser rewrites (`content-encoding`, `content-length`, and hop-by-hop headers) are dropped, and `set-cookie` stays in the browser session. Owner decision 2026-11-29 after a browser spike confirmed the behaviour.

## Constraints

- [ ] Non-functional: loopback-only binding; credentials never originated, stored, or logged; stateless between requests; SOFA's response unchanged; no data store.
- [ ] Integration: one MCP Streamable HTTP endpoint at `/mcp` on loopback port 3847 (overridable); one upstream SOFA MCP endpoint supplied by flag or env var; one browser-capable session shared by all clients.
- [ ] Out of scope: SOFA features and data, credential issuance or storage, per-client wrappers, other upstreams, and user-facing docs (#9). Real-client verification belongs to #8.

## Assumptions

- SOFA's endpoint speaks MCP Streamable HTTP. Source: issue #7, ADR 0001, and the owner's endpoint decision; verify against the real endpoint when it is supplied at runtime and in #8.
- Headless Chromium passes the CDN challenge without interaction. Source: owner decision 2026-11-29; ADR 0001 still records detection risk, so verify on the affected network in #8.
- A browser-side `fetch` can stream its response back to Node through a Playwright binding. Source: Context7 Playwright docs (`page.evaluate`, `page.exposeBinding`, response events); verify with a focused spike test before implementation.
