# Issue pipeline

Four :3 Code workflows in `omc3.ts` work on issues and PRs with no owner question. Webhooks start `omc3-triage` (GitHub and Linear issues) and `omc3-pr-review` (GitHub PRs). A thread can start any of them by [Start a run](t3-workflows.md#start-a-run).

| Workflow | Does |
| --- | --- |
| `omc3-triage` | Comments a read-only triage. A clear LIGHT bug goes to `omc3-reproduce`, then `omc3-fix`; a clear LIGHT feature or chore goes to `omc3-fix`. |
| `omc3-reproduce` | Commits a failing test on `omc3/fix-<key>-<run>`. Returns `reproduced`, `command`, `rootCause`, `branch`, `worktree`, `thread`. |
| `omc3-fix` | Fixes under 200 lines, then `omc3-ulw` reviews and runs QA. Opens a draft PR only when the reviewer approves the commit that QA verified; else comments a hand-back with the branch. |
| `omc3-pr-review` | Runs `omc3-code-review` on the PR head and posts one comment. |

## Inputs

Every input takes `"project"` (`omc3 paths --root`), `"omc3"` (`["omc3"]`, or the `omc3 paths --shim` path), and an optional `"thread"` (`$COLON3CODE_THREAD_ID`) for the end message. Without `thread`, read the result with `"$T3CLI" workflow show <id> --json`. `$T3CLI` is the app CLI from [Check :3 Code Workflows](t3-workflows.md#check-3-code-workflows).

- `omc3-reproduce`, `omc3-fix`: exactly one of `"issue"` (web address) and `"goal"` (text). Key: `<workflow>/<slug>/<UTC time>`.
- `omc3-triage`: `"issue"`. `omc3-pr-review`: `"pr"`.

## Trust

A delivery needs the sender's HMAC signature, checked with the secret under service `omc3-webhook`, account `github` or `linear`: in the macOS Keychain, in the Linux keyring (`secret-tool`), or in `$XDG_CONFIG_HOME/oh-my-colon3/webhook-secrets/<account>` (mode 600). The run then reads the issue, the PR, and the repo's visibility back. A public repo needs the `auto` label. A claim after these checks makes a second delivery skip.

## Connect a repo or a Linear team

Show each write and ask before it, by the [write rules](../../omc3-setup/SKILL.md#write-rules).

1. Check `gh auth status`, and that `omc3 install` put the workflow file in place.
2. `"$T3CLI" workflow hooks` prints the paths of `github-issues`, `linear`, and `github-prs`. Ask for the :3 Code Connect origin, and prefix each path with it.
3. Read `"$T3CLI" workflow store list omc3/projects`, merge the entry, and write the whole map with `"$T3CLI" workflow store set omc3/projects '<json>'`. Keys: `github:<owner>/<repo>` in lowercase, `linear:<workspace>/<TEAM>`. Values: `{ "project": ..., "omc3": [...] }`.
4. Keep the secret in a shell variable, never printed or passed as an argument. Reuse an existing one (`security find-generic-password -s omc3-webhook -a <account> -w`, or `secret-tool lookup`).
   - GitHub: `secret=$(openssl rand -hex 32)`.
   - Linear: the user adds the `linear` URL in Linear Settings → API → Webhooks for the team's issues. Get its signing secret with `request_secret` and `delivery: "file"`, then `secret=$(cat <file>)`.
   - macOS: `printf 'add-generic-password -U -s omc3-webhook -a <account> -T /usr/bin/security -w %s\n' "$secret" | security -i`. Linux: `printf %s "$secret" | secret-tool store --label omc3-webhook service omc3-webhook account <account>`, else write the file under `umask 077`.
5. GitHub: write `{"name":"web","active":true,"events":["issues"],"config":{"url":"<github-issues URL>","content_type":"json","secret":"<secret>"}}` to a `mktemp` file, run `gh api repos/<owner>/<repo>/hooks --input <file>`, and delete the file. Repeat with `pull_request` and the `github-prs` URL.
6. Read back the store entry, `gh api repos/<owner>/<repo>/hooks`, and that the secret exists (without `-w`).

Done when: the store lists the entry, the secret exists, and GitHub lists both hooks or the Linear webhook is added.
