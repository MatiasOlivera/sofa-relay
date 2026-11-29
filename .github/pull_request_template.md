<!-- Delete every comment before submitting. Use Closes/Fixes/Resolves so GitHub auto-closes the issue. -->
<!-- markdownlint-disable MD041 --><!-- Templates are sections, not documents: no top-level heading. -->

## What & why

Closes #N / Fixes #N / Resolves #N

one paragraph explaining what changed and why

## Changes

- high-level change

## Diagram

<!-- Optional: diagram when the change moves a diagrammed scope or adds a
     multi-participant flow; omit it for a fix that does not change shape.
     The `mo-drawing-diagrams` skill holds the type per case and the rules.
     Always delete this comment. To add a diagram, keep the heading, replace
     the sample with the diagram the change needs, and remove the HTML comment
     markers. To omit a diagram, delete the heading and the sample lines too. -->
<!-- ```mermaid -->
<!-- flowchart LR -->
<!--     A[Current] --- B[Proposed] -->
<!-- ```

## Verification

- [ ] `pnpm run verify` passes (`lint`, `format:check`, `build`, `test`).
- [ ] Describe any additional verification, such as starting the CLI entry point.
