import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "bun:test";
import assert from "node:assert/strict";
import { gitRepo, tempDir } from "../helpers.ts";
import { runMain, runOk } from "../run.ts";

// A main checkout with one commit and a linked worktree; `run` calls main() with the cwd in the worktree.
function worktreeProject() {
  const root = tempDir("omc3-wt-");
  const project = join(root, "project");
  const worktree = join(root, "wt");
  gitRepo(root, project)(["worktree", "add", "-q", worktree]);
  const run = (argv: string[], cwd = worktree) => runMain(argv, { root, cwd });
  const ok = (argv: string[], cwd = worktree, message?: string) => runOk(argv, { root, cwd }, message);
  return { root, project, worktree, run, runOk: ok };
}

const WARNING = /^warning: .*[/\\]wt[/\\]\.omc3 holds plans that omc3 no longer reads; move them to .*[/\\]project[/\\]\.omc3$/;

test("init and plan new from a worktree write under the main checkout's .omc3", async () => {
  const p = worktreeProject();
  for (const argv of [["init"], ["plan", "new", "w1"]]) {
    const { ctx } = await p.runOk(argv);
    assert.doesNotMatch(ctx.err(), /warning/, `${argv.join(" ")} prints no warning`);
  }
  assert.ok(existsSync(join(p.project, ".omc3", "config.jsonc")));
  assert.ok(existsSync(join(p.project, ".omc3", "plans", "w1.md")));
  assert.ok(!existsSync(join(p.worktree, ".omc3")), "the worktree gets no .omc3");

  await p.runOk(["plan", "status", "w1"], p.project);
});

test("omc3 paths prints the main checkout's paths from a worktree", async () => {
  const p = worktreeProject();
  const evidence = await p.runOk(["paths", "--evidence"]);
  assert.equal(evidence.ctx.out(), `${join(p.project, ".omc3", "evidence")}\n`);

  const root = await p.run(["paths", "--root"]);
  assert.equal(realpathSync(root.ctx.out().trim()), realpathSync(p.project));

  const json = await p.runOk(["paths", "--json"]);
  const omc3 = join(p.project, ".omc3");
  assert.deepEqual(JSON.parse(json.ctx.out()), {
    root: p.project,
    omc3,
    plans: join(omc3, "plans"),
    grills: join(omc3, "grills"),
    evidence: join(omc3, "evidence"),
    config: join(omc3, "config.jsonc"),
    shim: join(omc3, "bin", "omc3"),
    t3: "t3",
  });
});

test("omc3 paths prints text lines, JSON, or one path per flag", async () => {
  const p = worktreeProject();
  const omc3 = join(p.project, ".omc3");
  const expected: Record<string, string> = {
    root: p.project,
    omc3,
    plans: join(omc3, "plans"),
    grills: join(omc3, "grills"),
    evidence: join(omc3, "evidence"),
    config: join(omc3, "config.jsonc"),
    shim: join(omc3, "bin", "omc3"),
    t3: "t3",
  };
  const text = await p.runOk(["paths"], p.project);
  assert.equal(text.ctx.out(), Object.entries(expected).map(([name, path]) => `${name}: ${path}\n`).join(""));
  for (const flag of ["root", "plans", "grills", "evidence", "config", "shim", "t3"]) {
    const one = await p.runOk(["paths", `--${flag}`], p.project);
    assert.equal(one.ctx.out(), `${expected[flag]}\n`, flag);
  }
  assert.equal((await p.run(["paths", "--root", "--plans"])).code, 2);
  assert.equal((await p.run(["paths", "--json", "--root"])).code, 2);
  assert.equal((await p.run(["paths", "extra"])).code, 2);
  assert.equal((await p.run(["paths", "--ledger"])).code, 2, "the ledger is retired");
  assert.equal((await p.run(["paths", "--t3", "--root"])).code, 2);
});

test("omc3 paths --t3 prints the command of :3 Code, from a variable or the app's own wrapper", async () => {
  const p = worktreeProject();
  const home = join(p.root, "home");
  const at = (env: Record<string, string | undefined>) => runMain(["paths", "--t3"], { root: p.root, env });
  assert.equal((await at({ HOME: home })).ctx.out(), "t3\n", "no wrapper and no variable gives a bare t3");

  const wrapper = join(home, ".colon3code", "bin", "t3");
  mkdirSync(dirname(wrapper), { recursive: true });
  writeFileSync(wrapper, "");
  assert.equal((await at({ HOME: home })).ctx.out(), `${wrapper}\n`);
  assert.equal((await at({ HOME: home, COLON3CODE_CLI_PATH: "/other/t3" })).ctx.out(), "/other/t3\n");
  assert.equal((await at({ HOME: home, COLON3CODE_CLI_PATH: "", OMC3_T3: "/omc3-t3" })).ctx.out(), "/omc3-t3\n", "an empty variable counts as unset");

  const t3Code = join(p.root, "t3-code");
  mkdirSync(join(t3Code, "bin"), { recursive: true });
  writeFileSync(join(t3Code, "bin", "t3"), "");
  assert.equal((await at({ HOME: home, COLON3CODE_HOME: join(p.root, "app"), T3CODE_HOME: t3Code })).ctx.out(), "t3\n", "the T3 Code home is ignored");
});

test("a worktree .omc3 with plans gives one shadowed-state warning and a hint; other state gives none", async () => {
  const p = worktreeProject();
  mkdirSync(join(p.worktree, ".omc3", "plans"), { recursive: true });
  writeFileSync(join(p.worktree, ".omc3", "config.jsonc"), "{}\n");
  mkdirSync(join(p.worktree, ".omc3", "plans", "dir.md"));
  writeFileSync(join(p.worktree, ".omc3", "ledger.jsonl"), "{}\n");
  for (const argv of [["plan", "list"], ["brief", "execute", "--task", "x"]]) {
    const quiet = await p.runOk(argv);
    assert.equal(quiet.ctx.err(), "", `${argv.join(" ")}: no plans in the worktree`);
  }
  writeFileSync(join(p.worktree, ".omc3", "plans", "x.md"), "# x\n");
  const warned = await p.runOk(["plan", "list"]);
  const lines = warned.ctx.err().trimEnd().split("\n");
  assert.equal(lines.length, 2, warned.ctx.err());
  assert.match(lines[0] ?? "", WARNING);
  assert.equal(
    lines[1],
    'hint: if git tracks them, untrack them with "git rm --cached" and commit; .omc3/.gitignore keeps plans out of git',
  );
  assert.equal((await p.run(["paths"])).ctx.err(), "", "paths does not warn");
  assert.equal((await p.run(["plan", "list"], p.project)).ctx.err(), "", "no warning from the main checkout");
});

test("init from a worktree of a bare repository at <repo>/.git writes the worktree's .omc3", async () => {
  const root = tempDir("omc3-wt-");
  const seed = join(root, "seed");
  const git = gitRepo(root, seed);
  const repo = join(root, "repo");
  git(["init", "-q", "--bare", "-b", "main", join(repo, ".git")], root);
  git(["push", "-q", join(repo, ".git"), "main"]);
  const worktree = join(root, "wt");
  git(["worktree", "add", "-q", worktree, "main"], join(repo, ".git"));
  await runOk(["init"], { root, cwd: worktree });
  assert.ok(existsSync(join(worktree, ".omc3", "config.jsonc")));
  assert.ok(!existsSync(join(repo, ".omc3")), "the bare repository gets no .omc3");
});
