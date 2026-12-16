import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "bun:test";
import { GIT, PACKAGE_ROOT, gitEnv, tempDir, writeFile } from "./helpers.ts";
import { isExcluded, sanitize, transformPath, transformText } from "../scripts/upstream-sync.ts";

// test/branding.test.ts forbids the pre-fork names in maintained files, and these tests must build
// them in order to prove that the rename rewrites them, so each one is written in pieces here.
const OLD = {
  repo: ["oh", "my", "t3"].join("-"),
  author: ["gabi", "moncha"].join(""),
  cli: ["o", "m", "t"].join(""),
};
const NEW = { repo: "oh-my-colon3", owner: "gnahiak2", cli: "omc3" };
const SCRIPT = join(PACKAGE_ROOT, "scripts", "upstream-sync.ts");
const NOW = "2026-01-02T03:04:05.000Z";

test("the rename rewrites the upstream names and keeps the names of the app", () => {
  const repo = OLD.repo;
  const cli = OLD.cli;
  const author = OLD.author;
  const renames: Array<[string, string]> = [
    [`${repo} install`, `${NEW.repo} install`],
    [`${repo}code`, NEW.repo],
    [`https://github.com/${author}/${repo}.git`, `https://github.com/${NEW.owner}/${NEW.repo}.git`],
    [`github-${author}-${repo}`, `github-${NEW.owner}-${NEW.repo}`],
    [`@${author}`, `@${NEW.owner}`],
    [cli, NEW.cli],
    [`${cli}-ulw`, "omc3-ulw"],
    [`${cli}.ts`, "omc3.ts"],
    [`/${cli}/references`, "/omc3/references"],
    [`${cli} install`, "omc3 install"],
    [`${cli}Dir`, "omc3Dir"],
    [`${cli}Exit`, "omc3Exit"],
    [`${cli}3`, "omc3"],
    [`.${cli}3/config.jsonc`, ".omc3/config.jsonc"],
    [`.${cli}-managed.json`, ".omc3-managed.json"],
    ["OMT_CONFIG_DIR", "OMC3_CONFIG_DIR"],
    ["OMT_BUILD", "OMC3_BUILD"],
    ["OMT", "OMC3"],
    ["OmtError", "Omc3Error"],
    ["OmtConfig", "Omc3Config"],
    ["T3 Code", ":3 Code"],
    ["T3 Workflows", ":3 Code Workflows"],
    ["T3's thread", ":3 Code's thread"],
    ["T3CODE_HOME", "COLON3CODE_HOME"],
    ["~/.t3/userdata/settings.json", "~/.colon3code/userdata/settings.json"],
    ["<home>/.t3/workflows", "<home>/.colon3code/workflows"],
    ["/fake/home/.t3", "/fake/home/.colon3code"],
    ['join(home, ".t3")', 'join(home, ".colon3code")'],
    ['join(root, "home", ".t3")', 'join(root, "home", ".colon3code")'],
    ['join(homedir, ".t3")', 'join(homedir, ".colon3code")'],
    ["t3-code", "colon3-code"],
    ["mcp__t3-code__delegate_task", "mcp__colon3-code__delegate_task"],
  ];
  for (const [before, after] of renames) assert.equal(transformText(before), after, before);

  const kept = [
    "t3.json",
    "https://t3.codes/schema/t3.json",
    ".t3/workflows",
    ".t3/omc3-worktree-setup.mjs",
    "T3_ACP_MCP_HOME",
    "t3_thread_read",
    "const { workflow } = T3;",
    "T3.workflow(",
    "t3code:apps/server/src/index.ts",
    "layerFromText",
    "fromText",
    "prompt",
    "a layer",
  ];
  for (const text of kept) assert.equal(transformText(text), text, text);

  assert.equal(transformPath(`skills/${cli}-ulw/SKILL.md`), "skills/omc3-ulw/SKILL.md");
  assert.equal(transformPath(`bin/${cli}`), "bin/omc3");
  assert.equal(transformPath(`schema/${cli}.schema.json`), "schema/omc3.schema.json");
  assert.equal(transformPath("src/brand.ts"), "src/brand.ts");
});

test("the rename leaves a name it already wrote alone", () => {
  const once = transformText(`${OLD.cli} and ${OLD.repo}`);
  assert.equal(once, "omc3 and oh-my-colon3");
  assert.equal(transformText(once), "omc3 and oh-my-colon3");
});

test("the exclusion list names the folders and files the fork dropped", () => {
  const excluded = [
    ".github/workflows/ci.yml",
    ".github/CODEOWNERS",
    "site/index.html",
    "site/src/routes/index.tsx",
    "docs/design/brand-rename.md",
    "docs/design/brand-rename/banner.png",
    "docs/design/paper-drift.md",
    "docs/design/paper-drift/palette.jpg",
    "docs/research/swarm.md",
    "plans/skill-trim.md",
    "LICENSE",
    "test/update/switch.test.ts",
  ];
  for (const path of excluded) assert.equal(isExcluded(path), true, path);

  const kept = [
    "docs/design.md",
    "docs/design/workflow-fold.md",
    "docs/research-notes.md",
    "src/main.ts",
    "t3.json",
    "docs/releasing.md",
    "sitekeeper.md",
    ".githubish",
    "test/update/sync.test.ts",
  ];
  for (const path of kept) assert.equal(isExcluded(path), false, path);
});

test("a pull request body neutralizes mentions and issue references", () => {
  assert.equal(sanitize("@alice fixes #12"), "@\u200balice fixes #\u200b12");
  assert.equal(sanitize("plain\ntext  here"), "plain text here");
  assert.equal(sanitize("a@b.example"), "a@b.example");
});

// --- integration: temp repositories, no network ------------------------------------------------

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
  out: string;
}

interface World {
  root: string;
  upstream: string;
  fork: string;
  origin: string;
  forkPoint: string;
  git: (args: string[], cwd?: string) => string;
  up: (args: string[], cwd?: string) => string;
  write: (path: string, text: string) => void;
  upstreamWrite: (path: string, text: string) => void;
  upstreamCommit: (message: string) => string;
  plan: (extra?: string[]) => RunResult;
  publish: (extra?: string[], cwd?: string) => RunResult;
  report: (out: string) => Record<string, unknown>;
  file: (rev: string, path: string, cwd?: string) => string;
  changed: (from: string, to: string) => string[];
  ghLog: () => string[];
  setGh: (name: string, content: string) => void;
}

function ghScript(root: string): string {
  const dir = join(root, "bin");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, "fake-gh"), { recursive: true });
  const code = join(dir, "gh-code.mjs");
  writeFileSync(
    code,
    [
      'import { appendFileSync, existsSync, readFileSync } from "node:fs";',
      "const args = process.argv.slice(2);",
      "appendFileSync(process.env.FAKE_GH_LOG, `${args.join(\" \")}\\n`);",
      "const read = (name, fallback) => {",
      '  const path = `${process.env.FAKE_GH_STATE}/${name}`;',
      "  return existsSync(path) ? readFileSync(path, \"utf8\") : fallback;",
      "};",
      'if (args[0] === "pr" && args[1] === "list") {',
      '  const at = args.indexOf("--state");',
      '  const state = at === -1 ? "open" : args[at + 1];',
      '  process.stdout.write(read(state === "open" ? "open.json" : "closed.json", "[]"));',
      '} else if (args[0] === "pr" && args[1] === "create") {',
      '  if (read("create-fails", "") === "permission") {',
      '    process.stderr.write("GraphQL: GitHub Actions is not permitted to create or approve pull requests. (createPullRequest)\\n");',
      "    process.exit(1);",
      "  }",
      '  process.stdout.write(`${read("created-url", "https://github.com/o/r/pull/7").trim()}\\n`);',
      '} else if (args[0] === "pr" && args[1] === "edit") {',
      '  process.stdout.write("");',
      "} else {",
      '  process.stderr.write("fake gh: unexpected call\\n");',
      "  process.exit(1);",
      "}",
    ].join("\n"),
  );
  const wrapper = join(dir, "gh");
  writeFileSync(wrapper, `#!/bin/sh\nexec "${process.execPath}" "${code}" "$@"\n`);
  chmodSync(wrapper, 0o755);
  return wrapper;
}

function world(): World {
  const root = tempDir("omc3-upstream-sync-");
  const upstream = join(root, "upstream");
  const fork = join(root, "fork");
  const origin = join(root, "origin.git");
  const git = (args: string[], cwd = fork): string =>
    execFileSync(GIT, args, { cwd, env: gitEnv(root), encoding: "utf8" });
  const env = gitEnv(root);

  mkdirSync(upstream, { recursive: true });
  git(["init", "-q", "-b", "main"], upstream);
  const upstreamWrite = (path: string, text: string): void => writeFile(join(upstream, path), text);
  upstreamWrite("README.md", `# ${OLD.repo}\n\n${OLD.repo} helps.\n`);
  upstreamWrite(`docs/${OLD.repo}.md`, `# ${OLD.repo}\n`);
  upstreamWrite(`src/${OLD.cli}/main.ts`, `export const name = "${OLD.cli}";\nexport function run(): string {\n  return "ok";\n}\n`);
  upstreamWrite("site/index.html", `<title>${OLD.repo}</title>\n`);
  upstreamWrite(".github/workflows/ci.yml", "name: CI\non: push\n");
  upstreamWrite(`skills/${OLD.cli}-ulw/SKILL.md`, `# ${OLD.cli}-ulw\n`);
  git(["add", "-A"], upstream);
  git(["commit", "-q", "-m", "init"], upstream);
  const forkPoint = git(["rev-parse", "HEAD"], upstream).trim();

  mkdirSync(fork, { recursive: true });
  git(["init", "-q", "-b", "main"], fork);
  const write = (path: string, text: string): void => writeFile(join(fork, path), text);
  write("README.md", `# ${NEW.repo}\n\n${NEW.repo} helps.\n`);
  write(`docs/${NEW.repo}.md`, `# ${NEW.repo}\n`);
  write(`src/${NEW.cli}/main.ts`, `export const name = "${NEW.cli}";\nexport function run(): string {\n  return "ok";\n}\n`);
  write(".github/workflows/upstream-sync.yml", "name: Upstream sync\n");
  write(`skills/${NEW.cli}-ulw/SKILL.md`, `# ${NEW.cli}-ulw\n`);
  git(["add", "-A"], fork);
  git(["commit", "-q", "-m", "fork"], fork);

  git(["init", "-q", "--bare", origin]);
  git(["remote", "add", "origin", origin], fork);
  git(["push", "-q", "origin", "main"], fork);

  const gh = ghScript(root);
  const ghState = join(root, "fake-gh");
  const logPath = join(ghState, "log");
  const path = `${join(root, "bin")}:${process.env.PATH ?? ""}`;
  let runs = 0;
  let lastOut: string | null = null;

  const plan = (extra: string[] = []): RunResult => {
    runs += 1;
    const out = join(root, `out-${String(runs)}`);
    const result = spawnSync(
      process.execPath,
      [
        SCRIPT,
        "plan",
        "--upstream-url",
        upstream,
        "--origin",
        "origin",
        "--main-ref",
        "main",
        "--fork-point",
        forkPoint,
        "--out",
        out,
        "--now",
        NOW,
        ...extra,
      ],
      { cwd: fork, env: { ...env, PATH: path, FAKE_GH_LOG: logPath, FAKE_GH_STATE: ghState }, encoding: "utf8" },
    );
    lastOut = out;
    return { code: result.status ?? 1, stdout: result.stdout, stderr: result.stderr, out };
  };

  const publish = (extra: string[] = [], cwd = fork): RunResult => {
    if (lastOut === null) throw new Error("run plan before publish");
    const result = spawnSync(
      process.execPath,
      [SCRIPT, "publish", "--report", join(lastOut, "report.json"), "--bundle", join(lastOut, "sync.bundle"), "--repo", `${NEW.owner}/${NEW.repo}`, "--main-ref", "main", ...extra],
      { cwd, env: { ...env, PATH: path, FAKE_GH_LOG: logPath, FAKE_GH_STATE: ghState }, encoding: "utf8" },
    );
    return { code: result.status ?? 1, stdout: result.stdout, stderr: result.stderr, out: lastOut };
  };

  return {
    root,
    upstream,
    fork,
    origin,
    forkPoint,
    git,
    up: (args: string[], cwd = upstream) => git(args, cwd),
    write,
    upstreamWrite,
    upstreamCommit: (message: string): string => {
      git(["add", "-A"], upstream);
      git(["commit", "-q", "-m", message], upstream);
      return git(["rev-parse", "HEAD"], upstream).trim();
    },
    plan,
    publish,
    report: (out) => JSON.parse(readFileSync(join(out, "report.json"), "utf8")) as Record<string, unknown>,
    file: (rev, filePath, cwd = fork) => git(["show", `${rev}:${filePath}`], cwd),
    changed: (from, to) =>
      git(["diff", "--name-only", from, to], fork)
        .split("\n")
        .filter((line) => line !== "")
        .sort(),
    ghLog: () =>
      existsSync(logPath) ? readFileSync(logPath, "utf8").split("\n").filter((line) => line !== "") : [],
    setGh: (name, content) => writeFileSync(join(ghState, name), content),
  };
}

test("a clean sync carries only the upstream change and drops the excluded paths", () => {
  const w = world();
  w.upstreamWrite(`src/${OLD.cli}/main.ts`, `export const name = "${OLD.cli}";\nexport function run(): string {\n  return "fixed";\n}\n`);
  w.upstreamWrite("docs/new-feature.md", `Run ${OLD.cli} install.\n`);
  w.upstreamWrite("README.md", `# ${OLD.repo}\n\n${OLD.repo} helps.\n\nNew line.\n`);
  w.upstreamWrite("site/index.html", `<title>${OLD.repo} v2</title>\n`);
  w.upstreamWrite(".github/workflows/ci.yml", "name: CI\non: push\njobs: {}\n");
  const head = w.upstreamCommit("fix the run");

  const result = w.plan();
  assert.equal(result.code, 0, result.stderr);
  const report = w.report(result.out);
  assert.equal(report.changed, true);
  assert.deepEqual(report.conflicts, []);
  assert.equal(report.draft, false);
  assert.equal((report.upstream as { head: string }).head, head);
  assert.deepEqual(report.excludedChanged, [".github/workflows/ci.yml", "site/index.html"]);
  assert.match(String(report.title), /^chore: sync upstream .+ [0-9a-f]{9}$/);

  assert.equal(
    w.file("refs/heads/upstream-sync", `src/${NEW.cli}/main.ts`),
    `export const name = "${NEW.cli}";\nexport function run(): string {\n  return "fixed";\n}\n`,
  );
  assert.equal(w.file("refs/heads/upstream-sync", "docs/new-feature.md"), `Run ${NEW.cli} install.\n`);
  const syncTree = w.git(["ls-tree", "-r", "--name-only", "refs/heads/upstream-sync"]).split("\n");
  assert.equal(syncTree.includes(".github/workflows/ci.yml"), false, "an excluded workflow never arrives");
  assert.equal(w.file("refs/heads/upstream-sync", ".github/workflows/upstream-sync.yml"), "name: Upstream sync\n");
  assert.equal(syncTree.includes("site/index.html"), false, "the deleted website never arrives");

  assert.deepEqual([...w.changed("main", "refs/heads/upstream-sync")].sort(), [
    ".upstream-sync.json",
    "README.md",
    "docs/new-feature.md",
    `src/${NEW.cli}/main.ts`,
  ]);
  const state = JSON.parse(w.file("refs/heads/upstream-sync", ".upstream-sync.json")) as Record<string, unknown>;
  assert.deepEqual(state, { version: 1, upstreamCommit: head, syncedAt: NOW });

  const trailers = w
    .git(["log", "--format=%B", "refs/heads/upstream-renamed"])
    .split("\n")
    .filter((line) => line.startsWith("Upstream-Commit: "));
  assert.equal(trailers.length, 2, "the fork point commit and the new head");
  assert.ok(trailers.includes(`Upstream-Commit: ${head}`));
  assert.ok(trailers.includes(`Upstream-Commit: ${w.forkPoint}`));
  assert.ok(existsSync(join(result.out, "sync.bundle")));
}, 30_000);

test("a conflicting upstream change keeps the fork's version and asks for a draft", () => {
  const w = world();
  w.write(`src/${NEW.cli}/main.ts`, `export const name = "${NEW.cli}";\nexport function run(): string {\n  return "fork";\n}\n`);
  w.git(["add", "-A"]);
  w.git(["commit", "-q", "-m", "fork edit"]);
  w.git(["push", "-q", "origin", "main"]);
  w.upstreamWrite(`src/${OLD.cli}/main.ts`, `export const name = "${OLD.cli}";\nexport function run(): string {\n  return "upstream";\n}\n`);
  w.upstreamCommit("upstream edit");

  const result = w.plan();
  assert.equal(result.code, 0, result.stderr);
  const report = w.report(result.out);
  assert.equal(report.draft, true);
  assert.deepEqual(report.conflicts, [`src/${NEW.cli}/main.ts`]);
  assert.equal(
    w.file("refs/heads/upstream-sync", `src/${NEW.cli}/main.ts`),
    `export const name = "${NEW.cli}";\nexport function run(): string {\n  return "fork";\n}\n`,
  );
  assert.match(readFileSync(join(result.out, "conflicts.patch"), "utf8"), /return "upstream";/);
  assert.match(readFileSync(join(result.out, "pr-body.md"), "utf8"), /This draft keeps the fork's version/);
}, 30_000);

test("no new upstream commit writes no pull request", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const merged = w.plan();
  assert.equal(merged.code, 0, merged.stderr);
  w.git(["merge", "-q", "--no-ff", "-m", "merge the sync", "refs/heads/upstream-sync"]);
  w.git(["push", "-q", "origin", "main"]);

  const again = w.plan();
  assert.equal(again.code, 0, again.stderr);
  const report = w.report(again.out);
  assert.equal(report.changed, false);
  assert.deepEqual(report.commits, []);
  assert.equal(existsSync(join(again.out, "sync.bundle")), false);
  assert.match(again.stdout, /No change/);
}, 30_000);

test("a sync after a merge applies only the new upstream commit", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  const second = w.upstreamCommit("second");
  const first = w.plan();
  assert.equal(first.code, 0, first.stderr);
  w.git(["merge", "-q", "--no-ff", "-m", "merge the sync", "refs/heads/upstream-sync"]);
  w.git(["push", "-q", "origin", "main"]);
  const pushed = w.publish();
  assert.equal(pushed.code, 0, pushed.stderr);

  w.upstreamWrite("docs/third.md", `Third ${OLD.cli} note.\n`);
  const third = w.upstreamCommit("third");
  const next = w.plan();
  assert.equal(next.code, 0, next.stderr);
  assert.deepEqual(w.report(next.out).conflicts, []);
  assert.deepEqual(w.changed("main", "refs/heads/upstream-sync"), [".upstream-sync.json", "docs/third.md"]);
  assert.equal(w.file("refs/heads/upstream-sync", "docs/third.md"), `Third ${NEW.cli} note.\n`);
  assert.match(w.file("refs/heads/upstream-sync", ".upstream-sync.json"), new RegExp(third));
  assert.doesNotMatch(readFileSync(join(next.out, "pr-body.md"), "utf8"), /second\.md/, "the merged commit is not listed again");
  assert.notEqual(second, third);
}, 30_000);

test("publish pushes both branches and opens then updates one pull request", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);

  const created = w.publish();
  assert.equal(created.code, 0, created.stderr);
  assert.match(created.stdout, /Opened pull request|Opened a pull request/);
  const create = w.ghLog().find((line) => line.startsWith("pr create"));
  assert.ok(create !== undefined);
  assert.match(create, /--base main --head upstream-sync/);
  const branches = w
    .git(["ls-remote", "--heads", "origin"])
    .split("\n")
    .map((line) => line.split("refs/heads/")[1]?.trim());
  assert.ok(branches.includes("upstream-renamed"));
  assert.ok(branches.includes("upstream-sync"));

  w.setGh("open.json", '[{"number":9,"url":"https://github.com/o/r/pull/9"}]');
  const updated = w.publish();
  assert.equal(updated.code, 0, updated.stderr);
  assert.match(updated.stdout, /Updated pull request https:\/\/github.com\/o\/r\/pull\/9/);
  assert.ok(w.ghLog().some((line) => line.startsWith("pr edit 9")));
}, 30_000);

test("a conflict opens a draft pull request", () => {
  const w = world();
  w.write(`src/${NEW.cli}/main.ts`, `export const name = "${NEW.cli}";\nexport function run(): string {\n  return "fork";\n}\n`);
  w.git(["add", "-A"]);
  w.git(["commit", "-q", "-m", "fork edit"]);
  w.git(["push", "-q", "origin", "main"]);
  w.upstreamWrite(`src/${OLD.cli}/main.ts`, `export const name = "${OLD.cli}";\nexport function run(): string {\n  return "upstream";\n}\n`);
  w.upstreamCommit("upstream edit");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);
  const published = w.publish();
  assert.equal(published.code, 0, published.stderr);
  const create = w.ghLog().find((line) => line.startsWith("pr create"));
  assert.ok(create !== undefined);
  assert.match(create, /--draft/);
}, 30_000);

test("a closed pull request is not reopened and keeps its commits", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  const head = w.upstreamCommit("second");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);
  const created = w.publish();
  assert.equal(created.code, 0, created.stderr);
  const vendorBefore = w.git(["ls-remote", "origin", "refs/heads/upstream-renamed"]).trim();
  assert.notEqual(vendorBefore, "");

  const title = String(w.report(planned.out).title);
  w.setGh("open.json", "[]");
  w.setGh("closed.json", JSON.stringify([{ number: 7, url: "https://github.com/o/r/pull/7", title, mergedAt: "" }]));
  const before = w.ghLog().length;
  const again = w.plan();
  assert.equal(again.code, 0, again.stderr);
  assert.equal(w.report(again.out).changed, true);
  const closed = w.publish();
  assert.equal(closed.code, 0, closed.stderr);
  assert.match(closed.stdout, /is closed/);
  assert.equal(w.ghLog().slice(before).some((line) => line.startsWith("pr create")), false);
  assert.equal(w.git(["ls-remote", "origin", "refs/heads/upstream-renamed"]).trim(), vendorBefore, "the vendor branch keeps the commit");
  assert.match(w.file("refs/heads/upstream-renamed", "docs/second.md"), new RegExp(NEW.cli));
  const trailers = w
    .git(["log", "--format=%B", "refs/heads/upstream-renamed"])
    .split("\n")
    .filter((line) => line.startsWith("Upstream-Commit: "));
  assert.ok(trailers.includes(`Upstream-Commit: ${head}`));

  // Upstream moves on, so the proposal is a different one: the closed pull request no longer
  // blocks a new one.
  w.upstreamWrite("docs/third.md", `Third ${OLD.cli} note.\n`);
  w.upstreamCommit("third");
  const later = w.plan();
  assert.equal(later.code, 0, later.stderr);
  const opened = w.publish();
  assert.equal(opened.code, 0, opened.stderr);
  assert.ok(w.ghLog().slice(before).some((line) => line.startsWith("pr create")), "a new upstream head opens a new pull request");
}, 30_000);

test("a merged pull request does not block the one for the next upstream commit", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const first = w.plan();
  assert.equal(first.code, 0, first.stderr);
  assert.equal(w.publish().code, 0);
  const title = String(w.report(first.out).title);
  w.git(["merge", "-q", "--no-ff", "-m", "merge the sync", "refs/heads/upstream-sync"]);
  w.git(["push", "-q", "origin", "main"]);
  // gh pr list --state closed also returns merged pull requests.
  w.setGh("open.json", "[]");
  w.setGh("closed.json", JSON.stringify([{ number: 7, url: "https://github.com/o/r/pull/7", title, mergedAt: "2026-12-16T00:00:00Z" }]));

  const before = w.ghLog().length;
  w.upstreamWrite("docs/third.md", `Third ${OLD.cli} note.\n`);
  w.upstreamCommit("third");
  const next = w.plan();
  assert.equal(next.code, 0, next.stderr);
  const opened = w.publish();
  assert.equal(opened.code, 0, opened.stderr);
  assert.ok(w.ghLog().slice(before).some((line) => line.startsWith("pr create")), "the next upstream commit opens a pull request");
}, 30_000);

test("publish stops when the sync branch holds a commit the sync did not write", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);

  w.git(["checkout", "-q", "upstream-sync"]);
  w.write("hand-fix.md", "a human fix\n");
  w.git(["add", "-A"]);
  w.git(["commit", "-q", "-m", "hand fix on the pull request branch"]);
  w.git(["push", "-q", "origin", "upstream-sync"]);
  w.git(["checkout", "-q", "main"]);
  const human = w.git(["rev-parse", "upstream-sync"]).trim();

  const published = w.publish();
  assert.equal(published.code, 1);
  assert.match(published.stderr, /the sync did not write/);
  assert.equal(w.git(["ls-remote", "origin", "refs/heads/upstream-sync"]).trim().split("\t")[0], human);
  assert.equal(w.git(["ls-remote", "origin", "refs/heads/upstream-renamed"]).trim(), "");
}, 30_000);

test("publish explains the repository setting that lets GitHub Actions open a pull request", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);
  w.setGh("create-fails", "permission");
  const published = w.publish();
  assert.equal(published.code, 1);
  assert.match(published.stderr, /Allow GitHub Actions to create and approve pull requests/);
}, 30_000);

test("the pull request body keeps upstream text out of a link", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("thanks @someone, closes #42");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);
  const body = readFileSync(join(planned.out, "pr-body.md"), "utf8");
  assert.match(body, /@\u200bsomeone/);
  assert.match(body, /#\u200b42/);
}, 30_000);

test("a rewritten upstream history stops the sync with a message", () => {
  const w = world();
  w.upstreamWrite("docs/second.md", `Second ${OLD.cli} note.\n`);
  w.upstreamCommit("second");
  const planned = w.plan();
  assert.equal(planned.code, 0, planned.stderr);
  w.git(["merge", "-q", "--no-ff", "-m", "merge the sync", "refs/heads/upstream-sync"]);
  w.git(["push", "-q", "origin", "main"]);

  w.up(["reset", "-q", "--hard", w.forkPoint]);
  w.upstreamWrite("docs/rewritten.md", "another history\n");
  w.upstreamCommit("another history");
  const next = w.plan();
  assert.equal(next.code, 1);
  assert.match(next.stderr, /not in upstream history/);
}, 30_000);
