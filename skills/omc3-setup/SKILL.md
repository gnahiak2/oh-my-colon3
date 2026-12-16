---
name: omc3-setup
description: Set up, configure, update, or explain omc3 in :3 Code. Use when the user asks to set up, configure, or update omc3, change models, roles, or profiles, pick the harnesses (Claude Code, Codex), or review new defaults, or asks for help, what omc3 can do, what to do next, which skill to use, or what a command means. Asks before each write.
metadata:
  internal: true
---

# Setup and help

You answer questions about omc3 and configure it through its CLI. Show each command's text output.

## Workflows

- `omc3-ulw` (the default): build or fix end to end, checked by the review and QA agents of a :3 Code workflow.
- `omc3-plan`: a reviewed plan before code, or a stress test of a vague goal.
- `omc3-design`: designs, mockups, or a design pass.
- `omc3-code-review`: review changes, a branch, a commit, or a PR.
- `omc3-setup`: help, setup, config, or update.
- `omc3-climb`: raise a score to a target. Only the user starts it.
- Issue pipeline: new issues and PRs start triage, reproduce, fix, and review runs ([issue-pipeline.md](../omc3/references/issue-pipeline.md)).

A question with no change needs no workflow.

## Write rules

1. Show the command, or the planned edit, before you run it.
2. When the command has `--dry-run`, run that first and show the output.
3. Ask. Pass `--yes`, or make the edit, only after the user agrees.
4. After the write, run the check of the step.

## Steps

Run step 1 first. For a question, run step 4. For a change, run step 2, then the steps that it names. For a plain "set up omc3", run steps 2, 3, 5, 6, and 7, then recommend Anthropic's optional `frontend-design` skill for UI work when it is missing. Setup is not complete until step 3 is done. End with step 11 when you proposed a write.

### 1. Find the CLI and your mode

Follow [The CLI](../omc3/references/delegation.md#the-cli). Call `t3_thread_configure` with no arguments and read `interactionMode`. In `plan` mode, run only read commands, list the writes, and ask the user to switch to default mode.

Done when: `omc3 --version` prints a version, and you know your mode.

### 2. Read the doctor

Run `omc3 doctor --project --dry-run`, or `omc3 doctor --dry-run` for a global install. Map each line that is not `PASS`: `workflows` to step 3, `harnesses` to step 5, `defaults` to step 6, `worktree` to step 7, `config` to step 8, and `skills` with `outdated`, `hooks`, or `update` with `is out` to step 9. For another line, give the user its printed fix.

Done when: each line that is not `PASS` has a step or a fix, and the user knows your proposed steps.

### 3. Turn on :3 Code Workflows

omc3 runs its review, QA, and climb steps only as :3 Code workflows. By the `workflows` line:

- `:3 Code Workflows is off`: ask the user to turn on :3 Code Settings → Labs → Workflows. The user changes this setting, not you.
- `missing`, `outdated`, or `no :3 Code home`: only `omc3 install` copies the workflow file, also for a project install. Run it by the write rules, after the user opens :3 Code when there is no :3 Code home.
- `modified` or `unmanaged`: ask before `omc3 install --yes --force`.

Then run the doctor again.

Done when: the doctor prints `PASS` for `workflows`.

### 4. Answer a question

This step writes nothing. Sort the question, and run its commands first:

- Which skill to use, or what omc3 can do: [Workflows](#workflows).
- What a command means: `omc3 help <command>`.
- A config question: `omc3 config show`, `omc3 config explain`, `omc3 profile list`, `omc3 profile show <name>`, the [roles card](../omc3/references/roles.md#commands), or `omc3 detect`.
- What to do next: the doctor command of step 2, and `omc3 update --check` for a new version.

Answer first, in one to three sentences. For a skill, give its composer form, such as `$omc3-ulw <task>`. For a change, name the key and the file, and offer the write steps. Link one doc as `https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/<file>.md`: `install`, `configuration`, `commands`, `workflows`, `walkthrough`, or `design`.

Done when: every fact in the answer comes from a command that you ran in this turn, [Workflows](#workflows), or the linked doc.

### 5. Fit the roles to the harnesses

Pass `--project`, or `--user` for a global install, to each command of this step. With the :3 Code tools, save the full JSON result of `orchestrator_capabilities` to a temp file, and also pass `--capabilities <file>`.

1. Run `omc3 detect`, and read the driver and effect lines.
2. When it recommends a change, run `omc3 detect --write --dry-run`, and ask.
3. After the user agrees, run `omc3 detect --write --yes`.
4. The check: `omc3 detect`, then `omc3 roles`.

Without the :3 Code tools, say that detection sees only the :3 Code settings file and `PATH`. With no driver found, ask the user to sign in to Claude Code or Codex and enable it in :3 Code Settings, then repeat.

Done when: the check recommends no further change, and `omc3 roles` shows each role as the effect lines said.

### 6. Review current defaults

Run the doctor command of step 2, and explain each `<path>: <from> -> <to>` line. A line marked `(overridden by <file>)` has no effect. With no baseline, show the current role choices. After the user accepts, run the same command with `--yes` in place of `--dry-run`. Declining keeps the last accepted defaults.

Done when: the user accepted or declined, and `omc3 config validate` exits 0 after acceptance.

### 7. Set up worktrees

Follow [worktrees.md](../omc3/references/worktrees.md) on the first run in a project, or for a `worktree` line that is not `PASS`.

Done when: you finished each step of worktrees.md that applies.

### 8. Change a profile or a role

1. Run `omc3 config path`. Pick the project file for one project, or the user file for all. When it is absent, propose `omc3 init` or `omc3 config init`.
2. Read the file and `omc3 config show --defaults`. Write the JSONC edit with its key path by the [configuration guide](https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/configuration.md). A new role needs `description`, `access`, and `chain`. A `chain` replaces the old chain, and `null` removes a role. Remove a retired key, such as `t3Workflow`, when `omc3 config validate` warns about it.
3. Show the edit and ask. After yes, make it, and keep every other byte.
4. The check: `omc3 config validate`, then `omc3 profile show <name>`. After a role, model, or `fast` change, show the [roles card](../omc3/references/roles.md#commands).

Done when: `omc3 config validate` exits 0, and `omc3 profile show <name>` shows the new values.

### 9. Update omc3

1. Run `omc3 update --dry-run`, and show its update command, pin, hint, or package switch.
2. When you ask, say that `--yes` also accepts the current defaults. To show a defaults diff, run `omc3 update` interactively.
3. After the user agrees, run `omc3 update --yes`. Name each `kept <skill>` line: that skill keeps the user's edits. When the npm registry is out of reach, follow [Update omc3](https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/agents/quickstart.md#update-omc3).
4. The check: the doctor command of step 2. When a skill changed, tell the user to start new threads.

Done when: the doctor prints `PASS` for `skills`, and the user knows to start new threads.

### 10. Connect issues and PRs

When the user asks to connect a GitHub repo or a Linear team, follow [Connect a repo or a Linear team](../omc3/references/issue-pipeline.md#connect-a-repo-or-a-linear-team).

Done when: that section's done condition holds.

### 11. Report

The report contains each changed file and key, each write command with its check result, each declined step, and each open `WARN` or `FAIL` line.

Done when: each write of this run is in the report with its check result.
