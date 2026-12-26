import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { test } from "bun:test";
import type { BriefJsonOutput, RouteOutput } from "../src/types.ts";
import { childEnv, CLI_PATH, gitEnv, gitRepo, PACKAGE_ROOT, spawnOmc3, tempDir } from "./helpers.ts";
import { contentTree } from "./install/fixture.ts";

const PACKAGE_VERSION = (JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")) as { version: string }).version;

function omc3Entries(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((name) => name.startsWith("omc3")) : [];
}

test("end to end: install, use every command in a project, then uninstall", () => {
  const root = tempDir("omc3-e2e-");
  const env = childEnv(root);
  const home = env.HOME as string;
  const project = join(root, "project");
  mkdirSync(home, { recursive: true });
  mkdirSync(join(project, ".git"), { recursive: true });

  const omc3 = (args: string[], input = "") => spawnOmc3(args, { root, cwd: project, env, input });
  const ok = (args: string[], input = "") => {
    const result = omc3(args, input);
    assert.equal(result.code, 0, `omc3 ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  };

  assert.match(ok(["install", "--yes"]), /^Applied \d+ changes\.$/m);
  assert.deepEqual(omc3Entries(join(home, ".agents", "skills")).sort(), [
    "omc3",
    "omc3-climb",
    "omc3-code-review",
    "omc3-design",
    "omc3-plan",
    "omc3-setup",
    "omc3-ulw",
  ]);

  const doctor = ok(["doctor"]);
  assert.match(doctor, /^PASS  skills  /m);
  assert.match(doctor, /^PASS  links   /m);

  assert.match(ok(["roles"]), /^execute\s+unverified\s+/m);

  const route = JSON.parse(ok(["route", "execute"])) as RouteOutput;
  assert.equal(route.status, "unverified");
  assert.equal(route.delegateTask?.role, "implementation");

  assert.match(ok(["init"]), /^create .*\.omc3[/\\]config\.jsonc$/m);
  assert.match(ok(["plan", "new", "demo"]), /demo\.md$/m);
  assert.match(ok(["plan", "status", "demo"]), /^next: U1 /m);
  assert.match(ok(["profile", "list"]), /^normal\s+/m);
  const profile = JSON.parse(ok(["profile", "show", "--plan", "demo", "--json"]));
  assert.equal(profile.profile, "normal");
  assert.equal(profile.source, "default");
  assert.equal(profile.workflow.build.review, "every-round");
  assert.equal(Object.hasOwn(profile.workflow.build, "verify"), false);

  const brief = JSON.parse(ok(["brief", "execute", "--task", "x", "--plan", "demo", "--unit", "U1", "--json"])) as BriefJsonOutput;
  assert.equal(brief.delegateTask.clientRequestId, "omc3:demo:U1:execute:r1:a1");
  assert.equal(brief.delegateTask.title, "execute U1: x");
  assert.equal(brief.delegateTask.mode, "async");

  assert.match(ok(["uninstall", "--yes"]), /^Removed \d+ paths\.$/m);
  assert.deepEqual(omc3Entries(join(home, ".agents", "skills")), []);
  assert.deepEqual(omc3Entries(join(home, ".claude", "skills")), []);
});

test("end to end: the shared grills path works from a worktree, and plan-review routes against each family", () => {
  const p = gitProject({ "README.md": "demo\n" });

  assert.match(p.omc3("init"), /^create .*\.omc3[/\\]config\.jsonc$/m);
  assert.ok(readFileSync(join(p.project, ".omc3", ".gitignore"), "utf8").split("\n").includes("grills/"));
  const sharedPath = `${join(realpathSync(p.project), ".omc3", "grills")}\n`;
  assert.equal(p.omc3("paths", "--grills"), sharedPath);

  const worktree = join(p.project, "..", "grill-worktree");
  p.git(["worktree", "add", "-q", "-b", "grill-session", worktree]);
  const paths = spawnOmc3(["paths", "--grills"], { root: p.project, cwd: worktree, env: p.env });
  assert.equal(paths.code, 0, paths.stderr);
  assert.equal(paths.stdout, sharedPath);

  for (const [against, provider, model] of [
    ["codex", "claudeAgent", "claude-fable-5-2"],
    ["claudeAgent", "codex", "gpt-6.3-astra"],
  ] as const) {
    const brief = JSON.parse(p.omc3("brief", "plan-review", "--task", "Review this plan.", "--against", against, "--json")) as BriefJsonOutput;
    assert.equal(brief.delegateTask.target.providerInstanceId, provider);
    assert.equal(brief.delegateTask.target.model, model);
  }
});

// A committed git repository in a temp root, with an omc3 runner whose HOME and git config point into the root.
function gitProject(files: Record<string, string>) {
  const root = tempDir("omc3-e2e-project-");
  const env = gitEnv(root);
  const project = join(root, "project");
  mkdirSync(env.HOME as string, { recursive: true });
  const git = gitRepo(root, project, files);
  const run = (command: string, args: string[]) => {
    const result = spawnSync(command, args, { cwd: project, env, encoding: "utf8" });
    assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  };
  const omc3 = (...args: string[]) => {
    const result = spawnOmc3(args, { root, cwd: project, env });
    assert.equal(result.code, 0, `${process.execPath} ${[CLI_PATH, ...args].join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  };
  const status = () => git(["status", "--porcelain", "--untracked-files=all", "--ignored"]);
  return { env, project, run, git, omc3, status };
}

for (const [label, files] of [
  ["a tracked .omc3/plans/x.md", { "README.md": "demo\n", ".omc3/plans/x.md": "# x\n" }],
  ["no .omc3 and no .claude", { "README.md": "demo\n" }],
] as const) {
  test(`end to end: install --project with ${label} leaves no trace in git, and uninstall restores the tree`, () => {
    const p = gitProject(files);
    const excludeBefore = readFileSync(join(p.project, ".git", "info", "exclude"), "utf8");
    const treeBefore = Object.keys(contentTree(p.project));

    assert.match(p.omc3("install", "--project", "--yes"), /^Applied \d+ changes\.$/m);
    const written = [".agents/skills/omc3-ulw", ".claude/skills/omc3-ulw", ".omc3/bin/omc3", ".omc3/config.jsonc"];
    for (const path of written) {
      assert.ok(existsSync(join(p.project, path)), path);
    }
    assert.equal(p.git(["status", "--porcelain", "--untracked-files=all"]), "");
    assert.equal(p.run(join(p.project, ".omc3", "bin", "omc3"), ["--version"]).trim(), PACKAGE_VERSION);
    assert.match(p.run(join(p.project, ".omc3", "bin", "omc3"), ["roles"]), /^execute\s+unverified\s+/m);
    assert.deepEqual(omc3Entries(join(p.env.HOME as string, ".agents", "skills")), []);

    assert.match(p.omc3("uninstall", "--project", "--yes"), /^Removed \d+ paths\.$/m);
    assert.equal(p.status(), "");
    assert.equal(readFileSync(join(p.project, ".git", "info", "exclude"), "utf8"), excludeBefore);
    assert.deepEqual(Object.keys(contentTree(p.project)), treeBefore);
  });
}
