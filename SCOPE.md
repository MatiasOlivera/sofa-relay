# sofa-relay — project scope

## Purpose

Unattended coding-agent clients on affected networks cannot reach SOFA's MCP service: the CDN edge challenges non-browser clients before SOFA's authentication runs, while a browser session passes. Agents need SOFA's contribution flows (posts, votes, verifications) without a human stepping through a browser each time. This matters because it blocks agent-side contribution entirely on those networks.

## System overview

sofa-relay is a single local relay that coding-agent clients connect to in place of the remote SOFA endpoint. It accepts an MCP request from a client, carries it through a browser-capable session to SOFA, and returns SOFA's response unchanged; it is the shared front door for all such clients, not a capability each client wires up on its own. Its boundary is SOFA's API.

In scope:
- the request/response path between agent clients and SOFA;
- the browser-capable session that makes that path work on affected networks.

Out of scope:
- SOFA's own features and data;
- credential issuance, OAuth (Open Authorization) consent, and keyring storage, which stay with the client;
- per-client wrappers and client-specific configuration;
- proxying to any service other than SOFA.

## User characteristics

The people affected are coding-agent users — including users of OpenCode, Kilo Code, Cursor, Codex, and Copilot CLI — and maintainers. The owner decides what is in and out of scope.

## Design constraints

Must hold true: one relay instance serves all clients; credentials are forwarded as received and never originated, stored, or logged; the relay adds nothing beyond its boundary. Preferred: stateless operation and transparent forwarding.

These pull against each other. A single shared instance buys low setup and one place to fix connectivity, but costs per-client isolation — clients share session state and rate limits and cannot carry distinct policies — and makes the relay a single point of failure: if it is down, every client loses SOFA. Per-client instances would buy isolation but cost the setup and maintenance already rejected here. The shared-instance choice is the recorded decision.

## Verification approach

Observable evidence: an existing coding-agent client can use SOFA tools through the relay from this network. Evidence the boundary is wrong: the CDN starts passing non-browser clients, removing the relay's reason to exist, or a needed change repeatedly requires SOFA-side features or per-client integration.

A proposed change belongs when all three hold: it helps an MCP-speaking agent client reach SOFA from a network where the browser challenge blocks it; it leaves SOFA's features and data, and the client's credentials and configuration, where they already belong; and it is one change that works for all clients rather than per-client work. If any fails, the change belongs to SOFA or to the client.
