# Names and compatibility

The public name is **oh-my-colon3**. The descriptor is "CLI and skills for :3 Code". The repository is `gnahiak2/oh-my-colon3`. `src/brand.ts` defines the CLI's primary package, the short alias, and the repository identity.

The npm packages `oh-my-colon3` and `omc3` are published at `0.1.0`, so the primary install is:

```sh
npm i -g oh-my-colon3   # Node 22 or later
omc3 install
cd /path/to/your-project
omc3 install --project
omc3 --version
```

For a one-shot run, use `npx oh-my-colon3`. The mise channel and the release binary wait for the first GitHub release, which does not exist yet. Contributors change omc3 from a clone:

```sh
git clone https://github.com/gnahiak2/oh-my-colon3
cd oh-my-colon3
mise install
bun install
bin/omc3 --version
```

The `omc3` command is the same in every channel. `omc3` is the short npm alias of the package `oh-my-colon3`, and both publish the same build with the `omc3` and `oh-my-colon3` commands. The fork keeps no third package name and no deprecation path.

The fork has no website and no deployment. The upstream site, its Cloudflare Worker, and the Paper design records were removed with the rename, because they deploy to the upstream author's account. The root `package.json` has no `homepage`, and the release manifest has no `homepage` field.

## Compatibility identities

The fork starts fresh, so it inherits no compatibility identity. Its own identities are:

- The user config directory is `~/.config/oh-my-colon3`, or `oh-my-colon3` under `XDG_CONFIG_HOME`. `OMC3_CONFIG_DIR` overrides it.
- Project state lives in `.omc3/` and is shared by all worktrees of a project. The `OMC3_*` environment variables carry the prefix.
- Managed skill markers, manifests, the Claude hook signature, the shim signature, and the git exclude delimiters carry the package identity `oh-my-colon3`.
- One-shot project shims pin `omc3@<version>`. Public one-shot examples use `npx oh-my-colon3`.
- Release archives use the prefix `oh-my-colon3-v`. Their executable is `omc3`.
- mise detection accepts the repository install directory `github-gnahiak2-oh-my-colon3`. New commands use `github:gnahiak2/oh-my-colon3`.
- Updates keep the installed npm package name, `oh-my-colon3` or `omc3`. Version discovery uses the primary `oh-my-colon3` package.

The fork never reads, moves, or deletes the folders, markers, or packages of another install. That is why an install of the upstream tool and an install of omc3 can sit side by side on one machine, and why there is no folder fallback, no package move, and no `migrate` command.

Identifiers that belong to :3 Code keep their names, because renaming them would break the app and its tools: the `t3` CLI, `t3.json`, `https://t3.codes/schema/t3.json`, the `.t3/` paths, the `COLON3CODE_*` and `T3_ACP_MCP_*` variables, the global `T3` object in workflow files, and the MCP tool names such as `t3_thread_read` and `mcp__colon3-code__`. The app's project page is https://github.com/SouthbagHQ/colon3code.

## Prevent drift

Update public copy, command examples, package metadata, and the specification together. Keep historical research accurate to its date: `docs/research/` and `plans/` record T3 Code and the upstream project as they were, and they keep the names of that time.

`test/branding.test.ts` checks the public repository link, the install examples, the package aliases, the credit to the upstream project, and that no maintained file still uses an upstream name. It exempts `docs/research/` and `plans/`, which cite the upstream project. Run `bun run verify` at the root.

## Provenance

oh-my-colon3 is a renamed fork of the MIT-licensed upstream project, by that project's author. `LICENSE` keeps the original copyright line and text unchanged, and the README Credits section carries the upstream link and the credit line.
