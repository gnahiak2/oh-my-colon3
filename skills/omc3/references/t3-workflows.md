# :3 Code workflows

:3 Code runs `omc3-ulw` steps 8 to 11, `omc3-code-review` steps 3 and 5, and every round of `omc3-climb` as the durable workflow of the same name, from `omc3.ts` in the workflows folder. These steps have no in-thread path. You start no child for them and keep the judgment steps.

`T3CLI` names the app CLI: `T3CLI=$(omc3 paths --t3)`, run quoted; it is off `PATH`, and a bare `t3` may belong to T3 Code.

## Check :3 Code Workflows

Run `"$T3CLI" workflow list --json`, and read `$COLON3CODE_THREAD_ID`. When the command fails or the variable is empty, print one line and stop:

`<skill> needs :3 Code Workflows: turn it on in :3 Code Settings → Labs → Workflows, then run <skill> again (<first error line>)`

Done when: the command printed JSON and the variable is set, or the owner has the one line.

## Start a run

1. Write the input JSON to a `mktemp` file. In `plan` mode, pass it in single quotes to `--input` instead.
2. Run `"$T3CLI" workflow start <workflow> --input "$(cat <file>)" --key <key>`.
3. When step 2 fails, print the one line above and stop. When the error names no workflow `omc3-<name>`, add that only a user install copies the workflow file.
4. Tell the owner the run id. End your turn.

The run's last step sends this thread a message, `omc3-<name> workflow run <id> ...`, also when it stops or is cancelled. It can come before the result is saved: read `"$T3CLI" workflow show <id> --json` every few seconds until the run is `completed` with a `result`, or `stopped`, `cancelled`, or `skipped`. After 5 minutes, report it late. For a stopped or cancelled run, give the reason, and ask whether to start a new run. A paused run sends nothing. After a context reset, find runs with `"$T3CLI" workflow list --tag <ulw | code-review | climb>`.

Done when: the run started and your turn ended, or the owner has the one line.

## omc3-ulw input

Before the run, commit the build with `omc3 git commit -m "<message>" --plan <slug>`. `base` is the commit before your first build commit of the run. Key: `omc3-ulw/<slug>/<head>`.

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

QA holds the one place in the pool `omc3-qa`, so one QA agent runs at a time on this machine. The workflow opens no PR. From round 2, add each earlier finding and your response to `context`.

`result` holds `outcome` (`verified`, `checks-failed`, or `blocked`), `head`, `review` (the verdict, `findings`, and `fixes`), `fixes`, `qa` (the last run), `qaRuns`, and `qaHistory` (every run with its commit). When the message comes, go to `omc3-ulw` step 9.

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

- The small shape is one group with `"unit": "oracle"` and `"role": "oracle"` when `review.oracle` is `on`. Then `oracle` is `null`.
- The large shape has one `review` group per file group, and `oracle` is your driver when `review.oracle` is `on`.
- With `review.families: both`, set each group's `against` and `unit` as step 2 says, and `"strict": true`.
- From round 2, add the earlier findings and your responses to `intent`.
- `pr` makes the PR the run's subject. Without it, the subject is this thread.
- Reviewers run in plan mode and read the change with `git -C <checkout>`, so uncommitted changes count. You run the step 6 fix loop in this thread.

When the message comes, it holds a short report of the findings. Merge `result.groups` and `result.oracle` by step 4, report by step 6, and offer the fix loop there. The fix review is the next round with one `FIX` group, `"against": "<your driver>"`, and no oracle.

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

- A judge with a `command` runs it in each round's checkout and reads the number on its last line. A judge with an empty `command` is the `judge` role, with `--against <against>` when `against` is set.
- Names of judges, references, and categories match `^[a-z0-9][a-z0-9-]{0,31}$`. Empty `categories` gives one category, `overall`.
- Round 1 runs the gates and capture in `checkout` at `head`; its capture is the baseline. Each round first checks that its checkout is at its commit with no uncommitted change to a tracked file. Later rounds run them in the change agent's worktree.
- Each round copies `current`, `baseline`, and each reference to `<evidence>/climb-<key>/<label>-<k>.<ext>` under a random key and shuffled labels. The baseline score corrects judge drift.
- One agent thread of the `change` role makes every change from the judges' findings and commits it in its own worktree. It fixes a failed gate twice per round; then the run stops.
- At a plateau or round limit, the run asks the owner to `stop`, `raise limit`, or `change approach`. The last two allow 5 more rounds and restart the plateau window. The owner's optional reason goes to the change agent. The question has the kind `climb`, so `"$T3CLI" workflow questions --kind climb` lists the open ones.

`result` holds `outcome` (`met`, `plateau`, or `limit`), `round`, `reason`, `head`, the Markdown `table`, `scores`, `changes`, and `declined`.
