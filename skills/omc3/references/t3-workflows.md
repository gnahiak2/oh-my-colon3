# :3 Code workflows

:3 Code runs `omc3-ulw` steps 8 to 11, `omc3-code-review` steps 3 and 5, and every round of `omc3-climb` as the workflow of the same name from `omc3.ts`. They have no in-thread path: start no child and keep judgment steps.

`T3CLI` names the app CLI: `T3CLI=$(omc3 paths --t3)`, run quoted; it is off `PATH`, and a bare `t3` may belong to T3 Code.

## Check :3 Code Workflows

Run `"$T3CLI" workflow list --json`, and read `$COLON3CODE_THREAD_ID`. When the command fails or the variable is empty, print one line and stop:

`<skill> needs :3 Code Workflows: turn it on in :3 Code Settings → Labs → Workflows, then run <skill> again (<first error line>)`

Before any start, run `root=$(omc3 paths --root)`, the main checkout also in a linked worktree. Call `t3_project_list` and read every page until a project's `workspaceRoot` equals `$root`. If none matches, stop before the start and ask the owner to add the folder with `t3_project_create` (`title`, `workspaceRoot`) or `"$T3CLI" project add <root>` (the CLI has no list command), adding it only on the owner's yes.

Done when: the command printed JSON, the variable is set, and a project matches, or the owner has the one line or offer.

## Start a run

1. Write the input JSON to a `mktemp` file; in `plan` mode, pass it single-quoted to `--input` instead.
2. Run `"$T3CLI" workflow start <workflow> --input "$(cat <file>)" --key <key>`.
3. When step 2 fails, print that line and stop. When the error names no workflow `omc3-<name>`, add that only a user install copies the workflow file.
4. Tell the owner the run id. End your turn.

The last step sends this thread `omc3-<name> workflow run <id> ...`, also when it stops or is cancelled. It can arrive before the result is saved: read `"$T3CLI" workflow show <id> --json` every few seconds until the run is `completed` with a `result`, or `stopped`, `cancelled`, or `skipped`; after 5 minutes, report it late. For a stopped or cancelled run, give the reason and ask whether to start again. A paused run sends nothing. After a context reset, find runs with `"$T3CLI" workflow list --tag <ulw | code-review | climb>`.

Done when: the run started and your turn ended, or the owner has the one line.

## omc3-ulw input

Before the run, commit the build with `omc3 git commit -m "<message>" --plan <slug>`. `base` is the commit before your first build commit. Key: `omc3-ulw/<slug>/<head>`.

```json
{
  "project": "<omc3 paths --root>",
  "plan": "<slug>",
  "round": 1,
  "base": "<commit before the build>",
  "head": "<git rev-parse HEAD>",
  "review": "<oracle | review | off, by step 8>",
  "family": "<your driver>",
  "context": "<objective, done conditions, plan Summary>",
  "scope": ["<scope path>"],
  "checks": ["<each verify command and final check command>"],
  "flows": "<device flows with steps and expected results, or empty>",
  "thread": "<$COLON3CODE_THREAD_ID>",
  "omc3": ["<omc3, or the omc3 paths --shim path when that file exists>"]
}
```

QA holds the one pool place `omc3-qa`, so one QA agent runs at a time on this machine. The workflow opens no PR. From round 2, add earlier findings and responses to `context`.

`result` holds `outcome` (`verified`, `checks-failed`, or `blocked`), `head`, `review` (the verdict, `findings`, and `fixes`), `fixes`, `qa` (the last run), `qaRuns`, and `qaHistory` (every run with its commit). On the message, go to `omc3-ulw` step 9.

## omc3-code-review input

Start it after step 2. Key: `omc3-code-review/<slug>/r<round>`.

```json
{
  "project": "<omc3 paths --root>",
  "checkout": "<git rev-parse --show-toplevel>",
  "slug": "<slug>",
  "round": 1,
  "intent": "<what the change does, and the rule files of a PR>",
  "groups": [{ "unit": "G1", "role": "review", "task": "<diff command, paths, intent>", "against": "" }],
  "oracle": "<your driver, or null>",
  "pr": "<the PR URL, or empty>",
  "profile": "<the run's --profile, or empty>",
  "thread": "<$COLON3CODE_THREAD_ID>",
  "omc3": ["<omc3, or the omc3 paths --shim path when that file exists>"]
}
```

- Small shape: one group with `"unit": "oracle"` and `"role": "oracle"` when `review.oracle` is `on`, with `oracle` `null`.
- Large shape: one `review` group per file group, with `oracle` your driver when `review.oracle` is `on`.
- With `review.families: both`, set each group's `against` and `unit` as step 2 says, and `"strict": true`.
- From round 2, add the earlier findings and your responses to `intent`.
- `pr` makes the PR the run's subject. Without it, the subject is this thread.
- Reviewers run in plan mode and read with `git -C <checkout>`, so uncommitted changes count. Run the step 6 fix loop in this thread.

The message holds a short findings report. Merge `result.groups` and `result.oracle` by step 4, and report and offer the fix loop by step 6. The fix review is the next round with one `FIX` group, `"against": "<your driver>"`, and no oracle.

## omc3-climb input

Start it after `omc3-climb` step 2. Key: `omc3-climb/<slug>/<head>/<UTC time of the launch>`, new for each launch.

```json
{
  "project": "<omc3 paths --root>",
  "checkout": "<git rev-parse --show-toplevel>",
  "slug": "<slug>",
  "head": "<git rev-parse HEAD>",
  "goal": "<objective and its limits, for the change agent>",
  "rubric": "<what the judges score; no target, no round>",
  "categories": ["<category>"],
  "target": 9,
  "direction": "up",
  "maxRounds": 10,
  "plateau": { "rounds": 2, "minGain": 0.2 },
  "judges": [{ "name": "sol", "tier": 1, "against": "", "command": "" }],
  "references": [{ "name": "<reference>", "files": ["<absolute path>"] }],
  "beat": ["<reference>"],
  "gates": ["<command>"],
  "capture": "<command that writes files to $OMC3_CLIMB_OUT, or empty>",
  "change": "execute",
  "evidence": "<omc3 paths --evidence>",
  "thread": "<$COLON3CODE_THREAD_ID>",
  "omc3": ["<omc3, or the omc3 paths --shim path when that file exists>"]
}
```

- A judge with a `command` runs it in each round's checkout and reads its last line's number. An empty `command` means the `judge` role, with `--against <against>` when set.
- Names of judges, references, and categories match `^[a-z0-9][a-z0-9-]{0,31}$`. Empty `categories` gives one category, `overall`.
- Round 1 runs gates and capture in `checkout` at `head`; its capture is the baseline. Each round first checks its checkout is at its commit with no uncommitted tracked change; later rounds use the change agent's worktree.
- Each round copies `current`, `baseline`, and each reference to `<evidence>/climb-<key>/<label>-<k>.<ext>` under a random key and shuffled labels; the baseline score corrects judge drift.
- One `change` agent thread makes every change from judges' findings, committing in its own worktree. It fixes a failed gate twice per round; then the run stops.
- At a plateau or round limit, the run asks the owner to `stop`, `raise limit`, or `change approach`. The last two allow 5 more rounds and restart the plateau window; the owner's optional reason goes to the change agent. Its kind is `climb`, so `"$T3CLI" workflow questions --kind climb` lists open ones.

`result` holds `outcome` (`met`, `plateau`, or `limit`), `round`, `reason`, `head`, the Markdown `table`, `scores`, `changes`, and `declined`.
