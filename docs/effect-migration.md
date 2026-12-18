# Scute Effect migration ledger

Base: `5620ca59bb35e38823eeae1c6938663837792f1e` (`effect_ts`), clean `effect-ts-scute`.

| Surface | Baseline contract and resources | Current owner |
| --- | --- | --- |
| `bin/scute`, `src/index.ts`, `src/commands/*` | CLI grammar, optional config flag, shell script on stdout, build TUI consumes arguments/readline, config diagnostic | Process runtime; renderer, application context and output scoped to one command |
| `src/config/*`, `src/core/environment.ts`, `.env.template`, `configs/*` | YAML and process/dotenv precedence; defaults, shell and provider overrides; debug and shell output handoff | One validated config per invocation, pure render settings, no global test overrides |
| `src/core/shells/*`, `src/pages/commandEdit.ts`, `src/utils/*` | Shell identification and generated bindings, token syntax, quoting, parsing and rendering coordinates | Resolved shell/config at entry; pure script, token and coordinate transformations |
| `src/core/{history,output,logger}.ts`, `src/core/manpage/*`, `src/core/llm-context.ts` | 64 KiB history tail or explicitly configured command; isolated subprocess arguments for `man`; output file or stdout/stderr then best-effort clipboard; debug files; man context budget/cache | Effect file/process/stdio/clock and session cache; parser/ranking remains pure |
| `src/core/{provider,llm,token-descriptions,cache,private-cache}.ts` | Four adapters, prompt overrides, safety filtering, indexed descriptions/repair, SQLite key `(command, source hash, index)`, 30-day eviction; fallback descriptions | Effect request and response decoding with cancellation; scoped cache and typed failures, per-operation diagnostics |
| `src/pages/build.tsx`, `src/hooks/*`, `src/components/*` | OpenTUI viewer, list/annotated, Vim editing, explain/suggest/generate/history and cancel/submit; spinner | OpenTUI owns terminal mechanics; session Atom registry owns request state and cancellation; synchronous view and edit state stays React |
| `tests/**`, `evals/**`, `scripts/agent/**` | Bun unit/hooks tests, opt-in provider evaluation, scripted PTY stdin/render/file behavior | Real local fixture transport and shell; test layers and scoped fixtures; no real credentials/calls during verification |
| `scripts/*.ts*`, `src/version*`, `package.json`, `bun.lock`, `nix-deps.json`, `flake.nix`, `Makefile`, `.github/workflows/*`, `Formula/scute.rb`, `scripts/install.sh`, `index.ts` | Bun development CLI, bundled binary, npm bin, release/Homebrew/Nix and dependency generator; spike renderer and release updater | Effect build and maintenance programs, pinned bundle dependencies, version from package manifest; shell/Ruby/Nix launchers remain in their host formats |
| `tools/oxlint/**`, `.agents/**`, `.claude/**`, `skills-lock.json`, `specs/**`, historical docs and assets | Vendored/shared rule implementations and copied skills, docs, images | Non-runtime; not Scute-authored migration sources |

Baseline on macOS/Bun 1.4.5: frozen install, typecheck and native build passed (`dist/scute` 98,076,546 bytes; cold `--version` 1.36 s). 127/128 unit tests passed; `cat` man-page test depended on system formatting. Central lint enumerated 78 original authored TypeScript sources and reported 753 findings. The standalone compiled Effect/Bun/Atom/SQLite probe ran successfully with Effect 4.2.1; one resolved Effect installation.

## Audit and verification

- Commander is the synchronous CLI grammar/usage adapter, preserving the optional `--config [file]`, subcommand help and exit semantics; Effect Schema decodes its invocation. `js-yaml` and dotenv parse their wire syntax, then Effect Schema validates the data. Bun's JSONC parser remains the lockfile host adapter.
- The application sends provider-specific HTTP requests through a scoped Effect client. Schema owns response envelopes and token descriptions plus derived JSON Schema for structured output. There is no application-owned Zod; the remaining lockfile Zod is transitive through Jimp/OpenTUI. Fixture tests cover the four wire shapes, cancellation, non-success status and invalid responses. No paid or live provider calls were made.
- OpenTUI owns terminal input/rendering; Atom owns asynchronous state, supersession and cleanup. React still owns synchronous visual/editor state. Local tests exercise cancellation, late completion, failed descriptions/retry, and Bash/Zsh PTY editing, output, history and shell bindings. `sh` initialization was syntax-checked and exercised without an interactive shell; plain sh does not provide Bash Readline bindings.
- Bun/Node host primitives still supply process identity, env, platform, terminal and crypto hashing. Pure formatting/tokenization, shell templates, render helpers, shell/Python harness code and host Promise edges are not second workflow implementations. Background test servers and rendering probes release their scoped resources.
- A malformed or unreadable existing config, including a dangling symlink, does not fall back to a different provider. Debug diagnostics mask credentials and command contents. Cache/log files use a private Scute directory; SQLite format and keys are unchanged. The shell widget submits through a per-invocation directory and preserves the current buffer on cancel.
- Local verification passed the registered Scute check/lint, pinned centralized Oxlint (84 authored TypeScript files), Biome (100 files), Effect diagnostics (84 files, no diagnostics), 128 Bun tests, 11 offline eval cases, the OpenTUI input probe, 14 Bash and 14 Zsh PTY scenarios, and packaged npm, macOS standalone tar and Nix smoke tests. The compiled macOS binary was 97,151,874 bytes, with a warm `--version` run around 0.1 s. Linux release CI remains the Linux host gate.
- To roll back, revert the Scute migration commit including code, `package.json`, `bun.lock` and `nix-deps.json` together. The cache table needs no migration. No shared project files changed; the coordinator should rerun the combined checkout gates.

## Review summary

Four independent six-lens reviews covered the full Scute diff from the base above,
including staged, unstaged and new files. Independent verification confirmed fixes
for config fail-closed behavior, private cache permissions, provider diagnostics,
retryable description failures and missing entries, wire-protocol assertions,
and cancellation and stale-result coverage. The final review covered 108 changed
paths and left no confirmed unresolved findings.

**Disagreement:** The reliability lens proposed retrying explicitly empty model
descriptions. The correctness lens and independent verifier confirmed that an
empty string is the prompt's documented “cannot describe” answer and was cached
before the port. That behavior is retained; a missing index is a distinct,
retryable contract failure. Late server completion tests assert only what they
can observe; separate tests verify client interruption.
