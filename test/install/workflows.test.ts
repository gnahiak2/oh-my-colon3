import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "bun:test";
import { tempDir, writeFile } from "../helpers.ts";
import { doctor } from "../run.ts";
import { makeFixture, readJson } from "./fixture.ts";
import type { Fixture } from "./fixture.ts";

const V1 = 'workflow(\n  "omc3-ulw",\n  { version: 1 },\n);\n';
const V2 = 'workflow(\n  "omc3-ulw",\n  { version: 2 },\n);\n';

// A fake t3 command: `t3 workflow list --json` prints the given runs, or fails like a server with workflows off.
function fakeT3(runs: unknown[] | "off"): string {
  const dir = tempDir("omc3-fake-t3-");
  const out = join(dir, "out");
  writeFile(out, runs === "off" ? "Workflows are off on this server.\n" : JSON.stringify(runs));
  const script = join(dir, "t3");
  writeFile(script, runs === "off" ? `#!/bin/sh\n/bin/cat "${out}" >&2\nexit 1\n` : `#!/bin/sh\nexec /bin/cat "${out}"\n`);
  chmodSync(script, 0o755);
  return script;
}

function fixture(): Fixture & { dir: string; file: string } {
  const f = makeFixture();
  writeFile(join(f.packageRoot, "workflows", "omc3.ts"), V1);
  mkdirSync(join(f.home, ".colon3code"), { recursive: true });
  const dir = join(f.home, ".colon3code", "workflows");
  return { ...f, dir, file: join(dir, "omc3.ts") };
}

test("a user install writes the workflow file, records it, and doctor fails until :3 Code runs it", async () => {
  const f = fixture();
  const missing = (await doctor(f, [], { env: { HOME: f.home, OMC3_T3: fakeT3([]) } })).get("workflows");
  assert.equal(missing.status, "FAIL");
  assert.match(missing.message, /^missing: omc3\.ts in .*; run omc3 install\. :3 Code Workflows is on$/);

  const { ctx } = await f.runOk(["install", "--yes"]);
  assert.match(ctx.out(), /^:3 Code workflows \(.*\/\.colon3code\/workflows\):\n {2}create {3}omc3\.ts$/m);
  assert.equal(readFileSync(f.file, "utf8"), V1);
  assert.deepEqual((readJson(f.manifest).workflows as { path: string }[]).map((entry) => entry.path), [f.file]);

  const on = (await doctor(f, [], { env: { HOME: f.home, OMC3_T3: fakeT3([]) } })).get("workflows");
  assert.equal(on.status, "PASS");
  assert.match(on.message, /omc3\.ts installed in .*; :3 Code Workflows is on$/);
  const project = (await doctor(f, ["--project"], { env: { HOME: f.home, OMC3_T3: fakeT3([]) } })).get("workflows");
  assert.equal(project.status, "PASS", "a project doctor reads the user manifest, because only a user install writes the file");
  const off = (await doctor(f, [], { env: { HOME: f.home, OMC3_T3: fakeT3("off") } })).get("workflows");
  assert.equal(off.status, "FAIL");
  assert.match(off.message, /:3 Code Workflows is off, and omc3 needs it; turn it on in :3 Code Settings → Labs → Workflows$/);
  const unknown = (await doctor(f, [], { env: { HOME: f.home, OMC3_T3: join(f.root, "no-t3") } })).get("workflows");
  assert.equal(unknown.status, "WARN");
  assert.match(unknown.message, /; omc3 needs :3 Code Workflows$/);
});

test("doctor fails when COLON3CODE_WORKFLOWS names a file, because no install can write the workflow file", async () => {
  const f = fixture();
  const file = join(f.root, "workflows-file");
  writeFile(file, "");
  const blocked = (await doctor(f, [], { env: { HOME: f.home, COLON3CODE_WORKFLOWS: file, OMC3_T3: fakeT3([]) } })).get("workflows");
  assert.equal(blocked.status, "FAIL");
  assert.match(blocked.message, /^not installed: COLON3CODE_WORKFLOWS names the file .*, not a folder; omc3 needs :3 Code Workflows$/);
});

test("omc3 update replaces the file only when no run of its workflows is unfinished", async () => {
  const f = fixture();
  await f.runOk(["install", "--yes"]);
  writeFile(join(f.packageRoot, "workflows", "omc3.ts"), V2);

  const held = await f.runOk(["update", "--skills-only", "--yes"], { env: { HOME: f.home, OMC3_T3: fakeT3([{ workflow: "omc3-ulw", status: "waiting" }]) } });
  assert.match(held.ctx.out(), /omc3\.ts/);
  assert.equal(readFileSync(f.file, "utf8"), V1, "a file with an unfinished run stays");

  await f.runOk(["update", "--skills-only", "--yes"], { env: { HOME: f.home, OMC3_T3: fakeT3([{ workflow: "omc3-ulw", status: "completed" }]) } });
  assert.equal(readFileSync(f.file, "utf8"), V2);
});

test("an edited or foreign workflow file is a conflict that omc3 update keeps", async () => {
  const f = fixture();
  writeFile(f.file, "// mine\n");
  const refused = await f.run(["install", "--yes"]);
  assert.notEqual(refused.code, 0);
  assert.match(refused.ctx.out(), /^ {2}conflict omc3\.ts {2}\(not managed by omc3\)$/m);
  assert.equal(readFileSync(f.file, "utf8"), "// mine\n");

  const forced = await f.runOk(["install", "--yes", "--force"]);
  assert.match(forced.ctx.out(), /replace +omc3\.ts/);
  assert.equal(readFileSync(f.file, "utf8"), V1);

  writeFile(f.file, "// edited\n");
  writeFile(join(f.packageRoot, "workflows", "omc3.ts"), V2);
  const { ctx } = await f.runOk(["update", "--skills-only", "--yes"]);
  assert.match(ctx.out(), /omc3\.ts/);
  assert.equal(readFileSync(f.file, "utf8"), "// edited\n");
});

test("omc3 uninstall removes the workflow file, and keeps it while a run is unfinished", async () => {
  const f = fixture();
  await f.runOk(["install", "--yes"]);
  const kept = await f.runOk(["uninstall", "--yes"], { env: { HOME: f.home, OMC3_T3: fakeT3([{ workflow: "omc3-ulw", status: "paused" }]) } });
  assert.match(kept.ctx.out(), /keep +.*omc3\.ts {2}\(1 unfinished :3 Code workflow runs use it/);
  assert.ok(existsSync(f.file));
  assert.ok(existsSync(f.manifest), "the manifest keeps the record of the kept file");

  await f.runOk(["uninstall", "--yes"], { env: { HOME: f.home, OMC3_T3: fakeT3([]) } });
  assert.ok(!existsSync(f.file));
});

test("an install writes no workflow file without a :3 Code home", async () => {
  const f = makeFixture();
  writeFile(join(f.packageRoot, "workflows", "omc3.ts"), V1);
  const { ctx } = await f.runOk(["install", "--yes"]);
  assert.match(ctx.out(), /^ {2}skip {5}\(no :3 Code home at .*\.colon3code\)$/m);
  assert.ok(!existsSync(join(f.home, ".colon3code")));
});
