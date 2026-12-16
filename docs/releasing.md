# Release oh-my-colon3

This page is for the owner. A release has the npm package `oh-my-colon3` and one GitHub release with the binary archives. When you push a `v<version>` tag, the workflow `.github/workflows/release.yml` builds the release, publishes the npm package, and creates the GitHub release. [Spec section 17](spec.md#17-packaging-and-release) describes the release script and the workflows.

Before the first automated release, do the steps in [Set up once](#set-up-once).

## Publish a release

Do these steps in order, in the repository root. Start on `main` with a clean working tree: `git status --short` prints nothing. Each step must pass before you start the next step. Replace `<version>` with the new version, such as `0.2.0`.

1. Set the new version in the `version` field of `package.json`.
2. Run the type check and all tests:

   ```sh
   mise exec -- bun run verify
   ```

3. Commit the version change and push it:

   ```sh
   git commit -m "release v<version>" package.json
   git push origin main
   ```

4. Tag that commit and push the tag. The release must come from the commit that you tested:

   ```sh
   git tag v<version>
   git push origin v<version>
   ```

5. Wait for the release workflow. To follow it, run `gh run watch` and select the `Release` run. The workflow does these jobs:
   - `verify` runs the CI workflow `.github/workflows/ci.yml` on the tagged commit.
   - `build` checks that the tag is `v` plus the `version` of `package.json`. Then it runs `bun scripts/release.ts`, checks the 6 archives against `SHA256SUMS`, and uploads `dist/release` as the artifact `release`.
   - `npm` publishes `oh-my-colon3` with `npm publish --access public --tag latest`. It uses npm trusted publishing, so no npm token is stored in GitHub.
   - `github` creates the GitHub release `v<version>` with the 6 archives and `SHA256SUMS`, and with notes that GitHub generates.
6. Check each channel on a clean machine, or in a fresh user account. Each command must print the new version:

   ```sh
   mise use -g github:gnahiak2/oh-my-colon3@<version>
   omc3 --version
   npx oh-my-colon3 --version
   bunx oh-my-colon3 --version
   ```

   Keep `@<version>` in the mise command. Recent mise versions hide a release for its first 24 hours, through the setting `minimum_release_age`. Without the pin, mise installs the previous release in that time, or fails when no older release exists. Check the one-shot package as `npx oh-my-colon3` and `bunx oh-my-colon3`. `npx` needs Node, and `bunx` also works with only Bun.

## Set up once

On npmjs.com:

1. Open the npm package `oh-my-colon3`, then **Settings** > **Trusted publishing**. Add a trusted publisher of type **GitHub Actions** with these values:
   - Organization or user: `gnahiak2`
   - Repository: `oh-my-colon3`
   - Workflow filename: `release.yml`
   - Environment: `npm`
   - Allowed actions: check **Allow `npm publish`**. Leave **Allow `npm dist-tag`** unchecked.

   As an alternative, run this command once. It needs npm 11.15 or later and your 2FA:

   ```sh
   npm trust github oh-my-colon3 --file release.yml --repo gnahiak2/oh-my-colon3 --env npm --allow-publish
   ```

   A new trusted publisher configuration expires when no publish uses it within two days. Add it shortly before you push the tag of the first automated release. Read [trusted publishers](https://docs.npmjs.com/trusted-publishers/) for the details.

2. After the first automated release succeeds, open **Settings** > **Publishing access** for the package. Select "Require two-factor authentication and disallow tokens". This setting blocks token publishes. It does not block the trusted publisher of the workflow.

On your machine:

1. Use the pinned npm 11.21.1 release, which includes the October bundled dependency security fixes and supports `npm trust`. Run `mise install`, then check the version with `mise exec -- npm --version`.
2. Log in to npm with `npm login`.
3. Log in to GitHub with `gh auth login`, with write access to `gnahiak2/oh-my-colon3`.
4. Install the repository tools as a contributor does: run `mise install` and `bun install` in the clone.

On GitHub:

1. Add a tag ruleset for `v*` in **Settings** > **Rules** > **Rulesets**, so that only you can create release tags. A pushed `v*` tag publishes to npm with no other check.
2. The `npm` job creates the environment `npm` on its first run. To let only release tags use it, open **Settings** > **Environments** > `npm`, and add a deployment tag rule for `v*`.

If another person gets the right to push release tags, add an approval before npm publishes. One way: in **Settings** > **Environments** > `npm`, add yourself as a required reviewer. The `npm` job then waits for your approval. The other way: change `npm publish` to `npm stage publish` in `release.yml`, and approve each version on npmjs.com.

## Rules on `main` and release tags

Two rulesets protect the repository. Each ruleset lists you as an actor who can always bypass it.

- **Release tags** (target: tags `v*`): only you can create, update, or delete a release tag.
- **Main branch** (target: `refs/heads/main`): nobody can delete `main` or force-push to it. A commit reaches `main` only when the `verify` check of GitHub Actions passed. Because you bypass this ruleset, your direct pushes to `main`, such as doc fixes and release commits, still work.

`.github/CODEOWNERS` names you as the owner of every path, so GitHub asks for your review on each pull request. The `main` ruleset does not require that review. Pull requests are not required either.

## If a release job fails

To see the failed job and its log, run `gh run list --workflow release.yml` and then `gh run view <run-id> --log-failed`. If the cause is outside the repository, such as a missing trusted publisher, fix it and re-run only the failed jobs:

```sh
gh run rerun <run-id> --failed
```

A re-run uses the same commit. If the fix needs a code change, release a new version. A re-run does not repeat the work that is done:

- The `npm` job asks `npm view oh-my-colon3@<version> version`. If npm shows the version, the job skips the package. If npm answers `E404`, the job publishes the package. Any other answer fails the package.
- The `github` job skips a published release that has all 7 assets. If the release is a draft or has missing assets, the job fails and prints the recovery commands:

  ```sh
  gh release upload "v<version>" <files> --clobber
  gh release edit "v<version>" --draft=false
  ```

  Or delete the draft release and re-run the job.

If the `build` job fails because the tag does not match `package.json`, delete the tag with `git push origin :refs/tags/v<version>` and `git tag -d v<version>`. Then tag the correct commit again. A tag ruleset can block the deletion.

## Publish by hand

Use these steps when the workflow cannot publish, or when it stops partway. Do steps 1 to 4 of [Publish a release](#publish-a-release) first.

1. Check which channels are done already. A workflow run that stops partway can leave a published package or a GitHub release. Run this command:

   ```sh
   npm view oh-my-colon3@<version> version
   ```

   `npm view` prints the version when the package is published, and fails with `E404` when it is not. Then check the GitHub release:

   ```sh
   gh release view v<version>
   ```

   The command prints `release not found` when the release does not exist. If the release is a draft or lacks some of its 7 assets, use the recovery commands of [If a release job fails](#if-a-release-job-fails) in step 6, with `dist/release/github/*` as `<files>`.

2. Write the release files from the tagged commit:

   ```sh
   mise exec -- bun scripts/release.ts
   ```

   The script writes `dist/release/`: the npm package in `npm/oh-my-colon3/`, and one archive per platform with `SHA256SUMS` in `github/`. It publishes nothing. At the end, it prints the publish commands. It refuses an unsafe output directory, and it refuses a `skills/` directory that holds untracked or ignored files, such as `.DS_Store`. Remove those files and run the script again.

3. Publish the package. Skip this step if `oh-my-colon3@<version>` is published. npm asks for your 2FA code:

   ```sh
   (cd dist/release/npm/oh-my-colon3 && npm publish --access public)
   ```

   Use `npm publish`, not the `bun publish` command that the release script prints. `bun publish` uses a token. After you select "disallow tokens" in [Set up once](#set-up-once), a token publish fails. Before that setting, `bun publish --access public` also works.

4. Create the GitHub release from the tag, with the archives and `SHA256SUMS`. Skip this step if the release `v<version>` exists:

   ```sh
   gh release create v<version> --verify-tag dist/release/github/*
   ```

   `--verify-tag` stops the command when the tag is not on GitHub. Without it, `gh` creates the tag from the last commit of the default branch, which can differ from the commit that you released. The release script prints this command without `--verify-tag`. Use the command of this step.

5. Do step 6 of [Publish a release](#publish-a-release).

## The first release of the fork

The fork's npm package `oh-my-colon3` is published, and the GitHub repository `gnahiak2/oh-my-colon3` exists. There is no GitHub release yet, so the mise channel and the release binary become available only after the first GitHub release.

Before the first automated release:

1. Confirm [Set up once](#set-up-once) is done on npmjs.com and on GitHub. The trusted publishers name this repository, `release.yml`, and the `npm` environment.
2. Run [Publish a release](#publish-a-release) with the new version. The `npm` job skips a version that is already published, so the first run can publish `oh-my-colon3` for a new version and create the GitHub release.

No GitHub release has been created yet. The install guide marks the mise and release-binary channels as available after the first GitHub release.

## If mise installs the binary under another name

The release binary installs as `omc3` with no rename.

The archive holds one file, `omc3`, and mise keeps the name of the file in the archive. If `mise use github:gnahiak2/oh-my-colon3` installs the binary under another name than `omc3`, use the `rename_exe` option of the mise [GitHub backend](https://mise.jdx.dev/dev-tools/backends/github.html) to name it `omc3`. Then record the fix in the release binary section of [the install guide](install.md#release-binary), so that users run the same command.

## Pull changes from upstream

The fork is a renamed copy of another project, and this repository pulls that project's new commits. `.github/workflows/upstream-sync.yml` runs once a day at 03:17 UTC, and on demand. It proposes the upstream commits as one pull request against `main`. It never merges and never publishes. The upstream repository is the one in the Credits section of the README.

The sync does these steps:

1. `plan` in `scripts/upstream-sync.ts` fetches upstream as data and renames its tree: every path, every text file, and every symlink target. The rules sit at the top of the script; a binary file passes through unchanged.
2. It writes that renamed tree as a commit on the branch `upstream-renamed`, one commit per synced upstream head, with `Upstream-Commit: <sha>` in the message. The first commit of the branch is the renamed tree of the fork point, `cd43c6c`.
3. It merges the new vendor commit into `main` in memory, with the last synced vendor commit as the merge base (`git merge-tree --write-tree --merge-base=...`). Only the real upstream change reaches the pull request; the fork's own edits stay.
4. It records the synced upstream commit in `.upstream-sync.json` on `main`, updates the branch `upstream-sync`, and opens or updates one pull request titled `chore: sync upstream <project> <short sha>`.

A merged pull request advances `.upstream-sync.json`, also when you use the squash button, so the next run starts from the new base. A closed pull request changes nothing on `main`, and its vendor commits stay on `upstream-renamed`.

These paths never reach a pull request: all of `.github/` (a `GITHUB_TOKEN` cannot push a workflow change, and an upstream workflow change needs your eyes), `site/` and the brand art the fork deleted, `docs/research/` and `plans/` (dated records that keep the names of their time), `LICENSE`, and the legacy migration test the fork removed. The pull request body lists the excluded paths that upstream changed.

The workflow has three jobs, because upstream is untrusted input:

- `prepare` (`contents: read`) fetches upstream as data and runs only this repository's own script, from `main`. It uploads a git bundle of the result and a report.
- `verify` (`contents: read`, no secrets) checks out the merged tree and runs `bun install --frozen-lockfile` and `bun run verify`. A failure does not fail the sync; the pull request body says what failed, and the job output holds the detail.
- `publish` (`contents: write`, `pull-requests: write`) pushes the prepared commits and calls `gh`. It never checks out or runs the prepared tree.

GitHub starts no CI run for a pull request that `GITHUB_TOKEN` opened, which is why the `verify` job exists.

### Run the sync by hand

From the repository page, open **Actions** > **Upstream sync** > **Run workflow**. To follow the run, use `gh run watch`. From a terminal:

```sh
gh workflow run upstream-sync.yml
gh run watch
```

Locally, the two commands are separate, so nothing is pushed until you have read the report:

```sh
mkdir -p "$TMPDIR/upstream-sync"
bun scripts/upstream-sync.ts plan --upstream-url <upstream URL> --origin origin --out "$TMPDIR/upstream-sync"
bun scripts/upstream-sync.ts publish --report "$TMPDIR/upstream-sync/report.json" --bundle "$TMPDIR/upstream-sync/sync.bundle" --repo gnahiak2/oh-my-colon3
```

`plan` writes `report.json`, `pr-body.md`, and `sync.bundle`, and also `conflicts.patch` when a file conflicted. `publish` needs `gh auth login` and push access. A run with no new upstream commit prints `No change` and opens nothing.

### Handle a conflict

A conflict means upstream changed lines that the fork changed too. The sync keeps the fork's version of each conflicted file and opens the pull request as a draft, so no conflict marker reaches a commit. The upstream diff of those files is the `conflicts.patch` artifact of the run, and the body lists the files.

To resolve it, edit the files on the `upstream-sync` branch, commit, and merge the pull request before the next scheduled run. The merged `.upstream-sync.json` moves the base, so the next run starts from it.

The sync never pushes over a commit it did not write. If `upstream-sync` holds your fix and a later run stops with `commits that the sync did not write`, merge or close that pull request and delete the branch on GitHub. The vendor commits stay on `upstream-renamed`, and the next upstream commit rebuilds the branch and opens a new pull request.

If you close a pull request that the sync opened, it does not open another one for the same upstream head; the run says so. When upstream moves on, the proposal is different, and the sync opens a new pull request.

### Settings and maintenance

In **Settings** > **Actions** > **General**, turn on "Allow GitHub Actions to create and approve pull requests". Leave the default workflow permissions read-only: the `publish` job asks for the write access that it needs. Without that setting, `publish` fails with a message that names it.

The `main` ruleset waits for the `verify` check of `ci.yml`, which never runs on a pull request that `GITHUB_TOKEN` opened. Read the `verify` job of the sync run instead; because you bypass the ruleset, you can still merge the pull request.

GitHub turns a `schedule` trigger off in a public repository after 60 days without activity in the repository. Run the workflow by hand, or push any commit, to turn it on again.
