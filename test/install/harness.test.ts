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
