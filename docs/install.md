# Install oh-my-colon3

Install the CLI from npm. It needs Node 22 or later:

```sh
npm i -g oh-my-colon3
```

Then install the omc3 skills for your user, and into your project:

```sh
omc3 install
cd /path/to/your-project
omc3 install --project
```

For a one-shot run without a global install, use `npx oh-my-colon3`, such as `npx oh-my-colon3 install --project`. The npm package is `oh-my-colon3`.

The mise channel and the release binary need a GitHub release, which does not exist yet. They become available after the first GitHub release; until then, use the npm package.

To change omc3 itself, use a clone as a contributor:

```sh
git clone https://github.com/gnahiak2/oh-my-colon3
cd oh-my-colon3
mise install        # the Bun version that mise.toml pins
bun install
```

With mise active, `bin/omc3` of the clone is on `PATH`. Without mise, run `bun src/cli.ts` from the clone. An install does not need the clone.

You install omc3 in two parts. First, install the `omc3` CLI from a package registry or as a release binary. You do not clone the repository. Then let the CLI install the skills, in one of two modes:

- The project install puts omc3 into one repository. It does not change `~/.agents/skills`, `~/.claude`, or your `PATH`. Start here.
- The global install installs the skills for your user, so every project gets them.

Both modes install the same 7 skills: `omc3-ulw`, `omc3-plan`, `omc3-design`, `omc3-code-review`, `omc3-setup`, `omc3-climb`, and `omc3`, which holds the references that the others share and is not a workflow. `omc3-setup` answers questions about omc3 and changes the setup for you. `omc3-climb` needs :3 Code Workflows. After either install, restart your agent sessions in :3 Code. A running session does not load new skills.

If you are a coding agent, follow the [agent quick start](agents/quickstart.md) instead. It has the same project install as steps with checks.

## Requirements

- The latest :3 Code release. omc3 is tested only on the latest release.
- Claude Code, Codex, or both, signed in and enabled in :3 Code Settings, Providers.
- git.
- For the npm package: Node.js 22 or later on `PATH`. Use a patched supported release: 22.23.4 or 24.22.1 LTS. On a machine with only Bun 1.4.4 or later, see [Run the npm package with Bun only](#run-the-npm-package-with-bun-only). The release binary needs neither Node nor Bun.

[Bun 1.4.4](https://bun.com/blog/bun-v1.4.4) blocks the compromised emSign intermediate keys. Rebuild release binaries with this version to include the fix.

## Install the CLI

Pick one channel. The last column shows how to run omc3 from that channel.

| Channel | Command | Run omc3 as |
| --- | --- | --- |
| npm, global (primary) | `npm i -g oh-my-colon3` | `omc3` |
| one-shot | none | `npx oh-my-colon3` |
| pnpm, global | `pnpm add -g oh-my-colon3` | `omc3` |
| Bun, global | `bun add -g oh-my-colon3` | `omc3` |
| npm, dev dependency | `npm i -D oh-my-colon3` | `npx oh-my-colon3` |
| pnpm, dev dependency | `pnpm add -D oh-my-colon3` | `pnpm exec omc3` |
| Bun, dev dependency | `bun add -D oh-my-colon3` | `bunx oh-my-colon3` |
| mise, npm package | `mise use -g npm:oh-my-colon3` | `omc3` |
| mise, release binary (after the first GitHub release) | `mise use -g github:gnahiak2/oh-my-colon3` | `omc3` |
| release binary (after the first GitHub release) | download from the GitHub release | `omc3` |

To check the install, run the command of the last column with `--version`. It prints the omc3 version.

The `omc3` command of the npm package needs `node` on `PATH`. This applies to the mise npm channel and to the global npm, pnpm, and Bun channels. On a machine with Bun but no Node, use the release binary after the first GitHub release, or run the package as [Run the npm package with Bun only](#run-the-npm-package-with-bun-only) shows.

### Release binary

This channel becomes available after the first GitHub release. `mise use -g github:gnahiak2/oh-my-colon3` downloads a binary from the GitHub release. The binary holds the skills and needs neither Node nor Bun. The release has binaries for macOS on arm64 and x64, and for Linux on arm64 and x64, with glibc or musl. Windows has no binary yet.

To pin a version, add it after `@`, such as `mise use -g github:gnahiak2/oh-my-colon3@<version>`.

By default, recent mise versions hide a release for its first 24 hours, through the setting `minimum_release_age`. In that time, `mise use -g github:gnahiak2/oh-my-colon3` installs the previous release, or fails with `no versions found ... matching minimum_release_age` when no older release exists. A pinned version, such as `@<version>`, installs the new release at once.

mise checks the archive against the `SHA256SUMS` file of the release. mise puts `omc3` on your `PATH` only in a shell where mise is active, or where the mise shims directory is on `PATH`. `mise which omc3` prints the path of the binary.

### npm package

The release script builds the JavaScript file, `dist/cli.js`, and the skills for the npm package `oh-my-colon3`. It has no dependencies and gives the commands `omc3` and `oh-my-colon3`, which run the same file. The file starts with `#!/usr/bin/env node`, so these commands need Node 22 or later on `PATH`. Bun 1.4.4 or later can also run the file, through `bunx` or `bun`.

`mise use -g npm:oh-my-colon3` installs the npm package through mise. To make mise install it with Bun instead of npm, set the mise setting first:

```sh
mise settings set npm.package_manager bun
```

This setting changes only the package manager. The `omc3` command still needs Node on `PATH`.

A dev dependency installs omc3 into one project only. The project needs a `package.json`. The install changes `package.json` and the lockfile, and git shows these changes. Run omc3 through the package manager of the project, as the table shows.

### One-shot run

A one-shot run needs no global CLI install. The runner downloads the npm package `oh-my-colon3` and runs it:

```sh
npx oh-my-colon3 install --project
bunx oh-my-colon3 install --project
pnpm dlx oh-my-colon3 install --project
```

A one-shot project shim pins `oh-my-colon3@<version>`.

The review and QA steps run only as :3 Code workflows, and only a global install copies the workflow file into the :3 Code workflows folder. So run the global install once too:

```sh
npx oh-my-colon3 install
```

A global install from a one-shot run leaves no `omc3` command on `PATH`. The skills then use the `.omc3/bin/omc3` shim of each project that ran `install --project`, and `omc3 doctor` prints a `WARN  path` line.

### Run the npm package with Bun only

On a machine with Bun 1.4.4 or later and no Node, the bare `omc3` command fails with `env: node: No such file or directory` and exit code 127. The release binary (after the first GitHub release) is the best channel for this machine, because it needs neither Node nor Bun. To use the npm package, run it through Bun:

| Channel | Run omc3 as |
| --- | --- |
| Bun, dev dependency | `bunx oh-my-colon3` |
| One-shot | `bunx oh-my-colon3` |
| Bun, global | `bun "$(bun pm bin -g)/omc3"` |
| Any copy of the package | `bun <package>/dist/cli.js` |

When `node` is not on `PATH`, `bunx` runs the package with Bun. To run it with Bun also when an old Node is on `PATH`, add `--bun`, such as `bunx --bun oh-my-colon3`. `bun pm bin -g` prints the directory of the global Bun commands.

An install that runs through Bun records Bun in the shim, so `.omc3/bin/omc3` works with no Node. A one-shot shim runs `bunx oh-my-colon3@<version>`, which also works with no Node.

The global install through Bun works too: `bun "$(bun pm bin -g)/omc3" install`. But the skills look for `omc3` on `PATH` before `.omc3/bin/omc3`, and with no Node, that `omc3` fails. This happens when the directory that `bun pm bin -g` prints is on `PATH`. On a machine with only Bun, use the release binary after the first GitHub release, a Bun dev dependency, or a one-shot run.

## Install into one project

Run the install in the project root. This example uses `omc3`. Replace it with the command of your channel from the last column of [Install the CLI](#install-the-cli), such as `npx oh-my-colon3`:

```sh
cd /path/to/your-project
omc3 install --project
omc3 doctor --project
```

The install shows its plan first and asks before it writes. Add `--yes` to skip the question. Add `--dry-run` to print the plan and write nothing.

### Harness detection

The install detects the harnesses that can run omc3's child tasks: Claude Code (the `claudeAgent` driver) and Codex (the `codex` driver). A harness counts when :3 Code does not disable it in its settings and its executable, `claude` or `codex`, is on `PATH`. The plan shows the result in a `Harnesses` section, before the install asks:

```text
Harnesses (:3 Code settings and PATH):
    claudeAgent  not detected  :3 Code disabled, claude not on PATH
    codex        detected  :3 Code enabled, /usr/local/bin/codex
    the starter config gets "harnesses": ["codex"]
    main thread driver codex: review, oracle, and plan-review have no candidate outside family codex; omc3-ulw stops at its review step and omc3-plan stops at its plan review. Add a review candidate from another provider to the affected role chains and list its driver in "harnesses"; see https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/configuration.md#review-with-one-harness.
```

When the install creates the config and one harness is missing, the new config gets the `"harnesses"` key with the harnesses that it found. omc3 then skips the models of the missing harness. That config has no candidate from another family for the strict cross-family reviews, so `omc3-ulw` stops at its review step and a two-family `omc3-plan` review stops; [Review with one harness](configuration.md#review-with-one-harness) shows how to add a provider such as OpenCode. The install writes the key only when you confirm the plan. When the config already exists, the install does not change it. It prints the result and, when the config does not match it, the hint `run omc3 detect --write`. [Match the harnesses on your machine](configuration.md#match-the-harnesses-on-your-machine) explains the key and `omc3 detect`.

omc3 does not read the :3 Code settings of a single project, so the local check can miss a harness that :3 Code turns on for one project only. An agent in a :3 Code thread passes the live provider list instead. It saves the result of the :3 Code tool `orchestrator_capabilities` to a temp file and adds `--capabilities <file>`:

```sh
omc3 install --project --capabilities /tmp/colon3-capabilities.json --dry-run
```

With `--capabilities`, a harness counts when :3 Code has a provider of its driver that can run child tasks.

The first line of `omc3 doctor --project` names what runs omc3. It is `PASS  runtime  omc3 <version> binary` for the release binary, or the runtime and its version, such as `PASS  runtime  node 22.21.1` or `PASS  runtime  bun 1.4.4`. Node older than 22 or Bun older than 1.4.4 gives a `FAIL` line.

The project install refuses to run in your home directory, because there the project paths are the global paths. It also refuses to run when the CLI is in the temp directory, other than a runner cache, because such a path can disappear. The refusal lists the install channels.

Restart the agent sessions of this project in :3 Code. A running session does not load new skills.

### What the project install writes

The install writes these paths in the project root:

| Path | What |
| --- | --- |
| `.agents/skills/<skill>` | A copy of each skill. Codex, Cursor, OpenCode, Pi, and Antigravity read this directory. |
| `.claude/skills/<skill>` | A relative symlink to the copy, for Claude Code. |
| `.omc3/config.jsonc`, `.omc3/plans/` | The project config and the plans directory, as `omc3 init` creates them. The config gets a `"harnesses"` key when a harness is missing. |
| `.omc3/bin/omc3` | The shim: a shell script that runs the CLI that made the install. The next section lists its forms. |
| `.omc3/install.json`, `.omc3/backups/` | The manifest and the backups. |

Agents in the project call the CLI as `.omc3/bin/omc3` when `omc3` is not on `PATH`.

### What the shim runs

The install records the CLI that made the install in `.omc3/bin/omc3`. The shim has one of these forms:

| CLI that made the install | The shim runs | When the recorded file is gone |
| --- | --- | --- |
| The release binary | The recorded binary. | The fallback order below. |
| The npm package: global, mise, or a dev dependency | The recorded `dist/cli.js` with the recorded Node or Bun. When that runtime is gone, it uses `node` on `PATH`, so a Node upgrade does not break the shim. | The fallback order below. |
| A one-shot run | `npx --yes oh-my-colon3@<version>`, `bunx oh-my-colon3@<version>`, or `pnpm dlx oh-my-colon3@<version>`, with the version that made the install. | The runner downloads the package again. |
| A clone of the repository | The recorded `src/cli.ts` with the recorded Bun, or `bun` on `PATH`. | No fallback. |

For the release binary and the npm package, the shim tries these commands in order when the recorded file is gone, for example after an upgrade moves it:

1. `<project>/node_modules/.bin/omc3`, from a dev dependency.
2. The first `omc3` on `PATH` that is not the shim itself.
3. None. The shim prints `omc3: the omc3 CLI is not installed; see https://github.com/gnahiak2/oh-my-colon3#install` and exits 127.

A one-shot shim calls the runner on each call. After the runner's cache is cleared, the next call downloads the package again and needs the network. The install prints a `note:` line that says so.

### How git stays clean

Git does not see these files. The install writes one managed block into the repository's `.git/info/exclude`, so `git status` shows nothing new. That file is local to your clone and is never committed. The block names only the files that the install writes. A `.gitignore` with `*` in `.omc3/backups/` hides the backups from git.

The plans in `.omc3/plans/` are shared by all worktrees and do not show in git, because `.omc3/.gitignore` holds `plans/`. To keep a finished plan, copy it outside `.omc3/` and commit it there.

Each project root has its own block. In a monorepo, the entries of a package start with the package path, so packages do not hide each other's files.

A repository has one project install, in the main checkout. `install`, `uninstall`, or `doctor` with `--project` in a worktree acts on the main checkout and its `.omc3`, which all worktrees share. The skill folders stay in the main checkout. So an agent in a worktree finds them only if its harness reads the skill folders of the main checkout.

### Set up new worktrees

:3 Code can run a setup script in each new worktree before the agent starts. Without one, a worktree thread has no `node_modules`. `install --project`, `init`, and `doctor --project` each print one line about the setup of the current checkout. Check it in full:

```sh
.omc3/bin/omc3 worktree check
```

For a Bun or pnpm project without a setup script, generate one:

```sh
.omc3/bin/omc3 worktree setup --dry-run
.omc3/bin/omc3 worktree setup --yes
```

This writes `t3.json` and `.t3/omc3-worktree-setup.mjs` in the current checkout, also in a linked worktree. For pnpm, it also writes `pnpm-workspace.yaml` with `enableGlobalVirtualStore: true` when that file is missing. The runner uses only Node, so it works in worktrees without omc3. It installs from the lockfile with a frozen install and the isolated linker, into a global virtual store, so worktrees share the installed package directories. It needs Bun 1.4.4 or later, pnpm 10.34.5 on major 10, pnpm 11.11.0 on major 11, or pnpm 12 or later, already on `PATH`. It downloads no package manager and sets no global configuration. It stops instead of converting an existing `node_modules`.

omc3 never rewrites an existing `t3.json`, runner, or `pnpm-workspace.yaml`, and never changes a linker or store setting. pnpm needs the store setting in `pnpm-workspace.yaml`. Without it, a later `pnpm run` or `pnpm exec` can re-install `node_modules` with a local store. An existing `pnpm-workspace.yaml` can lack the setting, turn it off, or fail to parse. Then `omc3 worktree setup` prints `Setup is incomplete` with the line to add and exits 1, `omc3 worktree check` shows the problem on its `store` line, and the runner stops before it installs anything. Add `enableGlobalVirtualStore: true` (or `virtualStoreType: global` with pnpm 11.23.0 or later) as a top-level line.

omc3 also refuses a `.t3` folder or runner that is a symlink, even one that stays inside the checkout. Node runs a linked script from the link target, so the runner would install in another folder.

The files do nothing until :3 Code saves the script. :3 Code runs setup scripts from the project's saved scripts, not from `t3.json`. To activate:

1. Commit `t3.json`, `.t3/`, and for pnpm `pnpm-workspace.yaml` on the branch that new worktrees start from. Before that, a new worktree would lack the runner, and its setup would fail.
2. In :3 Code Project Settings, import Setup from `t3.json`. Keep the scripts that the project inherits.
3. Check that Setup is the project's setup script, then open a new worktree thread and run `omc3 worktree check` there.

### Commit the setup instead

The install creates `.omc3/.gitignore` only when it is missing, and never edits a file that the repository already has. When an earlier install created the file and nobody edited it, the install adds the new lines to it.

Add `--no-git-exclude` to skip the block, for a setup that you want to commit. It also removes a block that an earlier install wrote. Then the install adds the missing lines to an existing `.omc3/.gitignore`, and the uninstall removes them again.

A teammate who clones a committed setup runs `install --project` to get the shim, because `.omc3/.gitignore` keeps `.omc3/bin/` out of git. That install records the committed skills and links as existing. The block does not hide them, and the uninstall keeps them. When the committed skills are older than the CLI, the install updates them, and git shows them as modified.

### Copy or move a project

After you copy or move the project, run the commands in the new place. They read the manifest relative to the new root and never change the old one.

The install replaces the block of the old path, unless the old path still has its own install in the same exclude file. That happens when you copy a package inside one repository.

### Remove the project install

```sh
.omc3/bin/omc3 uninstall --project
```

The uninstall removes the shim. Run later commands with the command of your channel, such as `omc3` or `npx oh-my-colon3`.

The uninstall removes the skills, the links, the shim, the exclude block, and the manifest. It also removes each file and empty directory that the install created, and the retired Claude prompt hook when an earlier install left it.

So the project and `.git/info/exclude` are byte for byte as they were before the install, apart from the plans and the evidence that you added. These stay. When the evidence stays, `.omc3/.gitignore` stays too, so git does not show it.

A path that `install --force` replaced stays in `.omc3/backups/`, and the uninstall does not move it back. Git does not show it there.

The uninstall keeps these files:

- A file that the install created and that you edited.
- A locally modified skill.
- A `settings.local.json` that an earlier install created for the hook, when other keys are in it, such as the permissions that Claude Code writes there. The exclude block then keeps only the paths that stay.

Add `--purge` to also remove an edited `.omc3/config.jsonc` that the install created.

While a file that the install created stays, `.omc3/install.json` stays too. The uninstall reduces it to a record of these files and of the skills and links that existed before the install. So a later install or uninstall keeps these files hidden from git and keeps the existing skills and links. The uninstall that removes the last of them also removes this record.

## Install for your user

The global install needs `omc3` on your `PATH`. First install the CLI with a mise or global channel from [Install the CLI](#install-the-cli). The npm package channels need Node on `PATH`. On a machine with only Bun, use the release binary, as [Run the npm package with Bun only](#run-the-npm-package-with-bun-only) explains.

Then install the skills:

```sh
omc3 install
```

`omc3 install` shows its plan and asks before it writes, as the project install does. The plan includes the [harness detection](#harness-detection) of the project install, and the user config gets the same `"harnesses"` key when a harness is missing.

Check the result:

```sh
omc3 doctor
```

Restart your agent sessions in :3 Code after the install. A running session does not load new skills.

### What the global install writes

| Path | What |
| --- | --- |
| `~/.agents/skills/<skill>` | A copy of each skill. Codex, Cursor, OpenCode, and Pi read this directory. |
| `~/.claude/skills/<skill>` | A relative symlink to the copy, for Claude Code. |
| `~/.gemini/config/skills/<skill>` | A symlink, only when `~/.gemini` exists or you select the `gemini` target. |
| `~/.config/oh-my-colon3/config.jsonc` | Your config. |
| `~/.config/oh-my-colon3/install.json` | The manifest of what the install added. |
| `~/.config/oh-my-colon3/backups/` | Backups of anything that the install replaced or edited. |
| `~/.colon3code/workflows/omc3.ts` | The omc3 :3 Code workflows, only when the :3 Code home exists. `COLON3CODE_WORKFLOWS` or `COLON3CODE_HOME` moves it. :3 Code runs it only with :3 Code Workflows on, and omc3 needs it: the review and QA steps of `omc3-ulw`, the reviewers of `omc3-code-review`, and `omc3-climb` run only as these workflows ([Run the review and QA steps as :3 Code workflows](workflows.md#run-the-review-and-qa-steps-as-3-code-workflows)). Only a global install writes it, also for a project install. An install or update keeps the old file while a run of its workflows is unfinished. |
| `.omc3/` in a project | The project config, plans, and evidence files. |

Each installed skill directory holds a `.omc3-managed.json` marker. The install never overwrites a path that it does not manage, unless you pass `--force`. With `--force`, it moves the old path to the backups directory first.

When the bundle no longer ships a skill that an earlier install wrote, such as `omc3-research` or `omc3-swarm`, `omc3 install` removes that skill folder and the links to it. The plan shows `remove <name> (no longer shipped)`. The install removes only a folder that its manifest lists and that has the marker. A folder that omc3 did not install stays. When you edited the retired skill, the install stops. `--force` backs up the folder and removes it. Until a retired skill is gone, `omc3 doctor` prints `WARN` on its `skills` line: `no longer shipped: <names> in <agents root>; run omc3 install`.

The install and `omc3 update` also remove what other retired features left, with no question:

- The Claude Code `UserPromptSubmit` hook of an earlier `--hooks` install, from the settings file that it was written to. They drop only that entry, keep the file's style, and back the old file up in `backups/`. They never delete a settings file or an older backup. A settings file that is not valid JSON stays as it is, and a later run removes the entry once you fix it. Until the hook is gone, `omc3 doctor` prints `WARN` on a `hooks` line.
- The retired config keys, such as `limits.maxParallel`.
- In a project, `.omc3/ledger.jsonl` and `.omc3/locks/`, which `omc3 ledger` and `omc3 lock` wrote.

### Remove the global install

```sh
omc3 uninstall
```

`omc3 uninstall` removes the managed skill copies, the links that point at them, a retired hook entry, the :3 Code workflow file, and the manifest. It keeps the workflow file while a run of its workflows is unfinished. It keeps your config. Add `--purge` to remove the config too. It never removes a path that it does not manage. Project `.omc3/` directories stay in place.

`omc3 uninstall` does not remove the CLI. To remove it, use the command of its channel, such as `mise unuse -g github:gnahiak2/oh-my-colon3`, `npm rm -g oh-my-colon3`, `pnpm rm -g oh-my-colon3`, or `bun rm -g oh-my-colon3`.

## No old folders

The fork starts at the current names: project state in `.omc3/` and the user folder in `~/.config/oh-my-colon3` (or `oh-my-colon3` under `XDG_CONFIG_HOME`). It has no earlier installs, so it has no folder fallback and no migrate command. It never reads, moves, or deletes the folders of another install, which is why two such tools can sit side by side on one machine.

## Update omc3

Run `omc3 update`. In a project install without `omc3` on `PATH`, run `.omc3/bin/omc3 update`:

```sh
omc3 update --dry-run
omc3 update
```

`omc3 update` asks the npm registry for the latest version. Then it runs the update command of the channel that installed omc3, and the new CLI syncs the skills in user scope and in each project that `omc3 install --project` recorded. It shows its plan first and asks before it writes. Add `--yes` to skip the question. `--dry-run` prints the plan and writes nothing. `--check` prints the current version, the latest version, the channel, and its update command, and writes nothing.

| Channel | What `omc3 update` does |
| --- | --- |
| mise, release binary | Runs `mise use -g github:gnahiak2/oh-my-colon3@<version>`. |
| mise, npm package | Runs `mise use -g npm:oh-my-colon3@<version>`. |
| npm, pnpm, or Bun, global | Runs `npm install -g`, `pnpm add -g`, or `bun add -g` with the installed package name, such as `oh-my-colon3@<version>`. |
| Dev dependency | Prints the commands of the project's package manager. The first updates the dependency, such as `pnpm add -D oh-my-colon3@<version>`. The last syncs the skills with the new CLI, such as `pnpm exec omc3 update --skills-only --project`. omc3 runs none of them, because they change `package.json` and the lockfile. |
| One-shot | Writes the new version into the shim `.omc3/bin/omc3`, after the runner starts that version. |
| Release binary elsewhere, or a clone | Prints a hint. |

Each npm update uses the package name `oh-my-colon3`. `--dry-run` and `--check` show each command. Each command installs the exact version that the registry returned. So the mise channels write an exact pin, such as `github:gnahiak2/oh-my-colon3@0.3.0`, into your global mise config. A later `omc3 update` moves that pin. An exact version also skips the 24-hour wait of `minimum_release_age`.

The sync keeps a skill that you edited, and prints `kept <skill>  (<reason>)`. `omc3 install --force` replaces it. The sync removes a managed skill that the new bundle no longer ships, with its links, as `omc3 install` does. It keeps an edited one with the reason `locally modified; no longer shipped; omc3 install --force backs it up and removes it`. It also removes the retired hook, config keys, ledger, and locks, as [the install](#what-the-global-install-writes) does. A project that runs another omc3, such as a dev dependency, gets the command to run in that project. The command shows defaults changes and asks `Use the current defaults? [Y/n]`, where Enter accepts. When the user scope and several projects have the same changes, it shows them once, lists the scopes on an `Applies to:` line, and asks once. `--yes` also accepts the current defaults. Declining with `n` keeps the last accepted defaults. When any skill changed, restart your agent sessions in :3 Code.

`--project` updates only the current project. `--skills-only` syncs the skills with the CLI that runs now. It sends no request, so it works without the network.

To update by hand, run the install command of your channel from [Install the CLI](#install-the-cli) with `@latest` or a version, such as `npm i -g oh-my-colon3@latest`. For a one-shot install, run the project install again with the new version, such as `npx oh-my-colon3@<version> install --project`. Then run `omc3 update --skills-only` to sync the skills.

`omc3 install` and `omc3 doctor` check for a new version once a day and print a note when one is out. To stop the check, set `"update": "off"` in the user config. [The `update` key](configuration.md#check-for-updates) explains it.

If the skills come from another release than the CLI, for example after `npm i -g oh-my-colon3@latest`, the agent commands print `hint: the user skills come from omc3 <old>, and this omc3 is <new>; run "omc3 update --skills-only" to sync them` to stderr. Run that command to fix it.

## Set the Codex unload delay

Do this if you use Codex children, with either install mode. Open :3 Code Settings, Providers, Codex, and set Launch arguments to `-c thread_unload_delay_secs=60`, with no quotes.

As of 2026-10-17, Codex 0.163.0 keeps a released thread and its MCP server processes for 30 minutes by default. With this setting, a child that omc3 settles closes after one minute. :3 Code applies the setting when it starts its next Codex app-server.
