import { test } from "bun:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { SKILLS_DIR } from "./shared.ts";

// Word targets from plans/skill-trim.md. A file may exceed its target by 10%. A key that ends in /*.md
// is the total of the files in that folder.
const TARGETS: Record<string, number> = {
  "omc3/SKILL.md": 120,
  "omc3-ulw/SKILL.md": 1_800,
  "omc3-plan/SKILL.md": 1_300,
  "omc3-code-review/SKILL.md": 1_100,
  "omc3-code-review/pr-extras.md": 350,
  "omc3-design/SKILL.md": 700,
  // Raised from 1,050 for the required step that turns on :3 Code Workflows, and from 1,120 for the step that
  // connects issues and PRs.
  "omc3-setup/SKILL.md": 1_170,
  "omc3-climb/SKILL.md": 850,
  "omc3/references/delegation.md": 1_600,
  "omc3/references/roles.md": 500,
  "omc3/references/brief.md": 300,
  "omc3/references/results.md": 500,
  "omc3/references/worktrees.md": 500,
  "omc3/references/planning.md": 350,
  "omc3/references/t3-workflows.md": 1_000,
  "omc3/references/issue-pipeline.md": 650,
  "omc3/references/roles/*.md": 2_600,
  "omc3/references/results/*.md": 240,
};
const TOTAL = 16_000;

// Strings that the trim removes from every skill.
const BANNED: RegExp[] = [
  /gh pr checks[^\n]*--watch/,
  /ready PR/,
  /omc3 ultrawork:/,
  /t3_thread_configuration/,
  /ledger\.dispatched/,
  /omc3 ledger/,
  /omc3 lock/,
  /omc3-research/,
  /against auto/,
  /shasum/,
  /t3_thread_wait/,
];

// Files not rewritten yet. The trim emptied this set; add a file here only while a rewrite is in progress.
const PENDING: ReadonlySet<string> = new Set<string>();

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name.endsWith(".md") ? [path] : [];
  });
}

function words(text: string): number {
  // The product name is one term even though it holds a space, so a rename of the app does not spend the budget.
  return text.replaceAll(":3 Code", "T3").split(/\s+/).filter((word) => word !== "").length;
}

const FILES = walk(SKILLS_DIR).map((path) => relative(SKILLS_DIR, path));

function filesOf(key: string): string[] {
  if (!key.endsWith("/*.md")) return [key];
  const dir = key.slice(0, -"*.md".length);
  return FILES.filter((file) => file.startsWith(dir) && !file.slice(dir.length).includes("/"));
}

for (const [key, target] of Object.entries(TARGETS)) {
  test.skipIf(PENDING.has(key))(`${key} has at most ${Math.round(target * 1.1)} words`, () => {
    const count = filesOf(key).reduce((sum, file) => sum + words(readFileSync(join(SKILLS_DIR, file), "utf8")), 0);
    assert.ok(count <= target * 1.1, `${key} has ${count} words; the target is ${target}`);
  });
  test.skipIf(PENDING.has(key))(`${key} holds none of the removed bookkeeping strings`, () => {
    for (const file of filesOf(key)) {
      const text = readFileSync(join(SKILLS_DIR, file), "utf8");
      for (const pattern of BANNED) assert.doesNotMatch(text, pattern, file);
    }
  });
}

test.skipIf(PENDING.size > 0)(`all skill files together have at most ${TOTAL} words`, () => {
  const count = FILES.reduce((sum, file) => sum + words(readFileSync(join(SKILLS_DIR, file), "utf8")), 0);
  assert.ok(count <= TOTAL, `skills/ has ${count} words`);
});

test.skipIf(PENDING.size > 0)("every skill file has a word target", () => {
  const covered = new Set(Object.keys(TARGETS).flatMap(filesOf));
  assert.deepEqual(FILES.filter((file) => !covered.has(file)), []);
});
