import { evidenceDir, findProjectRoot, grillsDir, omc3Dir, plansDir, projectConfigPath, projectShimPath, t3Command } from "../paths.ts";
import type { CommandRun } from "../types.ts";
import { parseArgs } from "../util/args.ts";
import { usageError } from "../util/errors.ts";
import { formatJson } from "../util/output.ts";

export const summary = "Print the absolute paths of the project's state folder.";

export const usage = `Usage: omc3 paths [--json] [--root|--omc3|--plans|--grills|--evidence|--config|--shim|--t3]

Print the project root, the state folder, plans, grills, evidence, project
config, and shim paths, one "name: path" line each, and the t3 command that
the CLI runs. From a linked git worktree, the paths are in the main checkout.
The state folder is .omc3.

Options:
  --json      print an object with the keys root, omc3, plans, grills,
              evidence, config, shim, and t3
  --root      print only the project root
  --omc3      print only the state folder
  --plans     print only the plans directory
  --grills    print only the grills directory
  --evidence  print only the evidence directory
  --config    print only the project config file
  --shim      print only the project shim
  --t3        print only the t3 command of :3 Code, from OMC3_T3,
              COLON3CODE_CLI_PATH, <:3 Code home>/bin/t3, or PATH, in that
              order
  -h, --help  print this help
`;

const SINGLE = ["root", "omc3", "plans", "grills", "evidence", "config", "shim", "t3"] as const;

export const run: CommandRun = async (ctx) => {
  const { values } = parseArgs(ctx.argv, {
    json: { type: "boolean" },
    root: { type: "boolean" },
    omc3: { type: "boolean" },
    plans: { type: "boolean" },
    grills: { type: "boolean" },
    evidence: { type: "boolean" },
    config: { type: "boolean" },
    shim: { type: "boolean" },
    t3: { type: "boolean" },
  }, { maxPositionals: 0 });
  const picked = SINGLE.filter((name) => values[name] === true);
  if (picked.length > 1) throw usageError(`give at most one path flag, not ${picked.map((name) => `--${name}`).join(" and ")}`);
  if (picked.length === 1 && values.json === true) throw usageError(`--json and --${picked[0]} cannot be used together`);
  const root = findProjectRoot(ctx.cwd);
  const paths = {
    root,
    omc3: omc3Dir(root),
    plans: plansDir(root),
    grills: grillsDir(root),
    evidence: evidenceDir(root),
    config: projectConfigPath(root),
    shim: projectShimPath(root),
    t3: t3Command(ctx.env, ctx.homedir),
  };
  const one = picked[0];
  if (one !== undefined) {
    ctx.stdout(`${paths[one]}\n`);
  } else if (values.json === true) {
    ctx.stdout(formatJson(paths));
  } else {
    for (const [name, path] of Object.entries(paths)) ctx.stdout(`${name}: ${path}\n`);
  }
  return 0;
};
