# SOFA upstream forwarding

- Status: accepted
- Deciders: MatiasOlivera (owner)
- Date: 2026-11-29

## Context and Problem Statement

ADR 0001 settled the language, delivery, transport, and the need for an automated browser session, but did not settle how an MCP request travels from a local client to SOFA and back. The relay's defining constraints are that SOFA's response reaches the client unchanged, credentials are forwarded but never retained, and no second MCP implementation appears in the relay. Without a decision here, an implementer could build a relay that works yet rewrites responses or duplicates SOFA's protocol behavior.

## Decision Drivers

- SOFA's response must reach the client as received, including streamed responses.
- The relay must add no features or data of its own and must stay stateless between requests.
- Credentials come from the client and must not be originated, stored, or logged by the relay.
- One instance serves every client on a machine, so no per-client implementation is acceptable.
- Setup and maintenance cost should stay low.

## Considered Options

| Option                                               | Outcome                                                                  | Cost                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Transparent forwarding through the browser session   | Chosen: preserves the upstream response and adds no MCP behavior         | Requires a browser-to-relay response path and stream support |
| MCP server in the relay with a browser-backed client | Lost: re-serializes responses and duplicates MCP semantics               | More code and a second protocol implementation to maintain   |
| Browser-context API request client                   | Lost: uses the runtime's HTTP stack, so the CDN challenge likely remains | Does not satisfy the browser-challenge constraint            |

## Decision Outcome

Chosen option: **transparent forwarding through the browser-capable session**, because it is the only option that satisfies response fidelity and the "adds nothing beyond its boundary" constraint at once. The relay carries client requests and upstream responses without interpreting or rebuilding MCP messages; it leaves session identity, features, and data to SOFA, holds credentials only for the request that carries them, and exposes one shared local endpoint to all clients.

### Positive Consequences

- SOFA remains the only source of behavior and data.
- No second MCP implementation to keep compatible with SOFA.
- No credential persistence or protocol-level state in the relay.
- One local endpoint serves every client without per-client work.

### Negative Consequences

- Streaming a browser response back to the client needs a dedicated path and careful cleanup.
- The relay depends on a browser binary and on the page sharing an origin with the upstream.
- Some response headers are rewritten by the browser and need explicit reconciliation to keep the client's view faithful; this is verified before implementation.
- A single shared browser session keeps the accepted trade-off of shared session state and a single point of failure.
