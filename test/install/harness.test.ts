import { test } from "bun:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONFIG } from "../../src/config/defaults.ts";
import { harnessEffects } from "../../src/install/harness.ts";
import type { RoleConfig, Workflow } from "../../src/types.ts";
import { childEnv, spawnOmc3, tempDir, writeFile } from "../helpers.ts";

function codexOnlyMachine() {
  const root = tempDir();
  const project = join(root, "project");
  const bin = join(root, "bin");
  mkdirSync(join(project, ".git"), { recursive: true });
  const codex = join(bin, "codex");
  writeFile(codex, "#!/bin/sh\nexit 0\n");
  chmodSync(codex, 0o755);
  const env: NodeJS.ProcessEnv = { ...childEnv(root), PWD: project, PATH: bin };
  const settings = join(env.COLON3CODE_HOME as string, "userdata", "settings.json");
  writeFile(settings, JSON.stringify({ providerInstances: { claudeAgent: { driver: "claudeAgent", enabled: false } } }));
  const config = join(project, ".omc3", "config.jsonc");
  const cli = (args: string[]) => spawnOmc3(args, { root, cwd: project, env });
  return { bin, settings, config, cli };
}

test("e2e U3: Codex-only install", () => {
  const f = codexOnlyMachine();
  const install = f.cli(["install", "--project", "--yes"]);
  assert.equal(install.code, 0, install.stderr);
  assert.equal(install.stderr, "");
  assert.match(readFileSync(f.config, "utf8"), /"harnesses"\s*:\s*\[\s*"codex"\s*\]/);

  const roles = f.cli(["roles"]);
  assert.equal(roles.code, 0, roles.stderr);
  assert.equal(roles.stderr, "");
  assert.match(roles.stdout, /^design\s+\S+\s+codex\/gpt-6.2-sol reasoningEffort=high/m);
  assert.match(roles.stdout, /^ui\s+\S+\s+codex\/gpt-6.2-sol reasoningEffort=high/m);
  assert.match(roles.stdout, /^writing\s+\S+\s+codex\//m);
});

test("e2e U3: detect and write flow", () => {
  const f = codexOnlyMachine();
  writeFile(f.config, '{\n  "version": 1\n}\n');
  const detect = f.cli(["detect", "--json"]);
  assert.equal(detect.code, 0, detect.stderr);
  assert.equal(detect.stderr, "");
  const report = JSON.parse(detect.stdout) as { harnesses: { driver: string; detected: boolean }[] };
  assert.equal(report.harnesses.find((harness) => harness.driver === "claudeAgent")?.detected, false);

  const codex = f.cli(["detect", "--write", "--project", "--yes"]);
  assert.equal(codex.code, 0, codex.stderr);
  assert.equal(codex.stderr, "");
  assert.deepEqual(JSON.parse(readFileSync(f.config, "utf8")).harnesses, ["codex"]);

  writeFile(f.settings, "{}\n");
  const claude = join(f.bin, "claude");
  writeFile(claude, "#!/bin/sh\nexit 0\n");
  chmodSync(claude, 0o755);
  const both = f.cli(["detect", "--write", "--project", "--yes"]);
  assert.equal(both.code, 0, both.stderr);
  assert.equal(both.stderr, "");
  assert.equal(Object.hasOwn(JSON.parse(readFileSync(f.config, "utf8")), "harnesses"), false);

  const roles = f.cli(["roles"]);
  assert.equal(roles.code, 0, roles.stderr);
  assert.equal(roles.stderr, "");
  assert.match(roles.stdout, /^writing\s+\S+\s+claudeAgent\//m);
});

function defaultWorkflow(): Workflow {
  return structuredClone(DEFAULT_CONFIG.profiles.normal?.workflow) as Workflow;
}

function opencodeRoles(): Record<string, RoleConfig> {
  const roles = structuredClone(DEFAULT_CONFIG.roles);
  const candidate = { provider: "opencode", driver: "opencode", model: "deepseek-v4" };
  for (const name of ["review", "oracle", "plan-review"]) {
    const role = roles[name];
    if (role !== undefined) role.chain = [candidate];
  }
  return roles;
}

test("harnessEffects warns when claudeAgent has no reviewer from another family", () => {
  const effects = harnessEffects(["claudeAgent"]);
  assert.equal(effects.length, 1);
  const effect = effects[0] ?? "";
  assert.match(effect, /main thread driver claudeAgent/);
  assert.match(effect, /review, oracle, and plan-review have no candidate outside family claudeAgent/);
  assert.match(effect, /omc3-ulw stops at its review step/);
  assert.match(effect, /omc3-plan stops at its plan review/);
  assert.match(effect, /Add a review candidate from another provider/);
  assert.match(effect, /docs\/configuration\.md#review-with-one-harness/);
  assert.doesNotMatch(effect, /same family reviews/);
});

test("harnessEffects does not warn when both default harnesses are enabled", () => {
  assert.deepEqual(harnessEffects(["claudeAgent", "codex"]), []);
});

test("harnessEffects does not warn for claudeAgent when an opencode chain is listed", () => {
  assert.deepEqual(harnessEffects(["claudeAgent", "opencode"], opencodeRoles()), []);
});

test("harnessEffects warns when only codex has no reviewer from another family", () => {
  const effects = harnessEffects(["codex"]);
  assert.equal(effects.length, 1);
  const effect = effects[0] ?? "";
  assert.match(effect, /main thread driver codex/);
  assert.match(effect, /review, oracle, and plan-review have no candidate outside family codex/);
});

test("harnessEffects does not warn about build review when build.review and build.oracle are off", () => {
  const workflow = defaultWorkflow();
  workflow.plan.review = "one";
  workflow.build.review = "off";
  workflow.build.oracle = "off";
  assert.deepEqual(harnessEffects(["claudeAgent"], DEFAULT_CONFIG.roles, workflow), []);
});

test("harnessEffects still warns for strict plan review when build review and oracle are off", () => {
  const workflow = defaultWorkflow();
  workflow.build.review = "off";
  workflow.build.oracle = "off";
  const effects = harnessEffects(["claudeAgent"], DEFAULT_CONFIG.roles, workflow);
  assert.equal(effects.length, 1);
  const effect = effects[0] ?? "";
  assert.match(effect, /plan-review has no candidate outside family claudeAgent/);
  assert.doesNotMatch(effect, /review, oracle/);
});

// A config that keeps an opencode reviewer: only claude is detected on this machine, and detection
// cannot check a driver outside DEFAULT_HARNESSES.
function opencodeConfig(harnesses: string[]): string {
  const roles = opencodeRoles();
  const pick = (name: string): RoleConfig => {
    const role = roles[name];
    if (role === undefined) throw new Error(`${name} is not a default role`);
    return role;
  };
  const config = {
    version: 1,
    harnesses,
    roles: { "plan-review": pick("plan-review"), review: pick("review"), oracle: pick("oracle") },
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

function claudeOnlyMachine() {
  const root = tempDir();
  const project = join(root, "project");
  const bin = join(root, "bin");
  mkdirSync(join(project, ".git"), { recursive: true });
  const claude = join(bin, "claude");
  writeFile(claude, "#!/bin/sh\nexit 0\n");
  chmodSync(claude, 0o755);
  const env: NodeJS.ProcessEnv = { ...childEnv(root), PWD: project, PATH: bin };
  const settings = join(env.COLON3CODE_HOME as string, "userdata", "settings.json");
  writeFile(settings, "{}\n");
  const userConfig = join(env.OMC3_CONFIG_DIR as string, "config.jsonc");
  const projectConfig = join(project, ".omc3", "config.jsonc");
  const cli = (args: string[]) => spawnOmc3(args, { root, cwd: project, env });
  const addCodex = () => {
    const codex = join(bin, "codex");
    writeFile(codex, "#!/bin/sh\nexit 0\n");
    chmodSync(codex, 0o755);
  };
  return { userConfig, projectConfig, cli, addCodex };
}

test("detect --write keeps a configured opencode driver at user scope", () => {
  const f = claudeOnlyMachine();
  const text = opencodeConfig(["claudeAgent", "opencode"]);
  writeFile(f.userConfig, text);
  const detect = f.cli(["detect", "--user"]);
  assert.equal(detect.code, 0, detect.stderr);
  assert.equal(detect.stderr, "");
  assert.match(detect.stdout, /^recommended: harnesses \["claudeAgent","opencode"\]$/m);
  assert.doesNotMatch(detect.stdout, /main thread driver/);
  assert.match(detect.stdout, /^no change in \S+config\.jsonc$/m);

  const write = f.cli(["detect", "--write", "--user", "--yes"]);
  assert.equal(write.code, 0, write.stderr);
  assert.equal(write.stderr, "");
  assert.match(write.stdout, /^no change in \S+config\.jsonc$/m);
  assert.equal(readFileSync(f.userConfig, "utf8"), text);
});

test("detect --write keeps a configured opencode driver at project scope", () => {
  const f = claudeOnlyMachine();
  const text = opencodeConfig(["claudeAgent", "opencode"]);
  writeFile(f.projectConfig, text);
  const write = f.cli(["detect", "--write", "--project", "--yes"]);
  assert.equal(write.code, 0, write.stderr);
  assert.equal(write.stderr, "");
  assert.match(write.stdout, /^recommended: harnesses \["claudeAgent","opencode"\]$/m);
  assert.doesNotMatch(write.stdout, /main thread driver/);
  assert.equal(readFileSync(f.projectConfig, "utf8"), text);
});

test("install plan has no differ hint when the config keeps a configured opencode driver", () => {
  const f = claudeOnlyMachine();
  writeFile(f.projectConfig, opencodeConfig(["claudeAgent", "opencode"]));
  const plan = f.cli(["install", "--project", "--dry-run"]);
  assert.equal(plan.code, 0, plan.stderr);
  assert.equal(plan.stderr, "");
  assert.doesNotMatch(plan.stdout, /differ from the recommendation/);
  assert.doesNotMatch(plan.stdout, /run omc3 detect --write/);
});

test("install plan still names the differ hint when the config has no harnesses key", () => {
  const f = claudeOnlyMachine();
  writeFile(f.projectConfig, '{\n  "version": 1\n}\n');
  const plan = f.cli(["install", "--project", "--dry-run"]);
  assert.equal(plan.code, 0, plan.stderr);
  assert.equal(plan.stderr, "");
  assert.match(plan.stdout, /differ from the recommendation \["claudeAgent"\]; run omc3 detect --write/);
});

// Neither default driver is on PATH, so detection recommends only the configured opencode driver.
function noDriverMachine() {
  const root = tempDir();
  const project = join(root, "project");
  const bin = join(root, "bin");
  mkdirSync(join(project, ".git"), { recursive: true });
  mkdirSync(bin, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...childEnv(root), PWD: project, PATH: bin };
  writeFile(join(env.COLON3CODE_HOME as string, "userdata", "settings.json"), "{}\n");
  const projectConfig = join(project, ".omc3", "config.jsonc");
  const cli = (args: string[]) => spawnOmc3(args, { root, cwd: project, env });
  return { projectConfig, cli };
}

test("install plan has no differ hint when no default harness is detected", () => {
  const f = noDriverMachine();
  writeFile(f.projectConfig, opencodeConfig(["claudeAgent", "opencode"]));
  const plan = f.cli(["install", "--project", "--dry-run"]);
  assert.equal(plan.code, 0, plan.stderr);
  assert.equal(plan.stderr, "");
  assert.match(plan.stdout, /no harness detected; sign in to Claude Code or Codex/);
  assert.doesNotMatch(plan.stdout, /differ from the recommendation/);
});

test("detect --write adds a newly detected codex next to a configured opencode driver", () => {
  const f = claudeOnlyMachine();
  const text = opencodeConfig(["claudeAgent", "opencode"]);
  writeFile(f.projectConfig, text);
  const before = f.cli(["detect", "--project"]);
  assert.equal(before.code, 0, before.stderr);
  assert.match(before.stdout, /^no change in \S+config\.jsonc$/m);

  f.addCodex();
  const write = f.cli(["detect", "--write", "--project", "--yes"]);
  assert.equal(write.code, 0, write.stderr);
  assert.equal(write.stderr, "");
  assert.match(write.stdout, /harnesses \["claudeAgent","opencode"\] -> \["claudeAgent","codex","opencode"\]/);
  assert.deepEqual(JSON.parse(readFileSync(f.projectConfig, "utf8")).harnesses, ["claudeAgent", "codex", "opencode"]);

  const again = f.cli(["detect", "--project"]);
  assert.equal(again.code, 0, again.stderr);
  assert.match(again.stdout, /^no change in \S+config\.jsonc$/m);
});

test("detect --write leaves a config without extra drivers as it is", () => {
  const f = claudeOnlyMachine();
  const text = '{\n  "version": 1,\n  "harnesses": ["claudeAgent"]\n}\n';
  writeFile(f.projectConfig, text);
  const write = f.cli(["detect", "--write", "--project", "--yes"]);
  assert.equal(write.code, 0, write.stderr);
  assert.equal(write.stderr, "");
  assert.match(write.stdout, /^no change in \S+config\.jsonc$/m);
  assert.equal(readFileSync(f.projectConfig, "utf8"), text);
});

test("a new user config takes no harnesses or roles from the current project's config", () => {
  const f = claudeOnlyMachine();
  writeFile(f.projectConfig, opencodeConfig(["claudeAgent", "opencode"]));
  const install = f.cli(["install", "--yes"]);
  assert.equal(install.code, 0, install.stderr);
  assert.match(readFileSync(f.userConfig, "utf8"), /"harnesses"\s*:\s*\[\s*"claudeAgent"\s*\]/);
  assert.match(install.stdout, /main thread driver claudeAgent: review, oracle, and plan-review have no candidate/);
});

test("a new project config keeps the reviewer driver of the user config", () => {
  const f = claudeOnlyMachine();
  writeFile(f.userConfig, opencodeConfig(["claudeAgent", "opencode"]));
  const install = f.cli(["install", "--project", "--yes"]);
  assert.equal(install.code, 0, install.stderr);
  assert.match(readFileSync(f.projectConfig, "utf8"), /"harnesses"\s*:\s*\[\s*"claudeAgent",\s*"opencode"\s*\]/);
  assert.doesNotMatch(install.stdout, /have no candidate outside family/);
});

test("detect --write --user keeps the user's drivers when the current project lists fewer", () => {
  const f = claudeOnlyMachine();
  const text = opencodeConfig(["claudeAgent", "opencode"]);
  writeFile(f.userConfig, text);
  writeFile(f.projectConfig, '{ "version": 1, "harnesses": ["claudeAgent"] }\n');
  const detect = f.cli(["detect", "--write", "--user", "--yes"]);
  assert.equal(detect.code, 0, detect.stderr);
  assert.equal(readFileSync(f.userConfig, "utf8"), text);
});
