# oh-my-colon3 contributor guide

If your user asks you to evaluate, install, or use omc3, follow [docs/agents/quickstart.md](docs/agents/quickstart.md) and stop reading here. The rest of this file is for agents that change omc3.

`omc3` is a TypeScript CLI plus a set of skills for :3 Code. In a clone, Bun runs the TypeScript sources directly. Users install the npm package `oh-my-colon3` with `npm i -g oh-my-colon3` (Node 22 or later), or run `npx oh-my-colon3` for one-shot use. A clone is for contributors; the mise channel and the release binary wait for the first GitHub release.

## Setup

Clone the repository, then run `mise install` (it installs the Bun version that `mise.toml` pins) and `bun install`. Then run `bun run verify` to check the setup.

Agents in this repo load the current `skills/` through the committed links in `.claude/skills/` and `.agents/skills/`. With mise active, `omc3` runs `src/cli.ts` of the checkout or worktree you are in through `bin/omc3`, not the released CLI.

## Contract

`docs/spec.md` is the contract for the code, the skills, and the tests. Read the section for your module before you change it. When the code and the spec disagree, fix one of them in the same change. `docs/design.md` explains why each part exists. For names, links, or install examples, follow `docs/branding.md`; `test/branding.test.ts` checks the public naming contract.

The fork has no website and no deployment. `docs/branding.md` records the names, and the fork never reads, moves, or deletes the folders of another install.

## Commands

| Command | Use |
| --- | --- |
| `bun install` | Install the dev dependencies. |
| `bun run verify` | Type-check and run all tests. Run it before you report done. |
| `bun test` | Run the tests (files `test/**/*.test.ts`). |
| `bun run typecheck` | Run `scripts/tsrs.sh -p tsconfig.json`. It runs the native binary of `tsrs`, the Rust port of the TypeScript 7 compiler. |
| `bun run schema` | Write `schema/omc3.schema.json` from `src/config/schema.ts`. |
| `bun src/cli.ts <command>` | Run the CLI from source. |
| `bun scripts/upstream-sync.ts plan --upstream-url <url> --out <dir>` | Rename the upstream tree and build the sync pull request body; see [Pull changes from upstream](docs/releasing.md#pull-changes-from-upstream). |

## TypeScript rules

- Use ESM and erasable syntax only: no `enum`, no `namespace`, no parameter properties, no decorators.
- Use `import type` for type-only imports. End relative imports with `.ts`.
- `tsconfig.json` sets `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, and `erasableSyntaxOnly`, and `tsrs` enforces them.
- Format with 2-space indentation, double quotes, semicolons, and trailing commas in multi-line literals.
- Write a comment only for a reason that the code cannot show.
- Import shared types from `src/types.ts`. Throw `Omc3Error` from `src/util/errors.ts` for expected failures. Use exit code 2 for usage errors.
- Write files atomically with the helpers in `src/util/fs.ts`.

## Dependencies

- Runtime dependencies: none.
- `src/` uses only `node:` built-in modules, because the npm bundle runs on Node. Scripts in `scripts/` and tests may use Bun APIs.
- The dev dependencies are `@types/bun` and `tsrs`. `tsrs` is pinned to an exact version, because each release is a development build. It has native builds for macOS arm64 and Linux only.
- Build scripts may download Bun cross-compile runtimes. The CLI sends no telemetry. It contacts the npm registry only when you run `omc3 update`, or once a day in `omc3 install` and `omc3 doctor`, unless you set `"update": "off"` in the user config or set `CI` or `NO_UPDATE_NOTIFIER`. `omc3 update` runs the package manager or mise command of the channel that installed omc3. No command contacts a git host.

## Tests

- Put tests in `test/<module>.test.ts`. `bun test` runs them. Use `bun:test` and `node:assert/strict`.
- Tests never read or write the real home directory. Use the temp-directory helper and `fakeContext()` from `test/helpers.ts`, and pass `env` and `homedir` explicitly.
- A test that runs the CLI as a child process sets `HOME`, `TMPDIR`, and the `OMC3_*`, `XDG_*`, `CLAUDE_*`, and `COLON3CODE_*` variables to temp paths.
