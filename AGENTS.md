# AGENTS

Use function declarations (`function foo() {}`) for top-level definitions.
Reason: clearer stack traces (stable function names after build/minify).

Place high-level, command-rendered UI in `src/pages` and reusable UI building blocks in `src/components`.

Hooks: use a single options object with named parameters (no positional args).

Define theme colors in `src/config/schema.ts` using the Catppuccin palette.

Define app environment variables in `src/core/environment.ts`. Read them through
`Settings` in `src/config`; React components receive view settings only.

Read `node_modules/effect/AGENTS.md` in full before writing Effect code. Keep I/O,
validation, cancellation and lifetimes in Effect; run Effects only at Bun,
OpenTUI, test or other host boundaries. Use Effect Schema for data contracts.
Editor requests are owned by the terminal session's Effect Atom registry.

Run the unit, eval and PTY suites with local fixtures. Do not use live provider
credentials for routine verification.

