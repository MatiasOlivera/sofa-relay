# Technical direction

- Status: accepted
- Deciders: MatiasOlivera (owner)
- Date: 2026-11-29

## Context and Problem Statement

`sofa-relay` has an agreed scope but no recorded implementation choices. Without a direction, implementers would pick language, runtime, delivery, and upstream integration independently, producing a relay that works for one client or one network and not others. The scope settles the relay's boundary but leaves these choices open, so the direction must be fixed before implementation starts.

## Decision Drivers

- Agent clients on affected networks must reach SOFA through a session that passes the CDN's browser challenge.
- One relay instance serves every client on a developer's machine; per-client work is out of scope.
- Credentials are forwarded as received and never originated, stored, or logged.
- SOFA's API is the relay's boundary; the relay adds nothing beyond forwarding.
- Setup for coding-agent users must stay low; stateless, transparent forwarding is preferred.
- Implementers need a stable basis for libraries, tooling, and delivery.

## Considered Options

| Option                                      | Outcome                                                        | Cost                                          |
| ------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| TypeScript on Node.js LTS                   | Chosen: official MCP SDK and browser library both target Node   | Requires a Node install                       |
| Python                                      | Lost: two SDK ecosystems to align, less natural CLI delivery    | Extra integration work                        |
| Go                                          | Lost: strong packaging, weak browser automation support         | Community bindings                            |
| Bun / Deno                                  | Lost: unproven support for this SDK and browser combination     | Ecosystem risk                                |
| npm-distributed CLI on the developer's machine | Chosen: lowest setup, matches the one-local-relay scope      | No single-file artifact                       |
| Standalone binary                           | Lost: adds a build and release pipeline, still ships a browser  | Packaging burden                              |
| Container                                   | Lost: wrong unit for a relay on a developer's machine          | Heavier operation                             |
| MCP Streamable HTTP on loopback             | Chosen: replaces SOFA's HTTP endpoint for all clients          | Port management, loopback-only binding        |
| stdio subprocess                            | Lost: ties one relay process to one client                     | Defeats the shared instance                   |
| Both transports                            | Lost: extra configuration surface with no scope benefit        | More surface to maintain                      |
| Automated browser session                   | Chosen: passes the challenge without user steps                | Browser download, memory, detection risk      |
| Attach to the user's browser                | Lost: user setup and browser-specific session state            | Fragile across browsers                       |
| Plain HTTP client with cookies              | Lost: likely still challenged at the CDN edge                  | Does not satisfy the boundary constraint      |

## Decision Outcome

Chosen option: **TypeScript on Node.js LTS, delivered as a local npm CLI, exposing MCP Streamable HTTP on loopback and driving an automated browser session to SOFA**, because it is the combination that satisfies the browser-challenge, one-instance, low-setup, and forward-only constraints without per-client work. Node.js 26 was the active LTS at the time of the decision; the official MCP TypeScript SDK and Playwright document Streamable HTTP servers and browser-context requests respectively.

The relay is stateless between requests and has no data store. Credentials are used only for the request that carries them, are held in memory for that request, and are never originated, stored, or logged by the relay. SOFA is the only upstream, and its responses are returned unchanged. One instance on a developer's machine serves all of that machine's agent clients, and the relay accepts connections only from the local machine.

### Positive Consequences

- One install serves every agent client on the machine.
- No credential persistence, reducing exposure.
- Transparent forwarding keeps SOFA as the source of features and data.
- A locked LTS runtime and official SDKs limit dependency churn.

### Negative Consequences

- A browser binary must be downloaded and run on each machine.
- Headless detection may require a headed browser on some networks.
- Node.js must be installed by the user.
- The single local instance is a single point of failure for that machine's clients; the scope already accepts this trade-off.
- Whether every named client can be pointed at a local HTTP endpoint is not yet verified; the implementation issue owns that check.
