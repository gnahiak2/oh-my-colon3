import { test } from "bun:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PACKAGE_NAME, PACKAGE_NAMES, REPOSITORY, REPOSITORY_URL } from "../src/brand.ts";
import { INSTALL_CHANNELS, INSTALL_URL } from "../src/install/project.ts";
import { PACKAGE_ROOT } from "./helpers.ts";

function read(path: string): string {
  return readFileSync(join(PACKAGE_ROOT, path), "utf8");
}

function files(dir: string): string[] {
  return readdirSync(join(PACKAGE_ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    if (entry.isSymbolicLink()) return [];
    return [path];
  });
}

test("the single package publishes the CLI from the forked repository", () => {
  const manifest = JSON.parse(read("package.json")) as { name: string; repository: { type: string; url: string }; bin: Record<string, string> };
  assert.equal(manifest.name, PACKAGE_NAME);
  assert.deepEqual(manifest.repository, { type: "git", url: `git+https://github.com/${REPOSITORY}.git` });
  assert.deepEqual([...PACKAGE_NAMES], ["oh-my-colon3"]);
  for (const command of ["omc3", "oh-my-colon3"]) assert.equal(manifest.bin[command], "dist/cli.js");
  const workflow = read(".github/workflows/release.yml");
  const loops = [...workflow.matchAll(/for pkg in ([^;]+); do/g)];
  assert.equal(loops.length, 2);
  for (const loop of loops) assert.deepEqual(loop[1]?.split(" "), [...PACKAGE_NAMES]);
  assert.equal(INSTALL_URL, `${REPOSITORY_URL}#install`);
  assert.ok(INSTALL_CHANNELS.includes(`npm i -g ${PACKAGE_NAME}`));
});

test("the README and the install docs teach the clone install and credit the upstream fork", () => {
  for (const path of ["README.md", "docs/install.md", "docs/agents/quickstart.md"]) {
    const text = read(path);
    assert.ok(text.includes("bun install"), `${path} must teach the clone setup`);
    assert.ok(text.includes(`npx ${PACKAGE_NAME}`), `${path} must name the primary one-shot package`);
  }
  const readme = read("README.md");
  assert.match(readme, /^# oh-my-colon3$/m);
  assert.ok(readme.includes("https://github.com/gabimoncha/oh-my-t3"), "the README must credit oh-my-t3");
  assert.ok(readme.includes(`npm i -g ${PACKAGE_NAME}`), "the README must teach the npm install");
  assert.doesNotMatch(readme, /not published on npm/, "the README must not claim the package is unpublished");
  for (const path of ["README.md", "docs/install.md", "docs/agents/quickstart.md", "docs/branding.md", "docs/commands.md", "docs/design.md", "docs/releasing.md", "docs/spec.md"]) {
    const text = read(path);
    assert.doesNotMatch(text, /npx (?:--yes )?omc3\b|bunx omc3\b|pnpm dlx omc3\b|omc3@/, `${path} must not use the refused omc3 alias as an npm package`);
  }
  assert.ok(read("docs/releasing.md").includes(`--repo ${REPOSITORY}`));
});

test("the fork ships no website and no deployment of its own", () => {
  assert.equal(existsSync(join(PACKAGE_ROOT, "site")), false);
  assert.equal(existsSync(join(PACKAGE_ROOT, ".github/workflows/site.yml")), false);
  const manifest = JSON.parse(read("package.json")) as Record<string, unknown>;
  assert.equal(manifest.homepage, undefined);
  const mise = read("mise.toml");
  assert.doesNotMatch(mise, /site/);
});

test("maintained source, skills, workflows, and docs use only the fork's names", () => {
  const paths = [
    "AGENTS.md",
    "package.json",
    "t3.json",
    "mise.toml",
    ...files("src"),
    ...files("skills"),
    ...files("workflows"),
    ...files("scripts"),
    ...files("schema"),
    ...files("test"),
    ...files("docs"),
  ];
  // The pre-fork names describe the tool that helped build this fork, or a real upstream install.
  const upstream = /oh-my-t3|gabimoncha|\bomt3?\b|\.omt3\b/;
  // These folders record upstream research and plans. They cite T3 Code and oh-my-t3 as they were,
  // so the guard does not apply to them.
  const dated = /^(?:docs\/research|plans)\//;
  for (const path of paths) {
    if (!/\.(?:md|ts|tsx|json|jsonc|yml|toml|mjs|d\.mts)$/.test(path)) continue;
    if (dated.test(path)) continue;
    // This file names the pre-fork strings that it forbids everywhere else.
    if (path === "test/branding.test.ts") continue;
    assert.doesNotMatch(read(path), upstream, path);
  }
});
