# Scaffold tooling and package name

- Status: accepted
- Deciders: MatiasOlivera (owner)
- Date: 2026-11-29

## Context and Problem Statement

The technical direction fixes TypeScript on Node.js LTS and npm CLI delivery, but leaves the package name and concrete tooling open. Issue #6 needs both to establish the verification gate required by the agent conventions, and #9 needs a settled package name before writing install instructions.

## Decision Drivers

- One settled npm package name before user-facing documentation.
- A single full gate covering build, lint, test, and format checks.
- A small dependency surface for a greenfield scaffold.
- A toolchain that stays coherent with the official MCP TypeScript SDK and Playwright planned for #7.
- Node.js 26 LTS as recorded in the technical direction.

## Considered Options

| Option                                | Outcome                                                           | Cost                                |
| ------------------------------------- | ----------------------------------------------------------------- | ----------------------------------- |
| `@matiasolivera/sofa-relay`           | Chosen: publish rights guaranteed under the user scope            | Longer install command              |
| `sofa-relay`                          | Lost: unregistered but unguarded against squatting                | Shorter install command             |
| Oxlint + Oxfmt + Vitest               | Chosen: one VoidZero toolchain, fast, Prettier-compatible output  | Oxfmt is pre-1.0                    |
| Biome + Vitest                        | Lost: stable major version but separate vendor                    | Two vendors, similar capability     |
| ESLint + typescript-eslint + Prettier | Lost: largest ecosystem but TypeScript must stay below 6.1        | More dependencies and config        |
| Node's built-in test runner           | Lost: sufficient for #6 but thin mocking for #7                   | No extra dependency                 |
| pnpm                                  | Chosen: fast, strict resolution, exact version pinned in manifest | Extra install step for contributors |
| npm                                   | Lost: zero setup but slower and permissive resolution             | Already bundled with Node 26        |
| Yarn 4                                | Lost: smaller ecosystem and an extra install step                 | Same setup cost as pnpm             |
| Bun                                   | Lost: rejected by the technical direction                         | Runtime choice, not just tooling    |

## Decision Outcome

Publish as **`@matiasolivera/sofa-relay`** with the `sofa-relay` bin. Use TypeScript 7.0.2, Oxlint 1.95, Oxfmt 0.80, and Vitest 5.1.2, pinned exactly, with `engines.node` set to `26.x` and a committed `pnpm-lock.yaml`. pnpm 12.23.0 is pinned through the `packageManager` field, which pnpm itself honours. Corepack is no longer bundled with Node 26, so contributors install pnpm or Corepack themselves. Generated artifacts (`node_modules`, `dist`, `coverage`, `*.tsbuildinfo`) are gitignored.

The full gate is `pnpm run verify`: `lint`, `format:check`, `build`, then `test`. Individual scripts serve as focused checks. Pre-existing documentation files are excluded from the format check so the gate does not rewrite files outside this change.

### Positive Consequences

- One vendor covers linting, formatting, and testing, including Vitest-aware lint rules.
- A single command satisfies the full-gate requirement before review.
- Strict dependency resolution keeps undeclared dependencies from passing locally.
- #9 inherits a settled install command.

### Negative Consequences

- Oxfmt is a pre-1.0 formatter; TypeScript 7 is a new compiler. Fall back to TypeScript 6.0.3 if the gate exposes an incompatibility.
- Type-aware linting is not enabled; it would need an additional backend and follows TypeScript 7 configuration rules.
- Corepack is no longer bundled with Node 26; contributors must install pnpm or Corepack themselves.
- Pre-existing documents are not covered by the format check.
