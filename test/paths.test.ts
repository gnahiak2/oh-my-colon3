import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  claudeConfigDir,
  claudeSettingsPath,
  configDir,
  colon3codeHomeDir,
  colon3codeSettingsPath,
  findProjectRoot,
  mainCheckoutOf,
  shadowedWorktreeState,
  skillRoots,
  t3Command,
} from "../src/paths.ts";
import { gitRepo, tempDir } from "./helpers.ts";

const HOME = "/fake/home";

test("configDir prefers OMC3_CONFIG_DIR, then XDG_CONFIG_HOME, then ~/.config", () => {
  assert.equal(configDir({ OMC3_CONFIG_DIR: "/omc3", XDG_CONFIG_HOME: "/xdg" }, HOME), "/omc3");
  assert.equal(configDir({ XDG_CONFIG_HOME: "/xdg" }, HOME), "/xdg/oh-my-colon3");
  assert.equal(configDir({}, HOME), "/fake/home/.config/oh-my-colon3");
  assert.equal(configDir({ OMC3_CONFIG_DIR: "", XDG_CONFIG_HOME: "" }, HOME), "/fake/home/.config/oh-my-colon3");
});

test("claude paths honor CLAUDE_CONFIG_DIR", () => {
  assert.equal(claudeConfigDir({}, HOME), "/fake/home/.claude");
  assert.equal(claudeConfigDir({ CLAUDE_CONFIG_DIR: "/cc" }, HOME), "/cc");
  assert.equal(claudeSettingsPath({}, HOME), "/fake/home/.claude/settings.json");
  assert.equal(claudeSettingsPath({ CLAUDE_CONFIG_DIR: "/cc" }, HOME), "/cc/settings.json");
});

test("skillRoots uses the agents, claude, and gemini roots", () => {
  assert.deepEqual(skillRoots({}, HOME), {
    agents: "/fake/home/.agents/skills",
    claude: "/fake/home/.claude/skills",
    gemini: "/fake/home/.gemini/config/skills",
  });
  assert.equal(skillRoots({ CLAUDE_CONFIG_DIR: "/cc" }, HOME).claude, "/cc/skills");
});

test("the :3 Code home and settings honor COLON3CODE_HOME", () => {
  assert.equal(colon3codeHomeDir({}, HOME), "/fake/home/.colon3code");
  assert.equal(colon3codeHomeDir({ COLON3CODE_HOME: "/c3" }, HOME), "/c3");
  assert.equal(colon3codeHomeDir({ COLON3CODE_HOME: "" }, HOME), "/fake/home/.colon3code", "an empty value counts as unset");
  assert.equal(colon3codeHomeDir({ T3CODE_HOME: "/t3" }, HOME), "/fake/home/.colon3code", "the T3 Code home is ignored");
  assert.equal(colon3codeSettingsPath({}, HOME), "/fake/home/.colon3code/userdata/settings.json");
  assert.equal(colon3codeSettingsPath({ COLON3CODE_HOME: "/c3" }, HOME), "/c3/userdata/settings.json");
});

test("t3Command takes OMC3_T3, then COLON3CODE_CLI_PATH, then the app's wrapper, then PATH", () => {
  const home = tempDir();
  const wrapper = join(home, ".colon3code", "bin", "t3");
  assert.equal(t3Command({}, home), "t3");
  mkdirSync(dirname(wrapper), { recursive: true });
  writeFileSync(wrapper, "");
  assert.equal(t3Command({}, home), wrapper);
  assert.equal(t3Command({ COLON3CODE_CLI_PATH: "/app/t3" }, home), "/app/t3");
  assert.equal(t3Command({ COLON3CODE_CLI_PATH: "/app/t3", OMC3_T3: "/omc3-t3" }, home), "/omc3-t3");
  assert.equal(t3Command({ COLON3CODE_CLI_PATH: "" }, home), wrapper, "an empty value counts as unset");
  assert.equal(t3Command({ OMC3_T3: "" }, home), wrapper, "an empty OMC3_T3 counts as unset");
  assert.equal(t3Command({ COLON3CODE_CLI_PATH: "/app/t3", T3CODE_HOME: join(home, "t3-code") }, home), "/app/t3");
  assert.equal(t3Command({ COLON3CODE_HOME: join(home, "app") }, home), "t3", "a home without the wrapper falls back to PATH");
  assert.equal(t3Command({ COLON3CODE_HOME: join(home, "app"), T3CODE_HOME: home }, home), "t3", "the T3 Code home is never read");
});

test("findProjectRoot finds the nearest ancestor with .git or .omc3", () => {
  const root = tempDir();
  const repo = join(root, "repo");
  const deep = join(repo, "a", "b");
  mkdirSync(join(repo, ".git"), { recursive: true });
  mkdirSync(deep, { recursive: true });
  assert.equal(findProjectRoot(deep), repo);
  assert.equal(findProjectRoot(repo), repo);

  mkdirSync(join(repo, "a", ".omc3"));
  assert.equal(findProjectRoot(deep), join(repo, "a"));
});

test("findProjectRoot returns cwd when no marker exists", () => {
  const root = tempDir();
  const dir = join(root, "plain", "dir");
  mkdirSync(dir, { recursive: true });
  const found = findProjectRoot(dir);
  // On some machines the temp directory sits inside a repository; then the root is above `root`.
  assert.ok(found === dir || root.startsWith(`${found}${sep}`), found);
});

// A main checkout with one commit and a linked worktree next to it.
function worktreeRepo() {
  const root = tempDir();
  const main = join(root, "main");
  const worktree = join(root, "wt");
  const git = gitRepo(root, main);
  git(["worktree", "add", "-q", worktree]);
  return { root, main, worktree, git };
}

test("mainCheckoutOf takes a relative or absolute commondir, and rejects a bare or broken layout", () => {
  const root = tempDir();
  const gitDir = join(root, "repo", ".git", "worktrees", "wt");
  const worktree = join(root, "wt");
  mkdirSync(gitDir, { recursive: true });
  mkdirSync(worktree);
  writeFileSync(join(worktree, ".git"), "gitdir: ../repo/.git/worktrees/wt\n");
  writeFileSync(join(gitDir, "commondir"), "../..\n");
  const config = join(root, "repo", ".git", "config");
  writeFileSync(config, "[core]\n\tbare = false\n");
  assert.equal(mainCheckoutOf(worktree), join(root, "repo"));
  for (const text of ["[core]\n\tbare = true\n", "[Core]\n\tBare = yes ; comment\n", "[core]\n\tbare\n"]) {
    writeFileSync(config, text);
    assert.equal(mainCheckoutOf(worktree), undefined, `bare: ${JSON.stringify(text)}`);
  }
  writeFileSync(config, '[core "x"]\n\tbare = true\n[core]\n\tbare = false\n');
  assert.equal(mainCheckoutOf(worktree), join(root, "repo"), "a subsection is not [core]");
  writeFileSync(config, "[core]\n\tbare = false\n");
  writeFileSync(join(gitDir, "commondir"), `${join(root, "repo", ".git")}\n`);
  assert.equal(mainCheckoutOf(worktree), join(root, "repo"));

  const bare = join(root, "bare.git", "worktrees", "wt");
  mkdirSync(bare, { recursive: true });
  writeFileSync(join(bare, "commondir"), "../..\n");
  writeFileSync(join(worktree, ".git"), `gitdir: ${bare}\n`);
  assert.equal(mainCheckoutOf(worktree), undefined, "a bare repository has no main checkout");

  writeFileSync(join(worktree, ".git"), `gitdir: ${join(root, "gone")}\n`);
  assert.equal(mainCheckoutOf(worktree), undefined, "a broken gitdir");
  writeFileSync(join(worktree, ".git"), "not a gitdir line\n");
  assert.equal(mainCheckoutOf(worktree), undefined);
});

test("findProjectRoot resolves a linked worktree to its main checkout", () => {
  const { main, worktree } = worktreeRepo();
  mkdirSync(join(worktree, "src"));
  assert.equal(realpathSync(findProjectRoot(join(worktree, "src"))), realpathSync(main), "main without .omc3");
  mkdirSync(join(main, ".omc3"));
  assert.equal(realpathSync(findProjectRoot(worktree)), realpathSync(main), "main with .omc3");
  mkdirSync(join(worktree, ".omc3"));
  assert.equal(realpathSync(findProjectRoot(worktree)), realpathSync(main), "the worktree's own .omc3 never wins");
  assert.equal(findProjectRoot(main), main, "a normal checkout is unchanged");
  assert.equal(findProjectRoot(worktree), main, "the root keeps the path form of the cwd");
});

test("findProjectRoot keeps a worktree of a bare repository stored at <repo>/.git", () => {
  const root = tempDir();
  const seed = join(root, "seed");
  const git = gitRepo(root, seed);
  const common = join(root, "repo", ".git");
  git(["init", "-q", "--bare", "-b", "main", common], root);
  git(["push", "-q", common, "main"]);
  const worktree = join(root, "wt");
  git(["worktree", "add", "-q", worktree, "main"], common);
  assert.equal(mainCheckoutOf(worktree), undefined);
  assert.equal(findProjectRoot(worktree), worktree);
});

test("findProjectRoot keeps a worktree whose gitdir is broken", () => {
  const { worktree } = worktreeRepo();
  writeFileSync(join(worktree, ".git"), `gitdir: ${join(worktree, "gone")}\n`);
  assert.equal(findProjectRoot(worktree), worktree);
});

test("shadowedWorktreeState reports a worktree .omc3 with plans", () => {
  const { main, worktree } = worktreeRepo();
  assert.equal(shadowedWorktreeState(worktree), undefined);
  mkdirSync(join(worktree, ".omc3", "plans"), { recursive: true });
  writeFileSync(join(worktree, ".omc3", "plans", "notes.txt"), "x\n");
  mkdirSync(join(worktree, ".omc3", "plans", "dir.md"));
  writeFileSync(join(worktree, ".omc3", "ledger.jsonl"), "");
  assert.equal(shadowedWorktreeState(worktree), undefined, "only regular .md files in plans count");
  writeFileSync(join(worktree, ".omc3", "plans", "x.md"), "# x\n");
  assert.deepEqual(shadowedWorktreeState(worktree), { worktree, main, dir: join(worktree, ".omc3") });
  mkdirSync(join(main, ".omc3", "plans"), { recursive: true });
  writeFileSync(join(main, ".omc3", "plans", "y.md"), "# y\n");
  assert.equal(shadowedWorktreeState(main), undefined, "the main checkout is never shadowed");

  const legacy = worktreeRepo();
  mkdirSync(join(legacy.worktree, ".omc3", "plans"), { recursive: true });
  writeFileSync(join(legacy.worktree, ".omc3", "plans", "x.md"), "# x\n");
  assert.deepEqual(shadowedWorktreeState(legacy.worktree), { worktree: legacy.worktree, main: legacy.main, dir: join(legacy.worktree, ".omc3") });
});
