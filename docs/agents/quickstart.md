# Agent quick start

Read this page when your user asks you to evaluate, install, or use oh-my-colon3 (`omc3`). Do the steps in order. Each step ends with a check. Go to the next step only when the check passes.

## What omc3 is

omc3 is a set of skills and a small CLI for agents that run in [:3 Code](https://github.com/SouthbagHQ/colon3code). A :3 Code thread that runs an omc3 skill becomes the main thread: it reads the code, asks the user its open questions, writes a plan, and builds the change itself. Then a :3 Code workflow runs one role-routed agent from the other model family that reviews the change, and one agent that runs every check. The CLI has no runtime dependencies and sends no telemetry. It contacts the npm registry only when you run `omc3 update`, or once a day in `omc3 install` and `omc3 doctor` after you set `update` in the user config. `omc3 update` runs the package manager or mise command of the channel that installed omc3.
## 1. Check the fit

Check each requirement on the user's machine. Ask the user about the items that you cannot check yourself.

| Requirement | How to check |
| --- | --- |
| The latest :3 Code release; omc3 is tested only on it. It is free for macOS, Windows, and Linux. Install it from https://github.com/SouthbagHQ/colon3code. | Ask the user, or look for `~/.colon3code/userdata/settings.json`. |
| :3 Code Settings → Labs → Workflows turned on. omc3 needs it, and step 4 checks it. | Run `~/.colon3code/bin/t3 workflow list --json`. It fails with `Workflows are off` while the setting is off. |
| At least one provider signed in and enabled in :3 Code Settings, Providers: Claude Code (`claude auth login`), Codex with a ChatGPT sign-in, or both. | Run `claude auth status` or `codex login status` when the CLI is on `PATH`. Ask the user to confirm the provider is enabled in :3 Code. |
| One way to install and run omc3: `mise`, Node.js 22 or later, or Bun 1.4.4 or later. The release binary that mise installs needs neither Node nor Bun. The `omc3` command of the npm package needs Node. | `mise --version`, `node --version`, `bun --version` |
| git. | `git --version` |

:3 Code ships its own CLI at `<home>/bin/t3`, where `<home>` is `$COLON3CODE_HOME` or `~/.colon3code`, and it is normally not on `PATH`. A bare `t3` may belong to the separate app T3 Code, so never call one when you mean the other. After the install in step 4, `omc3 paths --t3` prints the right command. Read it once with `T3CLI=$(omc3 paths --t3)` and run it quoted: `"$T3CLI" workflow list --json`.

Tell the user what one provider family costs them:

- With both Claude and GPT, `plan-review`, `review`, and `oracle` come from the family that did not do the work. This is cross-family review.
- With one family, plain routing can fall back to the same family, but `omc3-ulw` stops at its review step and `omc3-plan` stops when `plan.review` is `two-families`. To review with one default harness, add a provider from another driver family such as OpenCode ([Review with one harness](../configuration.md#review-with-one-harness)).
- `design` prefers Claude Fable and falls back to Astra. `ui` prefers Claude Fable and falls back to Astra. Older pins keep their chains. A UI unit can implement the task requirements directly, with no design spec or design tool.

The install in step 4 detects which of the two harnesses can run, and fits the new config to them.

Check: git exists, Node 22 or later, Bun 1.4.4 or later, or `mise` is on `PATH`, and the user confirms :3 Code and at least one signed-in provider. If :3 Code or a provider is missing, tell the user what to install and stop.

## 2. Find out if you run in a :3 Code thread

Look in your tool list for the tools of the `colon3-code` MCP server, such as `orchestrator_capabilities`, `delegate_task`, and `task_status`. Your harness can add a prefix, such as `mcp__colon3-code__orchestrator_capabilities` or `mcp__colon3_code__orchestrator_capabilities`. Some harnesses connect MCP servers late. Search your deferred tools once before you decide the tools are missing.

The tools alone do not prove that you run in a :3 Code thread. An agent outside :3 Code can connect to the :3 Code MCP server through OAuth and see the same tools. If the tools are present, call `orchestrator_capabilities` with no arguments and read `parentThreadId` in the result.

- If `parentThreadId` is a string, you run in a :3 Code thread. You can install omc3 and also run its skills.
- If `parentThreadId` is `null`, or the tools are missing, you run outside a :3 Code thread. You can still install omc3 (steps 3 to 5). Do not run the omc3 skills. Tell the user: "omc3 skills run only inside a :3 Code thread, because `delegate_task` and `task_status` need a :3 Code thread as the caller. After the install, open this project in :3 Code and start a new Claude Code or Codex thread there."

Check: you know the value of `parentThreadId`, or you know that the tools are missing. If you run outside a :3 Code thread, you told the user.

## 3. Install the omc3 CLI

The npm package is `oh-my-colon3`. The install is `npm i -g oh-my-colon3`, which needs Node 22 or later. The mise channel and the release binary wait for the first GitHub release, which does not exist yet. The clone is for contributors only.

| The machine has | Install command | Check |
| --- | --- | --- |
| `npm` on `PATH`, and `node --version` prints v22 or later | `npm i -g oh-my-colon3` | `omc3 --version` |
| no global install, and Node 22 or later for a one-shot run | none; run `npx oh-my-colon3` | `npx oh-my-colon3 --version` |
| `pnpm` on `PATH`, and `node --version` prints v22 or later | `pnpm add -g oh-my-colon3` | `omc3 --version` |
| `bun` on `PATH`, and `bun --version` prints 1.4.4 or later | `bun add -D oh-my-colon3` in the project root | `bunx oh-my-colon3 --version` |
| the clone of this repository (contributor) | `git clone https://github.com/gnahiak2/oh-my-colon3`, then `mise install` and `bun install` in it | `bin/omc3 --version` from the clone |
| `mise` on `PATH`, after the first GitHub release | `mise use -g github:gnahiak2/oh-my-colon3` | `omc3 --version` |

The check prints the omc3 version. If it fails, the channel does not work on this machine. Tell the user the error, and try the next row that fits.

On a machine with Bun and no Node, the `omc3` command of the npm package fails with `env: node: No such file or directory`. So the last row installs omc3 as a dev dependency and runs it through `bunx`. If the project has no `package.json`, use a one-shot run instead: `bunx oh-my-colon3 --version` in step 3, and `bunx oh-my-colon3 install --project` in step 4. The [install guide](../install.md#run-the-npm-package-with-bun-only) has the other Bun forms.

The user can also pick another channel. A global install puts `omc3` on `PATH` for all projects:

| Channel | Command |
| --- | --- |
| npm, global (primary) | `npm i -g oh-my-colon3` |
| pnpm, global | `pnpm add -g oh-my-colon3` |
| Bun, global | `bun add -g oh-my-colon3` |
| mise, npm package | `mise use -g npm:oh-my-colon3` |
| mise, release binary (after the first GitHub release) | `mise use -g github:gnahiak2/oh-my-colon3` |

The release binary holds the skills and needs neither Node nor Bun. It runs on macOS and Linux, on arm64 and x64, and becomes available after the first GitHub release. The `omc3` command of the npm package needs Node 22 or later on `PATH`, also after `bun add -g`. To make mise install the npm package with Bun, run `mise settings set npm.package_manager bun` before `mise use -g npm:oh-my-colon3`. The `omc3` command then still needs Node.

mise puts `omc3` on `PATH` only in a shell where mise is active, or where the mise shims directory is on `PATH`. If `omc3` is not found after a mise install, `mise which omc3` prints its path.

To pin a version of the release binary, add it after `@`. For example, `mise use -g github:gnahiak2/oh-my-colon3@<version>` installs that version.

By default, recent mise versions hide a release for its first 24 hours, through the setting `minimum_release_age`. In that time, mise installs the previous release, or fails when no older release exists. If `mise use -g github:gnahiak2/oh-my-colon3` fails with a `minimum_release_age` message, run it again with the version that the message names, such as `mise use -g github:gnahiak2/oh-my-colon3@<version>`.

A dev dependency installs omc3 into the project only. Run the command in the project root. The project must have a `package.json`. The command changes `package.json` and the lockfile, and git shows these changes:

| Channel | Command |
| --- | --- |
| npm, dev dependency | `npm i -D oh-my-colon3` |
| pnpm, dev dependency | `pnpm add -D oh-my-colon3` |
| Bun, dev dependency | `bun add -D oh-my-colon3` |

A one-shot run installs nothing now. In step 4, the runner downloads omc3 and runs `npx oh-my-colon3 install --project`, `bunx oh-my-colon3 install --project`, or `pnpm dlx oh-my-colon3 install --project`. The project then calls the same runner with the pinned version on each call. After the runner's cache is cleared, the next call needs the network.


Check: the command for the channel prints the omc3 version:

| Channel | Check |
| --- | --- |
| Global or mise | `omc3 --version` |
| npm dev dependency | `npx oh-my-colon3 --version` |
| pnpm dev dependency | `pnpm exec omc3 --version` |
| Bun dev dependency | `bunx oh-my-colon3 --version` |
| One-shot | `npx oh-my-colon3 --version`, `bunx oh-my-colon3 --version`, or `pnpm dlx oh-my-colon3 --version` |

`bunx oh-my-colon3` works with no Node on `PATH`. `npx` and `pnpm` need Node.

## 4. Install omc3 into the project

Run these commands in the root of the user's project. The project install writes only inside the project and hides its files from git through `.git/info/exclude`. It does not change `~/.agents/skills`, `~/.claude`, or `PATH`. It refuses to run in the home directory.

Use the install command of the channel from step 3:

| Channel | Install command |
| --- | --- |
| Global or mise | `omc3 install --project` |
| npm dev dependency | `npx oh-my-colon3 install --project` |
| pnpm dev dependency | `pnpm exec omc3 install --project` |
| Bun dev dependency | `bunx oh-my-colon3 install --project` |
| One-shot | `npx oh-my-colon3 install --project`, `bunx oh-my-colon3 install --project`, or `pnpm dlx oh-my-colon3 install --project` |

The commands below use `omc3`. Replace `omc3` with the command before `install` in the table, for example `npx oh-my-colon3`.

If you run in a :3 Code thread (step 2), give the install the live provider list. Call `orchestrator_capabilities` with no arguments, save the result to a temp file outside the repository, such as `/tmp/colon3-capabilities.json`, and add `--capabilities <file>` to both install commands below. Outside a :3 Code thread, leave the flag out. The install then reads the :3 Code settings file and `PATH`.

First, show the plan and write nothing:

```sh
omc3 install --project --dry-run
```

Read the `Harnesses` section of the plan to the user. It lists `claudeAgent` and `codex` as `detected` or `not detected`. When one is missing, it shows the `"harnesses"` value that the new config gets and its effect, such as `main thread driver codex: review, oracle, and plan-review have no candidate outside family codex; omc3-ulw stops at its review step and omc3-plan stops at its plan review. Add a review candidate from another provider to the affected role chains and list its driver in "harnesses"; see https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/configuration.md#review-with-one-harness.` When a harness is missing that the user expected, stop, and help the user sign in to it or enable it in :3 Code before you apply the plan.

Then apply it. Without a terminal, the install does not ask. It prints `Re-run with --yes to apply.` and changes nothing, so pass `--yes` only after the user agrees with the plan:

```sh
omc3 install --project --yes
```

The install writes the shim `.omc3/bin/omc3`. From now on, agents in this project call the CLI as `.omc3/bin/omc3`, for every channel. The commands below use that path. If `omc3` is on `PATH` from a global install, `omc3` works too.

A clone install writes the same shim, with the path of the clone's CLI in it. The fork has no earlier installs, so it never reads another tool's state or config folders.

Check the install:

```sh
.omc3/bin/omc3 doctor --project
```

Expect these lines, with paths in the user's project:

```text
PASS  runtime    <runtime>
PASS  config     12 roles
PASS  defaults   current defaults
PASS  harnesses  claudeAgent, codex
PASS  skills     7 skills installed in <project>/.agents/skills
PASS  links      7 links in <project>/.claude/skills
PASS  shim       <project>/.omc3/bin/omc3
PASS  exclude    omc3 block in <project>/.git/info/exclude
PASS  t3         <home>/.colon3code/userdata/settings.json
FAIL  workflows  missing: omc3.ts in <home>/.colon3code/workflows; run omc3 install. :3 Code Workflows is off, and omc3 needs it; ...
PASS  worktree   <project>: the setup script "Setup" runs node .t3/omc3-worktree-setup.mjs; ...
```

`<runtime>` names what runs omc3: `omc3 <version> binary` for the release binary, or the runtime and its version, such as `node 22.21.1` or `bun 1.4.4`. After a one-shot install, the `shim` line names the runner, such as `<project>/.omc3/bin/omc3 runs npx --yes oh-my-colon3@<version>`.

The `worktree` line is often `WARN` or `INFO` on the first install. The worktree setup step below covers it.

A `WARN  hooks` line means an earlier install left the retired Claude prompt hook. Run the install with `--yes` again, or `omc3 update`, to remove it.

A `WARN  harnesses` line, such as `codex only; main thread driver codex: ...`, means that the config skips one harness and has no reviewer from another family for the strict cross-family roles. Tell the user the effect and how to add a provider such as OpenCode ([Review with one harness](../configuration.md#review-with-one-harness)).

A `WARN  t3` line means doctor found no :3 Code settings file: `... settings.json does not exist; is :3 Code installed?`. The install itself is fine. Ask the user if :3 Code is installed. If :3 Code keeps its data in another place, set `COLON3CODE_HOME` to that directory and run doctor again.

A `WARN  skills` line means the installed skills do not match the CLI. Doctor still exits 0, so read the line. Run the install with `--yes` again. If the line says `no longer shipped:`, an old omc3 left a skill that this version removed, such as `omc3-research` or `omc3-swarm`. The install with `--yes` removes it. If the line says `modified:`, the user edited an installed skill. Ask the user before you add `--force`, which backs up the edited skill and installs over it.

Check: this command prints the `PASS  skills` line:

```sh
.omc3/bin/omc3 doctor --project | grep -E '^PASS +skills '
```

Also check that doctor prints no `FAIL` line other than `workflows`, and that `git status --short` shows no new files from the install. A dev-dependency install shows `package.json` and the lockfile as changed. These changes come from step 3, not from the project install. The next step fixes the `workflows` line.

### Turn on :3 Code Workflows

This step is required. omc3 runs its review, QA, and climb steps only as :3 Code workflows, from the file `omc3.ts` in the :3 Code workflows folder (`~/.colon3code/workflows`). Only a global install writes that file, also for a project install.

1. Ask the user to turn on :3 Code Settings → Labs → Workflows. The user changes this setting; leave the :3 Code settings file as it is.
2. Show the plan of the global install, with the command before `install` from the table above, such as `npx oh-my-colon3`:

   ```sh
   omc3 install --dry-run
   ```

3. After the user agrees, run `omc3 install --yes`. The plan lists `create   omc3.ts` under `:3 Code workflows`.

Check: `.omc3/bin/omc3 doctor --project` prints `PASS  workflows  omc3.ts installed in <home>/.colon3code/workflows; :3 Code Workflows is on`. A `FAIL  workflows` line that says `:3 Code Workflows is off` means that the setting is still off. Do not report the install as complete until the line is `PASS`.

### Check the worktree setup

:3 Code runs a setup script in each new worktree before the agent starts. Without a setup script, saved in :3 Code or inherited, a worktree thread has no dependencies installed. Check the setup before you report the install as complete:

1. Run `.omc3/bin/omc3 worktree check` and read the `setup` and `next:` lines.
2. Follow [the worktree setup reference](../../skills/omc3/references/worktrees.md): read the effective setup in :3 Code, keep a compatible one, and generate a missing one for Bun or pnpm with `.omc3/bin/omc3 worktree setup --dry-run`, then `--yes`, only when the user agrees.
3. A `t3.json` file does not activate anything. :3 Code runs the setup only after the user commits `t3.json`, `.t3/`, and for pnpm `pnpm-workspace.yaml` on the branch that new worktrees start from, and imports Setup in :3 Code Project Settings. Tell the user these steps. Do not import a setup that the base branch lacks.

Check: the effective :3 Code setup runs a dependency install, or you told the user that activation is pending and what remains. Report each part that you could not verify as unverified.

### Check the frontend design skill

Look for Anthropic's optional [frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design) in the skill list of the user's harness, plugin-prefixed names included. When the list has no entry, look in the project and user skill folders of that harness. When it is missing, recommend the official skill, and install it only when the user asks. It helps during design and direct UI implementation without a spec. A missing skill does not block setup.

Check: the user knows whether the skill is available and has the recommendation when it is missing.

## 5. Restart the agent sessions

A running session does not load new skills. Tell the user to close the :3 Code threads of this project and start new ones.

If the user runs Codex children, also tell them to open :3 Code Settings, Providers, Codex, and set Launch arguments to `-c thread_unload_delay_secs=60`, with no quotes. Codex 0.163.0 keeps a released thread and its MCP server processes for 30 minutes by default. With this setting, a finished child closes after one minute.

Check: the user confirms that the new threads are open. If you run in one of them, `omc3-ulw` is in your skill list.

## 6. Give the user three first tasks

Suggest these tasks, in this order. Each runs in a :3 Code thread of the project.

1. A small change with the ultrawork build flow. Pick a real, small task from the project. For example:

   ```text
   $omc3-ulw add a --version flag to the CLI
   ```

   A small task gets a LIGHT run: a short plan that the main thread builds itself, one review child, and one QA child.

2. A review of the uncommitted changes:

   ```text
   $omc3-code-review the uncommitted changes
   ```

`$omc3-ulw` is the :3 Code composer mention. :3 Code turns it into each provider's form: `/omc3-ulw` for Claude Code and `$omc3-ulw` for Codex.

To find which skill fits a task, the user types `$omc3-setup`. A question with no change needs no skill: the user asks it in the thread.

`$omc3-setup` helps with omc3 itself. The agent can start it on its own when the user asks for help or for a change. It answers questions such as "what can omc3 do", "what do I do next", or "which skill do I use", from the output of read commands. It also sets up, configures, or updates omc3: the harnesses, the defaults, models, roles, profiles, and the worktree setup. It shows each change first and asks before it writes.

Check: the user knows the three first tasks, how to start `$omc3`, and that `$omc3-setup` exists.

## 7. Show the user how to customize roles and profiles

Show the current setup:

```sh
.omc3/bin/omc3 roles
.omc3/bin/omc3 profile list
.omc3/bin/omc3 profile show normal --json
```

`omc3 roles` prints the selected target of each role. `omc3 profile list` prints the presets `normal` and `prototype`, and any custom profiles. `omc3 profile show <name> --json` prints the resolved workflow, limits, roles, and models of one profile.

Tell the user how to change them:

- Pick a profile for one run: `$omc3-ulw --profile prototype <task>`. Pick a default: set `"profile": "<name>"` in `.omc3/config.jsonc`. Switch a running plan: `.omc3/bin/omc3 plan profile <slug> <name>`.
- Write a profile: add it under `profiles` in `.omc3/config.jsonc` (this project) or `~/.config/oh-my-colon3/config.jsonc` (all projects). A profile `extends` a preset and can switch workflow steps and override roles, models, and limits. A profile without `extends` inherits `normal`. [Configure roles and profiles](../configuration.md#write-a-custom-profile) has an example.
- Add a custom role: add it under `roles` in the same config files. A new role needs `description`, `access`, and `chain`. Its `result` field picks the result block: `work`, `review`, `test`, `research`, or `plan`.
- Add a persona: write `.omc3/roles/<role>.md`. Its content is the persona and rules for that role, and it replaces the bundled persona. The lookup order is `.omc3/roles/`, then `~/.config/oh-my-colon3/roles/`, then the bundled personas.
- Fit the harnesses: `.omc3/bin/omc3 detect` prints which harnesses can run and the `"harnesses"` value that fits them. `.omc3/bin/omc3 detect --write --dry-run` shows the change, and `--yes` instead of `--dry-run` writes it. In a :3 Code thread, add `--capabilities <file>` from step 4 to each of these commands.
- Let an agent do it: the user can ask `$omc3-setup` for any of these changes.

Check: `.omc3/bin/omc3 config validate` reports no errors after each config change.

## 8. Tell the user what a run costs

omc3 counts child tasks, not tokens. Tell the user:

- The main thread builds the units itself. A build run starts one review child and one QA child, plus a few `explore` children for broad reads. In the `normal` profile, the reviewer checks the fixes again after each round, up to 4 reviews. A failed check gets at most 2 QA re-runs.
- A HEAVY run also starts one `plan-review` child, for at most 2 plan review rounds.
- A run has no task budget, and omc3 sets no limit on parallel child tasks.

Check: the user knows what a run starts and the limit of child tasks at a time.

## Update omc3

Do this when the user asks to update omc3. `omc3 update` asks the npm registry for the latest version and runs the update command of the channel that installed omc3. Then the new CLI syncs the skills in user scope and in each project that `omc3 install --project` recorded. A skill that the user edited stays as it is.

In these steps, `omc3` means the command of the install. With a project install, it is `.omc3/bin/omc3`, and you run it in the project root. With only a global install, it is `omc3` from `PATH`.

1. Show the plan:

   ```sh
   omc3 update --dry-run
   ```

   Show the output to the user. The output names the channel, such as `omc3 0.2.0 (npm global); latest 0.3.0`. It then shows one of these lines:

   - `run: <command>`: the update command that omc3 runs. The mise channels write an exact pin into the global mise config, such as `github:gnahiak2/oh-my-colon3@0.3.0`, and the line says so.
   - `pin: <project>/.omc3/bin/omc3 -> <runner command>`: a one-shot install. omc3 writes the new version into the shim.
   - `hint: <text>`: omc3 runs no update command. For a dev dependency, the hint names two commands of the project's package manager. The first updates the dependency, such as `pnpm add -D oh-my-colon3@0.3.0`, and changes `package.json` and the lockfile. The second syncs the skills with the new CLI, such as `pnpm exec omc3 update --skills-only --project`. Run the commands of the hint only after the user agrees, then go to step 3.
   - `omc3 <version> is the latest`: only the skills sync.

   Check: the command exits 0 and prints `Dry run: nothing was written.` If it fails with `cannot reach the npm registry`, update by hand as the last part of this section says.

2. After the user agrees, apply the plan:

   ```sh
   omc3 update --yes
   ```

   Check: the command exits 0. Show the user each `kept <skill>  (<reason>)` line, and each skill that the update removed because this version no longer ships it. Locally edited skills stay unchanged. Unmodified skills that this version no longer ships are removed. `omc3 install --project --force` replaces a locally modified skill.

3. Check the skills. With only a global install, run `omc3 doctor` instead of `omc3 doctor --project`:

   ```sh
   omc3 doctor --project | grep -E '^PASS +skills '
   ```

   Check: the command prints `PASS  skills     7 skills installed in <folder>`. If it prints nothing, run the doctor command without the pipe, and do the fix that its `skills` line prints.

   Also read the `workflows` line. A one-shot runner updates only the project, so after a one-shot update the line can say `outdated: omc3.ts`. Then run the global install again with the new version, such as `npx oh-my-colon3@<version> install`, after the user agrees.

4. Review the defaults changes. `omc3 update` and `--skills-only` show the difference and ask before accepting it. `--yes` also accepts the current defaults, so get approval for that before you pass it.

   To review pending changes separately, run `omc3 doctor --dry-run` for a user install, or `omc3 doctor --project --dry-run` in the project root. Show the diff. A line marked `(overridden by <file>)` has no effect because that file sets the value.

   After approval, run the same doctor command with `--yes` instead of `--dry-run`. Declining keeps the last accepted defaults. An older install without a saved baseline shows the current role choices on its first review.

   Check: each scope has a user decision, and `omc3 config validate` reports no errors after acceptance.

5. Tell the user to close the :3 Code threads of this project and start new ones. A running session keeps the old skills.

   Check: the user confirms that the new threads are open.

To update by hand, for example without network access to the npm registry, do these steps:

1. Run the update command of the channel:

   | Channel | Update command | New CLI |
   | --- | --- | --- |
   | mise, release binary | `mise use -g github:gnahiak2/oh-my-colon3@latest` | `mise exec github:gnahiak2/oh-my-colon3@<version> -- omc3` |
   | mise, npm package | `mise use -g npm:oh-my-colon3@latest` | `mise exec npm:oh-my-colon3@<version> -- omc3` |
   | npm, global | `npm i -g oh-my-colon3@latest` | `omc3` |
   | pnpm, global | `pnpm add -g oh-my-colon3@latest` | `omc3` |
   | Bun, global | `bun add -g oh-my-colon3@latest` | `omc3` |
   | npm dev dependency | `npm i -D oh-my-colon3@latest` | `npx oh-my-colon3` |
   | pnpm dev dependency | `pnpm add -D oh-my-colon3@latest` | `pnpm exec omc3` |
   | Bun dev dependency | `bun add -D oh-my-colon3@latest` | `bunx oh-my-colon3` |
   | One-shot | Run the project install again with the new version, such as `npx oh-my-colon3@<version> install --project --yes`. Without a version, the runner can reuse the version in its cache. | `.omc3/bin/omc3` |

   For mise, `<version>` is the version in the `tools:` line that `mise use -g` prints. The project shim of a mise install records the path of the old version, and mise keeps that version. So until the sync in step 2 rewrites the shim, `.omc3/bin/omc3` still runs the old CLI. The shim of a dev dependency can also record an old CLI file, such as an old folder of the shared pnpm store. So for a dev dependency, the new CLI runs through the package manager.

   Check: `<new CLI> --version` prints the new version.

2. In the project root, sync the skills with the new CLI from the table. For a global install with no project install, run it in any folder:

   ```sh
   <new CLI> update --skills-only --yes
   ```

   It uses no network. It syncs the user scope of a global install and each recorded project that runs the same channel, and rewrites the shim of each of these projects to run the new CLI. A project of another channel or another one-shot pin shows a `skip` line, with the command to run in that project.

   Check: the command exits 0. Then do steps 3 to 5 above with `omc3` as the start of this section says.

## Uninstall

Run this in the project root:

```sh
.omc3/bin/omc3 uninstall --project --yes
```

It removes what the install wrote, except the files that the user changed. It also removes the shim, so run the next commands with the install command of the channel from step 4, such as `omc3` or `npx oh-my-colon3`. It keeps the user's own files in `.omc3/`: the plans, the evidence, an edited config, the personas, and the backups. It also keeps an edited skill with its links, and the parts of the exclude block and the manifest that the kept files need. The [install guide](../install.md) gives the details. Add `--dry-run` to see the list first. Tell the user to restart the :3 Code threads of this project.

Check: the uninstall exits 0. Then run a second dry run in the project root. Replace `omc3` with the command of the channel:

```sh
omc3 uninstall --project --dry-run | tail -1 | grep -qx 'Nothing to remove.'
```

Check: the command exits 0. Then the last line of the dry run is `Nothing to remove.`, and nothing that omc3 can remove is left. If it exits 1, the uninstall is not complete. Run the uninstall again.

Then run `omc3 uninstall --project --dry-run` without the pipe and read its output. Pass each `keep` line to the user with its reason. For an edited skill, tell the user that `omc3 uninstall --project --force --yes` backs up the skill and then removes it. Run it only when the user asks.

Do not judge the uninstall by `git status`. The other changes that it shows are the user's own work. Leave them alone.

The project uninstall does not remove the CLI. To remove it too, use the command of its channel, such as `mise unuse -g github:gnahiak2/oh-my-colon3`, `npm rm -g oh-my-colon3`, `pnpm rm -g oh-my-colon3`, `bun rm -g oh-my-colon3`, or `npm rm -D oh-my-colon3`. Ask the user first.

## More

- [Walkthrough](../walkthrough.md): two real omc3 runs, with their plans, tasks, and reviews.
- [Install guide](../install.md): every install channel, the global install, every path the install writes, and the uninstall details.
- [Configure roles and profiles](../configuration.md): the default roles, custom roles and profiles, limits, fast mode, defaults review, and the harnesses.
- [Commands](../commands.md): every `omc3` command.
- [README](../../README.md): the features, the skills, and the limits.

To change omc3 itself, clone the repository with `git clone https://github.com/gnahiak2/oh-my-colon3.git`, and read [AGENTS.md](../../AGENTS.md). An install does not need the clone.
