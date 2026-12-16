import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { PROJECT_STARTER_CONFIG } from "../config/starter.ts";
import { withGitignoreLines } from "../install/project.ts";
import { findProjectRoot, omc3Dir, plansDir, projectConfigPath } from "../paths.ts";
import type { CommandRun } from "../types.ts";
import { parseArgs } from "../util/args.ts";
import { ensureDir, pathExists, readFileIfExists, writeFileAtomic } from "../util/fs.ts";
import { worktreeSummary } from "../worktree/check.ts";

export const summary = "Create .omc3/ in the project root with a starter config.";

export const usage = `Usage: omc3 init

Create what is missing in the project root: .omc3/config.jsonc,
.omc3/plans/, and .omc3/.gitignore. Add the lines that an existing
.omc3/.gitignore lacks. Never overwrites or removes anything else.
Then print the :3 Code worktree setup state of the current checkout, as
omc3 worktree check does.

Options:
  -h, --help        print this help
`;

export const run: CommandRun = async (ctx) => {
  parseArgs(ctx.argv, {}, { maxPositionals: 0 });
  const root = findProjectRoot(ctx.cwd);
  const configPath = projectConfigPath(root);
  if (await pathExists(configPath)) {
    ctx.stdout(`exists ${configPath}\n`);
  } else {
    await writeFileAtomic(configPath, PROJECT_STARTER_CONFIG);
    ctx.stdout(`create ${configPath}\n`);
  }
  const plans = plansDir(root);
  if (await pathExists(plans)) {
    ctx.stdout(`exists ${plans}\n`);
  } else {
    await ensureDir(plans);
    ctx.stdout(`create ${plans}\n`);
  }
  ctx.stdout(await initGitignore(join(omc3Dir(root), ".gitignore")));
  const worktree = await worktreeSummary(ctx);
  ctx.stdout(`worktree setup: ${worktree.status} ${worktree.message}\n`);
  return 0;
};

// An older omc3 wrote fewer lines, so an existing file gets the missing ones. A symlink keeps pointing at its
// target, and a dangling one stays as it is.
async function initGitignore(path: string): Promise<string> {
  const exists = await pathExists(path);
  const before = await readFileIfExists(path);
  if (exists && before === undefined) return `exists ${path}\n`;
  const after = withGitignoreLines(before);
  if (after === before) return `exists ${path}\n`;
  await writeFileAtomic(before === undefined ? path : await realpath(path), after);
  return `${before === undefined ? "create" : "update"} ${path}\n`;
}
