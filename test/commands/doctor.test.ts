import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "bun:test";
import { CLI_PATH } from "../helpers.ts";
import { doctor } from "../run.ts";
import { CAPS_FILE, makeProject } from "./shared.ts";
import type { Project } from "./shared.ts";

async function installed(args: string[] = []): Promise<Project> {
  const project = makeProject();
  await project.runOk(["install", "--yes", ...args]);
  return project;
}

function t3Settings(project: Project, value: unknown): void {
  mkdirSync(join(project.home, ".colon3code", "userdata"), { recursive: true });
  writeFileSync(join(project.home, ".colon3code", "userdata", "settings.json"), JSON.stringify(value));
}

test("doctor prints one line per check and exits 0 without failures", async () => {
  const project = makeProject();
  const { ctx } = await project.runOk(["doctor"]);
  const ids = ctx.out().trimEnd().split("\n").map((line) => line.split(/\s+/)[1]);
  assert.deepEqual(ids, ["runtime", "config", "defaults", "harnesses", "skills", "links", "path", "t3", "homes", "workflows"]);
  assert.match(ctx.out(), /^PASS  config     12 roles$/m);
});

test("doctor runtime check passes on Node 22 and fails on an older version", async () => {
  const project = makeProject();
  const node = (runtimeVersion: string) => ({ runtimeName: "node" as const, runtimeVersion });
  assert.equal((await doctor(project, [], node("22.0.0"))).get("runtime").status, "PASS");
  assert.equal((await doctor(project, [], node("24.0.0"))).get("runtime").status, "PASS");
  const old = await doctor(project, [], node("21.7.3"));
  assert.equal(old.get("runtime").status, "FAIL");
  assert.equal(old.report.ok, false);
  assert.equal(old.code, 1);
});

test("doctor rejects Bun 1.4.3 and accepts the patched Bun 1.4.4", async () => {
  const project = makeProject();
  const bun = (runtimeVersion: string) => ({ runtimeName: "bun" as const, runtimeVersion });
  const old = await doctor(project, [], bun("1.4.3"));
  assert.equal(old.get("runtime").status, "FAIL");
  assert.equal(old.code, 1);
  assert.match(old.get("runtime").message, /Bun 1\.4\.4 or later/);
  assert.equal((await doctor(project, [], bun("1.4.4"))).get("runtime").status, "PASS");
});

test("doctor config check: PASS, WARN for warnings, FAIL for errors", async () => {
  const project = makeProject();
  assert.equal((await doctor(project)).get("config").status, "PASS");
  project.projectConfig('{ "version": 1, "roles": { "ghost": null } }\n');
  assert.equal((await doctor(project)).get("config").status, "WARN");
  project.projectConfig("{ not json\n");
  const failed = await doctor(project);
  assert.equal(failed.get("config").status, "FAIL");
  assert.equal(failed.code, 1);
});

test("doctor skills check: PASS when current, WARN when missing or modified", async () => {
  const missing = makeProject();
  assert.equal((await doctor(missing)).get("skills").status, "WARN");
  assert.match((await doctor(missing)).get("skills").message, /^missing: omc3, /);

  const project = await installed();
  assert.equal((await doctor(project)).get("skills").status, "PASS");
  writeFileSync(join(project.home, ".agents", "skills", "omc3", "SKILL.md"), "edited\n");
  const modified = await doctor(project);
  assert.equal(modified.get("skills").status, "WARN");
  assert.match(modified.get("skills").message, /modified: omc3/);
});

test("doctor links check: PASS, WARN for a missing link, FAIL for a conflicting or broken link", async () => {
  const project = await installed();
  const claudeSkills = join(project.home, ".claude", "skills");
  assert.equal((await doctor(project)).get("links").status, "PASS");

  rmSync(join(claudeSkills, "omc3-plan"));
  assert.equal((await doctor(project)).get("links").status, "WARN");

  symlinkSync(join(project.root, "elsewhere"), join(claudeSkills, "omc3-plan"));
  assert.equal((await doctor(project)).get("links").status, "FAIL");

  rmSync(join(claudeSkills, "omc3-plan"));
  symlinkSync("../../.agents/skills/omc3-plan", join(claudeSkills, "omc3-plan"));
  rmSync(join(project.home, ".agents", "skills", "omc3-plan"), { recursive: true });
  const broken = await doctor(project);
  assert.equal(broken.get("links").status, "FAIL");
  assert.match(broken.get("links").message, /omc3-plan \(target is missing\)/);
});

test("doctor warns only while the retired prompt hook is left in a settings file", async () => {
  const project = await installed();
  const ids = async () => (await doctor(project)).report.checks.map((check) => check.id);
  assert.ok(!(await ids()).includes("hooks"));

  const settings = join(project.home, ".claude", "settings.json");
  const command = `"${CLI_PATH}" hook user-prompt-submit # oh-my-colon3`;
  writeFileSync(settings, JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: "command", command }] }] } }));
  const left = await doctor(project);
  assert.equal(left.get("hooks").status, "WARN");
  assert.match(left.get("hooks").message, /run omc3 update to remove it$/);
  assert.equal(left.code, 0);

  writeFileSync(settings, "{ not json");
  assert.ok(!(await ids()).includes("hooks"));
});

test("doctor path check: PASS with an executable omc3 on PATH, WARN without", async () => {
  const project = makeProject();
  const bin = join(project.root, "bin");
  mkdirSync(bin);
  const env = { HOME: project.home, PATH: bin };
  assert.equal((await doctor(project, [], { env })).get("path").status, "WARN");
  writeFileSync(join(bin, "omc3"), "#!/bin/sh\n");
  assert.equal((await doctor(project, [], { env })).get("path").status, "WARN");
  chmodSync(join(bin, "omc3"), 0o755);
  const found = (await doctor(project, [], { env })).get("path");
  assert.equal(found.status, "PASS");
  assert.match(found.message, /bin\/omc3$/);
});

test("doctor t3 check: PASS when the :3 Code settings file exists, WARN otherwise", async () => {
  const project = makeProject();
  assert.equal((await doctor(project)).get("t3").status, "WARN");
  t3Settings(project, {});
  assert.equal((await doctor(project)).get("t3").status, "PASS");
});

test("doctor homes check: INFO, PASS, and WARN, and it never writes the :3 Code settings", async () => {
  const project = await installed();
  assert.equal((await doctor(project)).get("homes").status, "INFO");
  t3Settings(project, { providerInstances: { cursor: { driver: "cursor", config: {} } } });
  assert.equal((await doctor(project)).get("homes").status, "INFO");

  const work = join(project.root, "claude-work");
  t3Settings(project, {
    providerInstances: {
      claudeWork: { driver: "claudeAgent", config: { homePath: work } },
      claudeAgent: { driver: "claudeAgent", config: {} },
    },
  });
  const settingsPath = join(project.home, ".colon3code", "userdata", "settings.json");
  const before = readFileSync(settingsPath, "utf8");
  const lacking = (await doctor(project)).get("homes");
  assert.equal(lacking.status, "WARN");
  assert.match(lacking.message, /claudeWork .* lacks omc3, /);

  await project.runOk(["install", "--yes"], { env: { HOME: project.home, CLAUDE_CONFIG_DIR: work } });
  assert.equal((await doctor(project)).get("homes").status, "PASS");
  assert.equal(readFileSync(settingsPath, "utf8"), before);
});

test("doctor roles check runs only with --capabilities: PASS, WARN, FAIL", async () => {
  const project = makeProject();
  project.projectConfig('{ "roles": { "explore": { "chain": [{ "driver": "codex", "model": "gpt-6-luna", "effort": "low" }] } } }');
  assert.equal((await doctor(project)).report.checks.some((c) => c.id === "roles"), false);
  assert.equal((await doctor(project, ["--capabilities", CAPS_FILE])).get("roles").status, "PASS");

  const grok = '[{ "driver": "grok", "model": "grok-build" }]';
  project.projectConfig(`{ "version": 1, "roles": { "explore": { "chain": [{ "driver": "codex", "model": "gpt-6-luna", "effort": "low" }] }, "oracle": { "chain": ${grok} } } }\n`);
  const warned = (await doctor(project, ["--capabilities", CAPS_FILE])).get("roles");
  assert.equal(warned.status, "WARN");
  assert.match(warned.message, /unavailable: oracle/);

  project.projectConfig(`{ "version": 1, "roles": { "explore": { "chain": [{ "driver": "codex", "model": "gpt-6-luna", "effort": "low" }] }, "execute": { "chain": ${grok} } } }\n`);
  const failed = await doctor(project, ["--capabilities", CAPS_FILE]);
  assert.equal(failed.get("roles").status, "FAIL");
  assert.equal(failed.code, 1);
});

test("doctor harnesses check: WARN for one driver without a reviewer, INFO for other effects, exit 0", async () => {
  const project = makeProject();
  project.projectConfig('{ "version": 1, "harnesses": ["claudeAgent"] }\n');
  const warned = await doctor(project);
  assert.equal(warned.get("harnesses").status, "WARN");
  assert.match(warned.get("harnesses").message, /^claudeAgent only; main thread driver claudeAgent: /);
  assert.match(warned.get("harnesses").message, /omc3-ulw stops at its review step/);
  assert.equal(warned.code, 0);
  assert.equal(warned.report.ok, true);

  project.projectConfig('{ "version": 1, "harnesses": ["opencode"] }\n');
  const info = await doctor(project);
  assert.equal(info.get("harnesses").status, "INFO");
  assert.match(info.get("harnesses").message, /^opencode only; design and ui: unavailable with the detected harnesses$/);
  assert.equal(info.code, 0);

  project.projectConfig('{ "version": 1, "harnesses": ["claudeAgent", "codex"] }\n');
  assert.equal((await doctor(project)).get("harnesses").status, "PASS");
});
