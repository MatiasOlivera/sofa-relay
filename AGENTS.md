# AGENTS.md

Operational rules for coding agents in sofa-relay.

## Shared conventions

Follow the shared [workflow](https://github.com/MatiasOlivera/standards/blob/develop/docs/workflows/README.md) alongside these local rules. Repo conventions defer to `MatiasOlivera/standards`; file cross-project issues there and project issues here.

## For changes

- Update agent-facing docs in the same pull request when they are invalidated.

## Safety

- Never commit or log credentials; the relay forwards them, so they must stay out of the repository and out of command output.

## Verification

- Run focused checks on changed files while implementing.
- Run the full gate before the first local review, and again before the pull request only when review feedback changed code.
- No verification gate exists yet (the repository is documentation-only and no technical direction is chosen); that is the recorded deviation until #2 lands.

## Docs

- Do not add pointers or link stubs from human-facing docs to other repository documents. `SCOPE.md` is read directly as the scope authority.
- `README.md` is for people using the project, not contributors; do not modify it without explicit authorization.

## Version control

- Branch names follow Conventional Branch (`<type>/<[ref-]slug>`); use `mo-renaming-branches` when a branch needs renaming.
- Git Flow: pull requests target `develop`; only releases target `main`.
