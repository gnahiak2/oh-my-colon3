<img src="assets/banner.png" width="1280" alt="oh-my- followed by the :3 Code icon. Give the agent a goal. Get back reviewed work. A metro line climbs through Research, Plan, Build, Fix, and Merged. A delegate line goes from Build up to Review and back into Fix, and a loop at Fix goes out to Verify.">

# oh-my-colon3

[![npm](https://img.shields.io/npm/v/oh-my-colon3)](https://www.npmjs.com/package/oh-my-colon3) [![CI](https://github.com/gnahiak2/oh-my-colon3/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gnahiak2/oh-my-colon3/actions/workflows/ci.yml)

[Website](https://omc3.dev) · [Install](#install) · [Docs](docs/README.md)

oh-my-colon3 adds plans, roles, task briefs, and review loops to the agents that you run in [:3 Code](https://t3.codes). You give the agent a goal, such as `$omc3-ulw add OAuth to the API`. The agent reads the code, asks you its open questions, plans, and builds the change in its own thread. Then a :3 Code workflow runs an agent from the other model family that reviews the change, and another agent that runs every check.

## Names

| Name | What it is |
| --- | --- |
| `oh-my-colon3` | The project, GitHub repository, and primary npm package. Install it with `npm i -g oh-my-colon3` or run it with `npx oh-my-colon3`. |
| `oh-my-colon3` | The previous project name and a deprecated npm package. `omc3 update` moves an install of it to `oh-my-colon3`, and a later release stops publishing it. |
| `omc3` | The command that every install gives you. |
| `omc3` | The same npm package under a short name, for one-shot runs: `npx omc3` or `bunx omc3`. Another project owns the npm name `omc3`, so `npx omc3` runs that project. |
| `omc3-ulw`, `omc3-plan`, and the other `omc3-*` names | The skills that the agent runs. |

## Install

Install the `omc3` command with one of these commands:

```sh
npm i -g oh-my-colon3                           # needs Node 22 or later
mise use -g github:gnahiak2/oh-my-colon3      # release binary, needs no Node
```

To check the install, run `omc3 --version`. If your shell does not activate mise, run `mise exec -- omc3 --version`.

By default, mise skips a release in its first 24 hours (the `minimum_release_age` setting). To install a new release at once, pin its version, such as `github:gnahiak2/oh-my-colon3@0.1.0`.

To run omc3 once with no install, use `npx oh-my-colon3` or `bunx oh-my-colon3`. The alias `omc3` also works:

```sh
npx oh-my-colon3 --version
bunx oh-my-colon3 --version
```

Then turn on **Settings → Labs → Workflows** in :3 Code, and install omc3 into your project. The first `omc3 install` copies the :3 Code workflow file, which every project needs:

```sh
omc3 install
cd /path/to/your-project
omc3 install --project
omc3 doctor --project
```

The install lists the files that it will write and asks before it writes them. It hides the project files from git. It also checks which harnesses you can run, Claude Code and Codex. When one is missing, the new config gets a `"harnesses"` key that skips the models of the missing harness. `doctor` must print no `FAIL` line.

Restart the :3 Code agent sessions of the project. A running session does not load new skills.

The [install guide](docs/install.md) shows the other channels (pnpm, Bun, dev dependency, and an install for all projects), the files that each install writes, and the uninstall.

To let your coding agent do the install, paste this prompt into Codex or Claude Code in your project:

```text
Install oh-my-colon3 (omc3) for this project. Follow
https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/agents/quickstart.md
step by step, run the check at the end of each step, and tell me what to restart.
```

## Who it is for

Use omc3 if you use :3 Code and want an agent to plan and finish work that has several steps. With both Claude Code and Codex, a model of one family reviews the work of the other family. You can read the plan in `.omc3/`, and each child task in :3 Code.

Do not use omc3 in these cases:

- You do not use :3 Code. The skills start child tasks with the :3 Code `delegate_task` tool, and only a :3 Code thread has that tool.
- You want a quick edit with no plan and no review. omc3 runs its full flow for small tasks too: a plan, one review task, and one qa task.
- You want a hosted service or a scheduler that runs in the background. omc3 has neither.

## Requirements

- The latest [:3 Code](https://t3.codes) release. omc3 is tested only on the latest release.
- Claude Code, Codex, or both, enabled in :3 Code under **Settings** > **Providers**. Design and UI tasks can run with either provider.
- git.
- Node 22 or later for the npm package. Use a patched supported release: 22.23.4 or 24.22.1 LTS. The release binary needs neither Node nor Bun.

[Bun 1.4.4](https://bun.com/blog/bun-v1.4.4) blocks the compromised emSign intermediate keys. Rebuild release binaries with this version to include the fix.

## First run

In a :3 Code thread, type:

```text
$omc3-ulw add rate limiting to the public API
```

:3 Code changes `$omc3-ulw` to the syntax of each provider, such as `/omc3-ulw` in Claude Code.

The agent reads the code, asks its open questions in one batch, writes a plan in `.omc3/plans/`, and builds the units itself. Then a model from the other family reviews the whole change and fixes small findings, and a qa task runs every check and device flow. In the default `normal` profile, the reviewer of a large run is the oracle, and it reviews again after each round of fixes.

After an install for all projects, run `omc3 init` in the project first.

If you do not know what to do next, or you want to change the setup, type `$omc3-setup`.

## Skills

| Skill | Use it when |
| --- | --- |
| `omc3-ulw` | You want a task built, fixed, or shipped from start to end. The main thread builds, and one review task and one qa task check the work. |
| `omc3-plan` | You want a reviewed plan before any code changes. For a vague goal, it first finds the edge cases and open questions. |
| `omc3-design` | You want designs or mockups before UI work. |
| `omc3-code-review` | You want a review of uncommitted changes, a branch, a commit, or a pull request. It replaces `omc3-review`. |
| `omc3-setup` | You want to know what omc3 can do, which skill to use, or what to do next, or you want omc3 set up, configured, or updated: the harnesses, the defaults, models, roles, or profiles. It asks before each write. |
| `omc3-climb` | You want a score raised to a target in rounds: an eval, a benchmark, or the look of a UI that judges score blind. |

The agent can start each skill itself, except `omc3-climb`, which you start by name. For a question with no change, ask it in the thread: :3 Code answers it, or sends it to a `research` child.

`omc3-grill`, `omc3-help`, `omc3-loop`, `omc3-research`, `omc3-show`, `omc3-swarm`, and the `omc3` router were removed. `omc3-plan` runs the stress test of `omc3-grill`, and `omc3-setup` answers the questions of `omc3-help` and lists the workflows. `omc3 install` and `omc3 update` remove the old folders. The `omc3` folder stays, without a workflow, because it holds the references that the other skills share.

omc3 needs :3 Code Workflows. Turn on **Settings → Labs → Workflows** in :3 Code. The review and QA steps of `omc3-ulw`, the reviewers of `omc3-code-review`, and every round of `omc3-climb` run only as durable :3 Code workflows. `omc3 install` copies the workflow file into `~/.colon3code/workflows`, also when you run it once with `npx oh-my-colon3 install`. `omc3 doctor` fails its `workflows` line until the file is in place and Workflows is on. Without Workflows, these skills stop and say how to turn it on. See [Run the review and QA steps as :3 Code workflows](docs/workflows.md#run-the-review-and-qa-steps-as-t3-workflows).

A plan stays in `.omc3/` after context compaction and across sessions, so one plan can run for days. A profile in `.omc3/config.jsonc` can change the models, the checks, and the limits. See [Configure roles and profiles](docs/configuration.md), or ask `$omc3-setup` to make the change.

## Worktree setup

A new :3 Code worktree has no `node_modules`. `omc3 worktree setup` writes a :3 Code setup script that installs the dependencies before the agent starts. All worktrees share one global package store.

```sh
omc3 worktree check
omc3 worktree setup --dry-run
omc3 worktree setup
```

The setup works with Bun and pnpm, and never overwrites a file. Commit the new files on the branch that new worktrees start from. Then import `Setup` from `t3.json` in :3 Code **Project Settings**. The [install guide](docs/install.md#set-up-new-worktrees) has the details.

## How it works

omc3 has two parts. The skills tell the agent how to plan, build, review, and test. The `omc3` CLI does the steps that must give the same result each time: it merges the config, picks a model for each role, writes the task briefs, and commits only the files that a run changed. The CLI has no runtime dependencies and sends no telemetry. It contacts the npm registry only when you run `omc3 update`, or once a day in `omc3 install` and `omc3 doctor`, unless you set `"update": "off"` in the user config or set `CI` or `NO_UPDATE_NOTIFIER`. `omc3 update` runs the package manager or mise command of the channel that installed omc3.
:3 Code gives each agent session tools to start, check, and cancel child tasks on any provider and model. Each child task is a :3 Code thread, so you can watch it in :3 Code. :3 Code tracks each child task and wakes the thread when one ends. omc3 adds roles, model routing, briefs, and review loops. It does not change :3 Code.

Each role, such as `execute` or `review`, has an ordered list of models. If :3 Code refuses the first model, the agent uses the next one. When both families are available, the reviewer comes from the family that the main thread does not use. `omc3 roles` shows the model of each role.

The [walkthrough](docs/walkthrough.md) follows two real runs on this repository, from before the main thread built the units itself. One run had 4 units and used 29 child tasks in 2 hours 20 minutes. The other had 10 units and used 128 child tasks over 5 days.

## Glossary

- Main thread: the :3 Code thread that runs an omc3 skill. It writes the plan, builds the units, starts the child tasks, and reads their results.
- Unit: one part of the plan, with a file scope, a done condition, and a verify command. The main thread builds most units itself.
- Brief: the full task text that a child task gets.
- Profile: a named set of workflow switches, limits, and role changes. The built-in profiles are `normal` and `prototype`.
- Oracle: a review of the whole change from the other model family, before it counts as done.
- LIGHT and HEAVY: the two run sizes. A LIGHT run has one or two units in one area of code. Every other run is HEAVY and gets a reviewed plan.

## Limits

- The config format and the CLI output can change.
- A run has no task budget, and omc3 sets no limit on parallel child tasks.
- Child tasks share the checkout of the parent thread. A unit that an `execute` task builds runs in parallel only when its files do not overlap other edits.
- If you use Codex child tasks, [set the Codex unload delay](docs/install.md#set-the-codex-unload-delay). Codex 0.163.0 keeps each finished child loaded for 30 minutes by default.

## Docs

- [Install guide](docs/install.md)
- [Release guide](docs/releasing.md)
- [Configure roles and profiles](docs/configuration.md)
- [How the workflows run](docs/workflows.md)
- [Commands](docs/commands.md)
- [Docs index](docs/README.md): the spec, the design notes, and the research notes.

## Credits

oh-my-colon3 uses ideas from [oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent) (fallback chains, the ultrawork loop, plan reviews), [oh-my-pi](https://github.com/can1357/oh-my-pi) (model roles and the review recipe), and [:3 Code](https://github.com/pingdotgg/t3code) (orchestrator v2, which runs the child tasks). The license of oh-my-openagent does not allow copies of its code or prompts, so oh-my-colon3 copies neither.

## License

MIT + NO CLAUDE License (MITNC-1.0). See [LICENSE](LICENSE).
