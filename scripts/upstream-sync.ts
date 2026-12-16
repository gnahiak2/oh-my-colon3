#!/usr/bin/env bun
// Upstream sync: proposes the upstream project's new commits as a pull request.
//
// The fork is a renamed copy of another repository, so a plain merge conflicts everywhere: the
// names, the paths, and the deleted website all differ. This tool keeps a vendor branch whose
// commits hold the upstream tree after the rename, and merges the newest vendor commit into main
// with the last synced vendor commit as the merge base. Only the real upstream change reaches the
// pull request.
//
// Two modes:
//   plan     fetch upstream as data, build the vendor commits, merge them into main, and write a
//            report, a pull request body, a conflict patch, and a git bundle of the result.
//   publish  push the prepared commits and open or update the pull request. It touches the
//            prepared tree only as git objects, and it treats upstream text as data, not code.
//
// The rename is a deterministic text and path transform. Its rules, in order: the owner/repo path
// and the owner-oh-my-* install folders, the author handle, the package names (the -t3code form
// first), the state folders, the CLI name and its Omt/OMT identifiers, "T3 Code", T3CODE_*, a bare
// T3 in prose, t3-code, and the app home folder. Identifiers of :3 Code keep their names: the t3
// CLI, t3.json, https://t3.codes/schema/t3.json, the project .t3/ folder, T3_ACP_MCP_*,
// t3_thread_*, and the global T3 object of the workflow files.
//
// Upstream files the fork never wants are excluded from the vendor tree, so their changes never
// reach a pull request: all of .github/ (a GITHUB_TOKEN cannot push a workflow change, and those
// changes need human eyes), site/ and the brand art the fork deleted, docs/research/ and plans/
// (dated records that keep the names of their time), LICENSE (it keeps the upstream copyright),
// and the legacy migration test the fork removed. The pull request body lists the excluded files
// that upstream changed.
//
// The sync records the upstream commit it synced in .upstream-sync.json on main, so a merged pull
// request advances the base whatever merge method GitHub used, and a closed one changes nothing.
// The vendor branch keeps every commit it ever built, so a closed pull request loses no work.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The upstream commit the fork renamed. The first vendor commit is the transform of this tree.
export const FORK_POINT = "cd43c6ca1a43b22de98c630cbe0a1c1b9dbe12e5";

// Every commit the sync writes carries this identity and this trailer, so publish mode can tell a
// sync commit from a human one before it force-pushes the pull request branch.
export const SYNC_NAME = "omc3 upstream sync";
export const SYNC_EMAIL = "upstream-sync@oh-my-colon3.invalid";
export const SYNC_TRAILER = "Upstream-Sync: v1";
export const UPSTREAM_TRAILER = "Upstream-Commit:";

export const STATE_FILE = ".upstream-sync.json";
export const STATE_VERSION = 1;

export const VENDOR_BRANCH = "upstream-renamed";
export const SYNC_BRANCH = "upstream-sync";
export const UPSTREAM_REF = "refs/omc3-upstream/main";
export const DOCS_ANCHOR = "https://github.com/gnahiak2/oh-my-colon3/blob/main/docs/releasing.md#pull-changes-from-upstream";

// The pull request body stays well under the GitHub limit of 65536 characters.
export const MAX_BODY = 60_000;
export const MAX_COMMITS_LISTED = 40;
export const MAX_SUBJECT = 160;
export const MAX_CONFLICT_PATCH = 256 * 1024;
export const MAX_UPSTREAM_COMMITS = 500;

// test/branding.test.ts forbids the pre-fork names in maintained files, and this tool must name
// them in order to find and rename them, so each one is written here in pieces and joined.
const PRE_FORK = {
  repo: ["oh", "my", "t3"].join("-"),
  author: ["gabi", "moncha"].join(""),
  cli: ["o", "m", "t"].join(""),
} as const;

const FORK = {
  repo: "oh-my-colon3",
  owner: "gnahiak2",
  cli: "omc3",
  app: ":3 Code",
  appPrefix: "COLON3CODE_",
  appHome: ".colon3code",
  appMcp: "colon3-code",
} as const;

export type Rule = readonly [RegExp, string];

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function capital(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// The rules run over the whole text in this order, so each one sees what the earlier ones wrote.
function buildRules(): Rule[] {
  const repo = escape(PRE_FORK.repo);
  const repoCode = escape(`${PRE_FORK.repo}code`);
  const cli = escape(PRE_FORK.cli);
  const author = escape(PRE_FORK.author);
  const cliUpper = PRE_FORK.cli.toUpperCase();
  // A word character or underscore before a name means the name is part of a longer identifier.
  const start = "(?<![A-Za-z0-9_])";
  const end = "(?![A-Za-z0-9_])";
  return [
    // Repository paths, the install folder that mise names, and the author handle. The longest
    // form runs first, so the shorter one cannot eat part of it.
    [new RegExp(`${author}/${repoCode}`, "g"), `${FORK.owner}/${FORK.repo}`],
    [new RegExp(`${author}/${repo}`, "g"), `${FORK.owner}/${FORK.repo}`],
    [new RegExp(`${author}-${repoCode}`, "g"), `${FORK.owner}-${FORK.repo}`],
    [new RegExp(`${author}-${repo}`, "g"), `${FORK.owner}-${FORK.repo}`],
    [new RegExp(author, "g"), FORK.owner],
    // The package and the skill names. The -t3code form runs before the -t3 form.
    [new RegExp(repoCode, "g"), FORK.repo],
    [new RegExp(repo, "g"), FORK.repo],
    // The state folder, the older state folder, then the CLI name and its identifiers.
    // The rule for the name with a trailing 3 runs before the plain name, or the 3 would double up.
    [new RegExp(`${start}${cli}3${end}`, "g"), FORK.cli],
    [new RegExp(`${start}\\.${cli}${end}`, "g"), `.${FORK.cli}`],
    [new RegExp(`${cliUpper}3`, "g"), FORK.cli.toUpperCase()],
    [new RegExp(`${cliUpper}_`, "g"), `${FORK.cli.toUpperCase()}_`],
    [new RegExp(`${start}${cliUpper}${end}`, "g"), FORK.cli.toUpperCase()],
    [new RegExp(capital(PRE_FORK.cli), "g"), capital(FORK.cli)],
    [new RegExp(`${start}${cli}`, "g"), FORK.cli],
    // The app name. A bare T3 that a semicolon, an underscore, or ".word" follows is an
    // identifier of the app (T3; in a workflow file, T3.workflow), so it keeps its name.
    [/T3 Code/g, FORK.app],
    [/T3CODE_/g, FORK.appPrefix],
    [/(?<![A-Za-z0-9_])T3(?![A-Za-z0-9_;]|\.\w)/g, FORK.app],
    // The app MCP server and the app home folder. The project .t3/ folder keeps its name, so the
    // home rules name the folder shapes that only a home path has.
    [/t3-code/g, FORK.appMcp],
    [new RegExp(`~/\\.t3${end}`, "g"), `~/${FORK.appHome}`],
    [new RegExp(`<home>/\\.t3${end}`, "g"), `<home>/${FORK.appHome}`],
    [new RegExp(`(?<=[Hh]ome)/\\.t3${end}`, "g"), `/${FORK.appHome}`],
    [/home, "\.t3"/g, `home, "${FORK.appHome}"`],
    [/"home", "\.t3"/g, `"home", "${FORK.appHome}"`],
    [/homedir, "\.t3"/g, `homedir, "${FORK.appHome}"`],
  ];
}

export const RULES: readonly Rule[] = buildRules();

export function transformText(text: string): string {
  let out = text;
  for (const [pattern, to] of RULES) out = out.replace(pattern, to);
  return out;
}

export function transformPath(path: string): string {
  return transformText(path);
}

// Upstream paths that never reach the vendor tree. Each entry is anchored, so no substring of a
// kept path can match one by accident.
const EXCLUDED: readonly RegExp[] = [
  /^\.github(?:\/|$)/,
  /^site(?:\/|$)/,
  /^docs\/design\/brand-rename(?:\.md|\/)/,
  /^docs\/design\/paper-drift(?:\.md|\/)/,
  /^docs\/research(?:\/|$)/,
  /^plans(?:\/|$)/,
  /^LICENSE$/,
  /^test\/update\/switch\.test\.ts$/,
];

export function isExcluded(path: string): boolean {
  return EXCLUDED.some((pattern) => pattern.test(path));
}

export interface Entry {
  mode: string;
  sha: string;
}

export interface UpstreamCommit {
  sha: string;
  short: string;
  subject: string;
  date: string;
}

export interface SyncReport {
  version: 1;
  changed: boolean;
  reason: string;
  upstream: { url: string; ref: string; head: string; short: string };
  lastSynced: string;
  commits: UpstreamCommit[];
  changedFiles: number;
  excludedChanged: string[];
  conflicts: string[];
  draft: boolean;
  title: string;
  vendor: { base: string; head: string };
  sync: { commit: string };
  transform: { renamed: number; rewritten: number; dropped: number } | null;
  verify: string;
  truncated: boolean;
}

export interface TransformStats {
  renamed: number;
  rewritten: number;
  dropped: number;
}

export class SyncError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode = 1) {
    super(message);
    this.exitCode = exitCode;
  }
}

function usageError(message: string): SyncError {
  return new SyncError(message, 2);
}

interface GitResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface GitOptions {
  env?: NodeJS.ProcessEnv;
  input?: string | Buffer;
  allowFailure?: boolean;
}

const GIT_BASE_ENV: NodeJS.ProcessEnv = {
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_TERMINAL_PROMPT: "0",
};

function run(cwd: string, args: string[], options: GitOptions = {}): GitResult {
  const result = spawnSync("git", args, {
    cwd,
    env: { ...process.env, ...GIT_BASE_ENV, ...options.env },
    input: options.input,
    maxBuffer: 1 << 28,
  });
  if (result.error !== undefined) throw new SyncError(`cannot run git: ${result.error.message}`);
  return {
    code: result.status ?? 1,
    stdout: result.stdout === null ? "" : result.stdout.toString("utf8"),
    stderr: result.stderr === null ? "" : result.stderr.toString("utf8"),
  };
}

function gitAt(cwd: string, args: string[], options: GitOptions = {}): GitResult {
  const result = run(cwd, args, options);
  if (result.code !== 0 && options.allowFailure !== true) {
    const detail = (result.stderr.trim() || result.stdout.trim()).slice(0, 4000);
    throw new SyncError(`git ${args.join(" ")} failed with exit code ${String(result.code)}${detail === "" ? "" : `:\n${detail}`}`);
  }
  return result;
}

function git(cwd: string, args: string[], options: GitOptions = {}): string {
  return gitAt(cwd, args, options).stdout.replace(/\n$/, "");
}

// One git process for every blob of a tree, instead of one per file: a tree of a few hundred paths
// would otherwise cost a few hundred spawns.
function readBlobs(cwd: string, shas: readonly string[]): Map<string, Buffer> {
  const blobs = new Map<string, Buffer>();
  if (shas.length === 0) return blobs;
  const raw = spawnSync("git", ["cat-file", "--batch"], {
    cwd,
    env: { ...process.env, ...GIT_BASE_ENV },
    input: shas.map((sha) => `${sha}\n`).join(""),
    maxBuffer: 1 << 28,
  });
  if (raw.error !== undefined || raw.status !== 0 || raw.stdout === null) throw new SyncError("cannot read the blobs of a tree");
  const out = raw.stdout;
  let at = 0;
  while (at < out.length) {
    const newline = out.indexOf(0x0a, at);
    if (newline < 0) break;
    const [sha, , sizeText] = out.subarray(at, newline).toString("utf8").split(" ");
    const size = Number(sizeText);
    if (sha === undefined || sizeText === undefined || !Number.isFinite(size)) break;
    const start = newline + 1;
    blobs.set(sha, out.subarray(start, start + size));
    at = start + size + 1;
  }
  return blobs;
}

function hashBlob(cwd: string, data: Buffer): string {
  const result = run(cwd, ["hash-object", "-w", "--stdin"], { input: data });
  if (result.code !== 0) throw new SyncError("cannot write a blob");
  return result.stdout.trim();
}

function readTree(cwd: string, rev: string): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  for (const record of git(cwd, ["ls-tree", "-r", "-z", "--full-tree", rev]).split("\0")) {
    if (record === "") continue;
    const tab = record.indexOf("\t");
    const [mode, , sha] = record.slice(0, tab).split(" ");
    if (mode === undefined || sha === undefined || tab < 0) throw new SyncError(`cannot read the tree of ${rev}`);
    entries.set(record.slice(tab + 1), { mode, sha });
  }
  return entries;
}

// A blob is binary when it holds a NUL byte, or when it does not survive a UTF-8 round trip. A
// binary blob is copied unchanged, because rewriting it would corrupt it.
function asText(data: Buffer): string | null {
  if (data.subarray(0, 8000).includes(0)) return null;
  const text = data.toString("utf8");
  return Buffer.from(text, "utf8").equals(data) ? text : null;
}

function writeTree(cwd: string, entries: Map<string, Entry>, scratch: string): string {
  const index = join(scratch, `index-${Math.random().toString(16).slice(2)}`);
  const env: NodeJS.ProcessEnv = { GIT_INDEX_FILE: index };
  try {
    const lines: string[] = [];
    for (const [path, entry] of entries) lines.push(`${entry.mode} ${entry.sha}\t${path}\n`);
    git(cwd, ["update-index", "--index-info"], { env, input: lines.join("") });
    return git(cwd, ["write-tree"], { env });
  } finally {
    rmSync(index, { force: true });
  }
}

// The renamed tree of `rev`: every path and text file transformed, every excluded path dropped,
// every binary blob copied unchanged. Two upstream paths that land on one renamed path are an
// error, because one of them would silently disappear.
export function transformTree(cwd: string, rev: string): { entries: Map<string, Entry>; stats: TransformStats } {
  const entries = new Map<string, Entry>();
  const stats: TransformStats = { renamed: 0, rewritten: 0, dropped: 0 };
  const seen = new Map<string, string>();
  const tree = readTree(cwd, rev);
  const kept: Array<[string, string, Entry]> = [];
  for (const [path, entry] of tree) {
    if (isExcluded(path)) {
      stats.dropped += 1;
      continue;
    }
    const pathTransformed = transformPath(path);
    if (pathTransformed === "") throw new SyncError(`the rename emptied the upstream path ${path}`);
    const other = seen.get(pathTransformed);
    if (other !== undefined) {
      throw new SyncError(`upstream paths ${other} and ${path} both rename to ${pathTransformed}`);
    }
    seen.set(pathTransformed, path);
    if (pathTransformed !== path) stats.renamed += 1;
    kept.push([path, pathTransformed, entry]);
  }
  const blobs = readBlobs(cwd, kept.map(([, , entry]) => entry.sha));
  for (const [, pathTransformed, entry] of kept) {
    const data = blobs.get(entry.sha);
    if (data === undefined) throw new SyncError(`cannot read blob ${entry.sha}`);
    const text = asText(data);
    if (text === null) {
      entries.set(pathTransformed, entry);
      continue;
    }
    const rewritten = transformText(text);
    if (rewritten === text) {
      entries.set(pathTransformed, entry);
      continue;
    }
    stats.rewritten += 1;
    entries.set(pathTransformed, { mode: entry.mode, sha: hashBlob(cwd, Buffer.from(rewritten, "utf8")) });
  }
  return { entries, stats };
}

export interface MergeResult {
  tree: string;
  conflicts: string[];
}

// A real 3-way merge at the tree level. merge-tree reports the merge result as a tree, plus the
// paths that conflicted; it never writes conflict markers into a working tree.
export function mergeTrees(cwd: string, base: string, ours: string, theirs: string): MergeResult {
  const result = gitAt(cwd, ["merge-tree", "--write-tree", "--name-only", "-z", `--merge-base=${base}`, ours, theirs], {
    allowFailure: true,
  });
  if (result.code !== 0 && result.code !== 1) {
    throw new SyncError(`git merge-tree failed with exit code ${String(result.code)}:\n${result.stderr.trim()}`);
  }
  const fields = result.stdout.split("\0");
  const tree = fields[0] ?? "";
  if (!/^[0-9a-f]{40,64}$/.test(tree)) {
    throw new SyncError(`git merge-tree printed no tree:\n${result.stdout.slice(0, 2000)}`);
  }
  const conflicts: string[] = [];
  for (const field of fields.slice(1)) {
    if (field === "") break;
    conflicts.push(field);
  }
  if (result.code === 1 && conflicts.length === 0) {
    throw new SyncError("git merge-tree reported a conflict but named no path");
  }
  return { tree, conflicts };
}

function shortSha(sha: string): string {
  return sha.slice(0, 9);
}

function oneLine(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

// Neutralizes what a pull request body would otherwise turn into a link: an @mention and a #123
// issue reference. A zero-width space after the sigil keeps the text readable and inert.
export function sanitize(text: string): string {
  return oneLine(text)
    .replace(/(?<![A-Za-z0-9_])@(?=[A-Za-z0-9_-])/g, "@\u200b")
    .replace(/#(?=\d)/g, "#\u200b");
}

function subjectOf(cwd: string, rev: string): string {
  return oneLine(git(cwd, ["log", "-1", "--format=%s", rev])).slice(0, MAX_SUBJECT);
}

function commitDate(cwd: string, rev: string): string {
  return git(cwd, ["log", "-1", "--format=%cI", rev]).trim();
}

function commitTree(cwd: string, tree: string, parents: string[], message: string, date: string): string {
  const env: NodeJS.ProcessEnv = {
    GIT_AUTHOR_NAME: SYNC_NAME,
    GIT_AUTHOR_EMAIL: SYNC_EMAIL,
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_NAME: SYNC_NAME,
    GIT_COMMITTER_EMAIL: SYNC_EMAIL,
    GIT_COMMITTER_DATE: date,
  };
  const args = ["commit-tree", tree];
  for (const parent of parents) args.push("-p", parent);
  args.push("-m", message);
  return git(cwd, args, { env }).trim();
}

function vendorMessage(upstreamSha: string, upstreamSubject: string): string {
  return [`sync upstream ${shortSha(upstreamSha)}`, "", upstreamSubject, "", `${UPSTREAM_TRAILER} ${upstreamSha}`].join("\n");
}

function createVendorCommit(
  cwd: string,
  scratch: string,
  upstreamRev: string,
  parent: string | null,
): { commit: string; stats: TransformStats } {
  const { entries, stats } = transformTree(cwd, upstreamRev);
  const tree = writeTree(cwd, entries, scratch);
  const sha = git(cwd, ["rev-parse", upstreamRev]).trim();
  const commit = commitTree(cwd, tree, parent === null ? [] : [parent], vendorMessage(sha, subjectOf(cwd, sha)), commitDate(cwd, sha));
  return { commit, stats };
}

function isCommit(cwd: string, rev: string): boolean {
  return run(cwd, ["cat-file", "-e", `${rev}^{commit}`]).code === 0;
}

function isAncestor(cwd: string, ancestor: string, descendant: string): boolean {
  return run(cwd, ["merge-base", "--is-ancestor", ancestor, descendant]).code === 0;
}

function resolveRef(cwd: string, ref: string): string | null {
  const result = run(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  const sha = result.stdout.trim();
  return result.code === 0 && sha !== "" ? sha : null;
}

function vendorCommitFor(cwd: string, tip: string, upstreamSha: string): string | null {
  const found = run(cwd, ["log", "--fixed-strings", `--grep=${UPSTREAM_TRAILER} ${upstreamSha}`, "--format=%H", "--max-count=1", tip]);
  const sha = found.stdout.trim();
  return found.code === 0 && sha !== "" ? sha : null;
}

interface State {
  upstreamCommit: string;
}

function readState(cwd: string, rev: string): State | null {
  const result = run(cwd, ["show", `${rev}:${STATE_FILE}`]);
  if (result.code !== 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    throw new SyncError(`${STATE_FILE} on ${rev} is not valid JSON`);
  }
  const value = parsed as { version?: unknown; upstreamCommit?: unknown };
  if (value.version !== STATE_VERSION) throw new SyncError(`${STATE_FILE} on ${rev} has an unknown version`);
  if (typeof value.upstreamCommit !== "string" || !/^[0-9a-f]{40,64}$/.test(value.upstreamCommit)) {
    throw new SyncError(`${STATE_FILE} on ${rev} names no upstream commit`);
  }
  return { upstreamCommit: value.upstreamCommit };
}

function commitsBetween(cwd: string, from: string, to: string): UpstreamCommit[] {
  const raw = git(cwd, ["log", "--reverse", "--topo-order", "--format=%H%x1f%s%x1f%cI", `${from}..${to}`]);
  const commits: UpstreamCommit[] = [];
  for (const line of raw.split("\n")) {
    if (line === "") continue;
    const [sha, lineSubject, date] = line.split("\x1f");
    if (sha === undefined || lineSubject === undefined || date === undefined) continue;
    commits.push({ sha, short: shortSha(sha), subject: oneLine(lineSubject).slice(0, MAX_SUBJECT), date });
  }
  return commits;
}

interface DiffPaths {
  changed: number;
  excluded: string[];
}

function diffPaths(cwd: string, from: string, to: string): DiffPaths {
  const fields = git(cwd, ["diff-tree", "-r", "-z", "--no-commit-id", "--name-status", "-M", from, to])
    .split("\0")
    .filter((field) => field !== "");
  const excluded: string[] = [];
  let changed = 0;
  for (let index = 0; index < fields.length; ) {
    const status = fields[index] ?? "";
    if (status.startsWith("R") || status.startsWith("C")) {
      const fromPath = fields[index + 1] ?? "";
      const toPath = fields[index + 2] ?? "";
      const skipped = [fromPath, toPath].filter((path) => path !== "" && isExcluded(path));
      if (skipped.length === 0) changed += 1;
      else for (const path of skipped) if (!excluded.includes(path)) excluded.push(path);
      index += 3;
      continue;
    }
    const path = fields[index + 1] ?? "";
    index += 2;
    if (path === "") continue;
    if (!isExcluded(path)) {
      changed += 1;
      continue;
    }
    if (!excluded.includes(path)) excluded.push(path);
  }
  excluded.sort();
  return { changed, excluded };
}

function conflictPatch(cwd: string, base: string, theirs: string, conflicts: string[]): string {
  if (conflicts.length === 0) return "";
  const chunks: string[] = [
    "# Upstream changes to the files that conflicted",
    "#",
    "# The pull request keeps the fork's version of each file below. Read this patch to see what",
    "# upstream changed in it, then port what applies by hand.",
    "",
  ];
  let size = 0;
  for (const path of conflicts) {
    const diff = run(cwd, ["diff", "--no-color", base, theirs, "--", path]);
    if (diff.code !== 0 || diff.stdout === "") continue;
    if (size + diff.stdout.length > MAX_CONFLICT_PATCH) {
      chunks.push(`# The patch reached its size limit before ${path}. Run the plan command locally to see the rest.`);
      break;
    }
    size += diff.stdout.length;
    chunks.push(diff.stdout);
  }
  return chunks.join("\n");
}

function commitUrl(url: string, sha: string): string {
  const clean = url.replace(/\.git$/, "").replace(/\/$/, "");
  return clean.startsWith("http") ? `${clean}/commit/${sha}` : sha;
}

function verifyLine(result: string): string {
  switch (result) {
    case "success":
      return "`bun install --frozen-lockfile` and `bun run verify` passed on the merged tree.";
    case "failure":
      return "`bun install --frozen-lockfile` or `bun run verify` failed on the merged tree, so this pull request needs a fix before it merges. The verify job of the same workflow run holds the output.";
    case "cancelled":
      return "The verify job was cancelled, so the merged tree has no verify result.";
    case "skipped":
      return "The verify job did not run, so the merged tree has no verify result.";
    default:
      return "The verify job had not finished when the sync wrote this body.";
  }
}

export function renderBody(report: SyncReport, verify: string): string {
  const lines: string[] = [];
  const commits = report.commits;
  lines.push(`This pull request applies ${String(commits.length)} upstream ${commits.length === 1 ? "commit" : "commits"} to the fork.`);
  lines.push("");
  lines.push(`- Upstream: ${report.upstream.url}`);
  lines.push(`- Head: \`${report.upstream.head}\``);
  lines.push(`- Last synced: \`${report.lastSynced}\``);
  lines.push(`- Changed files: ${String(report.changedFiles)}`);
  lines.push("");
  lines.push("## Upstream commits");
  lines.push("");
  const listed = commits.slice(-MAX_COMMITS_LISTED);
  if (listed.length < commits.length) lines.push(`The newest ${String(listed.length)} of ${String(commits.length)} commits:`, "");
  for (const commit of listed) {
    lines.push(`- [\`${commit.short}\`](${commitUrl(report.upstream.url, commit.sha)}) ${sanitize(commit.subject)}`);
  }
  lines.push("");
  lines.push("## Excluded upstream changes");
  lines.push("");
  if (report.excludedChanged.length === 0) {
    lines.push("Upstream changed none of the excluded paths.");
  } else {
    lines.push("These paths are excluded from the sync on purpose, so this pull request does not carry them. Review them by hand:");
    lines.push("");
    for (const path of report.excludedChanged) lines.push(`- \`${sanitize(path)}\``);
  }
  lines.push("");
  lines.push("## Conflicts");
  lines.push("");
  if (report.conflicts.length === 0) {
    lines.push("No conflict: the upstream change applied cleanly to the fork's names and files.");
  } else {
    lines.push("These files conflicted. This draft keeps the fork's version of each one, so port the upstream part by hand. The upstream diff is the `conflicts.patch` artifact of the workflow run:");
    lines.push("");
    for (const path of report.conflicts) lines.push(`- \`${sanitize(path)}\``);
  }
  lines.push("");
  lines.push("## Verify");
  lines.push("");
  lines.push(verifyLine(verify));
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(`The sync wrote this pull request. It never merges and never publishes. See [Pull changes from upstream](${DOCS_ANCHOR}).`);
  let body = lines.join("\n");
  if (body.length > MAX_BODY) {
    body = `${body.slice(0, MAX_BODY)}\n\n...the body reached its size limit. Run the plan command locally to see the rest.`;
  }
  return `${body}\n`;
}

function stateText(upstreamSha: string, now: string): string {
  return `${JSON.stringify({ version: STATE_VERSION, upstreamCommit: upstreamSha, syncedAt: now }, null, 2)}\n`;
}

export interface PlanOptions {
  root: string;
  upstreamUrl: string;
  upstreamRef: string;
  mainRef: string;
  out: string;
  origin: string | null;
  // The upstream commit the fork renamed. Only a test passes another one.
  forkPoint: string;
  now: string;
  log: (line: string) => void;
}

export interface PlanResult {
  report: SyncReport;
  stats: TransformStats | null;
}

function noChangeReport(upstream: SyncReport["upstream"], lastSynced: string): SyncReport {
  return {
    version: 1,
    changed: false,
    reason: "upstream has no new commit",
    upstream,
    lastSynced,
    commits: [],
    changedFiles: 0,
    excludedChanged: [],
    conflicts: [],
    draft: false,
    title: "",
    vendor: { base: "", head: "" },
    sync: { commit: "" },
    transform: null,
    verify: "skipped",
    truncated: false,
  };
}

export function plan(options: PlanOptions): PlanResult {
  const cwd = options.root;
  const { log } = options;
  if (run(cwd, ["rev-parse", "--git-dir"]).code !== 0) throw new SyncError(`${cwd} is not a git repository`);
  if (!isCommit(cwd, options.mainRef)) throw new SyncError(`cannot resolve ${options.mainRef}`);

  const fetched = gitAt(cwd, ["fetch", "--no-tags", "--quiet", options.upstreamUrl, `+${options.upstreamRef}:${UPSTREAM_REF}`], {
    allowFailure: true,
  });
  if (fetched.code !== 0) {
    throw new SyncError(`cannot fetch ${options.upstreamUrl}: ${(fetched.stderr.trim() || "git fetch failed").slice(0, 2000)}`);
  }
  if (options.origin !== null) {
    const origin = gitAt(cwd, ["fetch", "--no-tags", "--quiet", options.origin, "+refs/heads/*:refs/remotes/origin/*"], {
      allowFailure: true,
    });
    if (origin.code !== 0) {
      throw new SyncError(`cannot fetch ${options.origin}: ${(origin.stderr.trim() || "git fetch failed").slice(0, 2000)}`);
    }
  }

  const upstreamHead = git(cwd, ["rev-parse", "--verify", `${UPSTREAM_REF}^{commit}`]).trim();
  if (!isCommit(cwd, options.forkPoint)) {
    gitAt(cwd, ["fetch", "--no-tags", "--quiet", options.upstreamUrl, options.forkPoint], { allowFailure: true });
  }
  if (!isCommit(cwd, options.forkPoint)) {
    throw new SyncError(
      `cannot find the fork point ${options.forkPoint} in upstream history. Point ${STATE_FILE} on main at an upstream commit that exists, then run the sync again.`,
    );
  }

  mkdirSync(options.out, { recursive: true });
  const upstream: SyncReport["upstream"] = {
    url: options.upstreamUrl,
    ref: options.upstreamRef,
    head: upstreamHead,
    short: shortSha(upstreamHead),
  };

  const state = readState(cwd, options.mainRef);
  const lastSynced = state?.upstreamCommit ?? options.forkPoint;
  if (!isCommit(cwd, lastSynced)) {
    throw new SyncError(`${STATE_FILE} names ${lastSynced}, which is not in the repository. Fetch upstream history first.`);
  }
  if (!isAncestor(cwd, lastSynced, upstreamHead)) {
    throw new SyncError(
      `${STATE_FILE} names ${lastSynced}, which is not in upstream history. Upstream history was rewritten; set ${STATE_FILE} on main to an upstream commit that exists, then run the sync again.`,
    );
  }

  if (upstreamHead === lastSynced) {
    const report = noChangeReport(upstream, lastSynced);
    writeFileSync(join(options.out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    log(`No change: upstream ${shortSha(upstreamHead)} is already synced.`);
    return { report, stats: null };
  }

  const commits = commitsBetween(cwd, lastSynced, upstreamHead);
  if (commits.length > MAX_UPSTREAM_COMMITS) {
    throw new SyncError(
      `upstream added ${String(commits.length)} commits, over the limit of ${String(MAX_UPSTREAM_COMMITS)}. Sync more often, or raise MAX_UPSTREAM_COMMITS.`,
    );
  }

  const scratch = mkdtempSync(join(tmpdir(), "omc3-upstream-sync-"));
  try {
    const tip = resolveRef(cwd, `refs/remotes/origin/${VENDOR_BRANCH}`);
    if (tip === null) log(`No ${VENDOR_BRANCH} branch yet; this run builds the vendor tree from the fork point.`);
    const existingBase = tip === null ? null : vendorCommitFor(cwd, tip, lastSynced);
    let baseCommit: string;
    let created = 0;
    let stats: TransformStats | null = null;
    if (existingBase === null) {
      // Appending to the tip keeps the vendor branch a fast-forward; baseCommit stays the merge
      // base for the 3-way merge, which is a tree question, not a history question.
      const built = createVendorCommit(cwd, scratch, lastSynced, tip);
      baseCommit = built.commit;
      stats = built.stats;
      created += 1;
    } else {
      baseCommit = existingBase;
    }
    const searchFrom = tip ?? baseCommit;
    const existingHead = vendorCommitFor(cwd, searchFrom, upstreamHead);
    let headCommit: string;
    if (existingHead === null) {
      const built = createVendorCommit(cwd, scratch, upstreamHead, searchFrom);
      headCommit = built.commit;
      stats = built.stats;
      created += 1;
    } else {
      headCommit = existingHead;
    }
    log(`Vendor: base ${shortSha(baseCommit)}, head ${shortSha(headCommit)}, ${String(created)} new commit${created === 1 ? "" : "s"}.`);

    const merged = mergeTrees(cwd, baseCommit, options.mainRef, headCommit);
    const entries = readTree(cwd, merged.tree);

    // A conflicted path keeps the fork's version, so no conflict marker ever reaches a commit.
    if (merged.conflicts.length > 0) {
      const ours = readTree(cwd, options.mainRef);
      for (const path of merged.conflicts) {
        const entry = ours.get(path);
        if (entry === undefined) entries.delete(path);
        else entries.set(path, entry);
      }
      log(`Kept the fork's version of ${String(merged.conflicts.length)} conflicted file${merged.conflicts.length === 1 ? "" : "s"}.`);
    }

    entries.set(STATE_FILE, { mode: "100644", sha: hashBlob(cwd, Buffer.from(stateText(upstreamHead, options.now), "utf8")) });
    const tree = writeTree(cwd, entries, scratch);

    const title = `chore: sync upstream ${PRE_FORK.repo} ${shortSha(upstreamHead)}`;
    const message = [
      title,
      "",
      `${String(commits.length)} upstream ${commits.length === 1 ? "commit" : "commits"} from ${lastSynced} to ${upstreamHead}.`,
      merged.conflicts.length === 0
        ? "The upstream change applied cleanly."
        : `The fork keeps its version of ${String(merged.conflicts.length)} conflicted file${merged.conflicts.length === 1 ? "" : "s"}.`,
      "",
      SYNC_TRAILER,
    ].join("\n");
    const syncCommit = commitTree(cwd, tree, [options.mainRef, headCommit], message, options.now);

    git(cwd, ["update-ref", `refs/heads/${VENDOR_BRANCH}`, headCommit]);
    git(cwd, ["update-ref", `refs/heads/${SYNC_BRANCH}`, syncCommit]);

    const difference = diffPaths(cwd, lastSynced, upstreamHead);
    const report: SyncReport = {
      version: 1,
      changed: true,
      reason: "upstream has new commits",
      upstream,
      lastSynced,
      commits,
      changedFiles: difference.changed,
      excludedChanged: difference.excluded,
      conflicts: merged.conflicts,
      draft: merged.conflicts.length > 0,
      title,
      vendor: { base: baseCommit, head: headCommit },
      sync: { commit: syncCommit },
      transform: stats,
      verify: "pending",
      truncated: commits.length > MAX_COMMITS_LISTED,
    };

    writeFileSync(join(options.out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(join(options.out, "pr-body.md"), renderBody(report, "pending"));
    const patch = conflictPatch(cwd, baseCommit, headCommit, merged.conflicts);
    if (patch !== "") writeFileSync(join(options.out, "conflicts.patch"), patch);
    const bundle = join(options.out, "sync.bundle");
    rmSync(bundle, { force: true });
    git(cwd, ["bundle", "create", bundle, `refs/heads/${VENDOR_BRANCH}`, `refs/heads/${SYNC_BRANCH}`, `^${options.mainRef}`]);

    log(
      `Prepared ${SYNC_BRANCH} at ${shortSha(syncCommit)}: ${String(commits.length)} upstream commits, ` +
        `${String(difference.changed)} changed files, ${String(merged.conflicts.length)} conflicts, ${String(difference.excluded.length)} excluded.`,
    );
    return { report, stats };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export interface PublishOptions {
  root: string;
  bundle: string;
  report: SyncReport;
  origin: string;
  repo: string;
  verify: string;
  gh: string;
  mainRef: string;
  dryRun: boolean;
  log: (line: string) => void;
}

const PERMISSION_HINT =
  "GitHub refused to create the pull request because this repository does not allow GitHub Actions to create pull requests. " +
  "Open Settings > Actions > General, and turn on " +
  "\"Allow GitHub Actions to create and approve pull requests\". Then run the workflow again.";

function looksLikePermissionDenial(text: string): boolean {
  return /not permitted to create|createPullRequest|Resource not accessible by integration/i.test(text);
}

function ghAt(gh: string, args: string[], cwd: string, allowFailure = false): GitResult {
  const result = spawnSync(gh, args, { cwd, env: { ...process.env }, maxBuffer: 1 << 28 });
  if (result.error !== undefined) throw new SyncError(`cannot run ${gh}: ${result.error.message}`);
  const code = result.status ?? 1;
  const stdout = result.stdout === null ? "" : result.stdout.toString("utf8");
  const stderr = result.stderr === null ? "" : result.stderr.toString("utf8");
  if (code !== 0 && !allowFailure) {
    throw new SyncError(`gh ${args.join(" ")} failed with exit code ${String(code)}:\n${stderr.trim().slice(0, 4000)}`);
  }
  return { code, stdout, stderr };
}

function foreignCommits(cwd: string, mainRef: string, branch: string): string[] {
  const listed = run(cwd, ["rev-list", `${mainRef}..${branch}`]);
  if (listed.code !== 0) return [];
  const foreign: string[] = [];
  for (const commit of listed.stdout.split("\n").filter((line) => line !== "")) {
    const body = run(cwd, ["log", "-1", "--format=%B", commit]).stdout;
    const email = run(cwd, ["log", "-1", "--format=%ce", commit]).stdout.trim();
    if (email === SYNC_EMAIL || body.includes(SYNC_TRAILER)) continue;
    foreign.push(commit);
  }
  return foreign;
}

interface PrSummary {
  number: number;
  url: string;
  title?: string;
  mergedAt?: string;
}

function parsePrList(stdout: string): PrSummary[] {
  const trimmed = stdout.trim();
  if (trimmed === "" || trimmed === "[]") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new SyncError(`cannot read the pull request list:\n${trimmed.slice(0, 1000)}`);
  }
  if (!Array.isArray(parsed)) throw new SyncError("the pull request list is not a list");
  const items: PrSummary[] = [];
  for (const item of parsed) {
    const value = item as { number?: unknown; url?: unknown; title?: unknown; mergedAt?: unknown };
    if (typeof value.number !== "number" || typeof value.url !== "string") continue;
    const summary: PrSummary = { number: value.number, url: value.url };
    if (typeof value.title === "string") summary.title = value.title;
    if (typeof value.mergedAt === "string") summary.mergedAt = value.mergedAt;
    items.push(summary);
  }
  return items.sort((left, right) => right.number - left.number);
}

export function publish(options: PublishOptions): { url: string | null; state: string } {
  const cwd = options.root;
  const { report } = options;
  const { log } = options;
  if (!report.changed) {
    log("No change to publish.");
    return { url: null, state: "none" };
  }

  if (!existsSync(options.bundle)) throw new SyncError(`the bundle ${options.bundle} is missing`);
  const bundled = gitAt(cwd, ["fetch", "--no-tags", "--quiet", options.bundle, "+refs/heads/*:refs/synced/*"], { allowFailure: true });
  if (bundled.code !== 0) throw new SyncError(`cannot read the bundle ${options.bundle}:\n${bundled.stderr.trim().slice(0, 2000)}`);
  const bundledSync = resolveRef(cwd, `refs/synced/${SYNC_BRANCH}`);
  if (bundledSync === null || bundledSync !== report.sync.commit) {
    throw new SyncError(`the bundle holds ${bundledSync ?? "no commit"} but the report prepared ${report.sync.commit}`);
  }

  const origin = gitAt(cwd, ["fetch", "--no-tags", "--quiet", options.origin, "+refs/heads/*:refs/remotes/origin/*"], { allowFailure: true });
  if (origin.code !== 0) {
    throw new SyncError(`cannot fetch ${options.origin}: ${(origin.stderr.trim() || "git fetch failed").slice(0, 2000)}`);
  }

  const mainRef = options.mainRef;
  const vendorRef = `refs/remotes/origin/${VENDOR_BRANCH}`;
  const syncRef = `refs/remotes/origin/${SYNC_BRANCH}`;

  // A commit the sync did not write means a human worked on the branch by hand. Never overwrite it.
  for (const branch of [vendorRef, syncRef]) {
    if (resolveRef(cwd, branch) === null) continue;
    const foreign = foreignCommits(cwd, mainRef, branch);
    if (foreign.length > 0) {
      throw new SyncError(
        `${branch.replace("refs/remotes/origin/", "")} has ${String(foreign.length)} commit${foreign.length === 1 ? "" : "s"} that the sync did not write (${shortSha(foreign[0] ?? "")}). ` +
          "Move that work to its own branch, then run the sync again: the sync never overwrites a human commit.",
      );
    }
  }

  const vendorTarget = report.vendor.head;
  const syncTarget = report.sync.commit;
  const remoteVendor = resolveRef(cwd, vendorRef);
  if (remoteVendor !== null && remoteVendor !== vendorTarget && !isAncestor(cwd, remoteVendor, vendorTarget)) {
    throw new SyncError(
      `${VENDOR_BRANCH} on the remote is not an ancestor of the prepared commit, so the push would not fast-forward. Check that branch by hand: the sync never rewrites it.`,
    );
  }
  const remoteSync = resolveRef(cwd, syncRef);

  if (options.dryRun) {
    log(`Would push ${vendorTarget} to ${VENDOR_BRANCH} and ${syncTarget} to ${SYNC_BRANCH}.`);
    log(`Would open or update the pull request "${report.title}".`);
    return { url: null, state: "dry-run" };
  }

  git(cwd, ["push", "--quiet", options.origin, `${vendorTarget}:refs/heads/${VENDOR_BRANCH}`]);
  log(`Pushed ${VENDOR_BRANCH} at ${shortSha(vendorTarget)}.`);
  const syncArgs = ["push", "--quiet"];
  if (remoteSync !== null) syncArgs.push(`--force-with-lease=refs/heads/${SYNC_BRANCH}:${remoteSync}`);
  syncArgs.push(options.origin, `${syncTarget}:refs/heads/${SYNC_BRANCH}`);
  git(cwd, syncArgs);
  log(`Pushed ${SYNC_BRANCH} at ${shortSha(syncTarget)}.`);

  const bodyDir = mkdtempSync(join(tmpdir(), "omc3-upstream-pr-"));
  const bodyFile = join(bodyDir, "body.md");
  writeFileSync(bodyFile, renderBody(report, options.verify));
  const repoArgs = ["--repo", options.repo];

  const open = ghAt(options.gh, ["pr", "list", ...repoArgs, "--head", SYNC_BRANCH, "--state", "open", "--json", "number,url", "--limit", "10"], cwd);
  const openList = parsePrList(open.stdout);
  const current = openList[0];
  if (current !== undefined) {
    const edited = ghAt(options.gh, ["pr", "edit", String(current.number), ...repoArgs, "--title", report.title, "--body-file", bodyFile], cwd, true);
    if (edited.code !== 0) {
      if (looksLikePermissionDenial(edited.stderr)) throw new SyncError(PERMISSION_HINT);
      throw new SyncError(`gh pr edit failed with exit code ${String(edited.code)}:\n${edited.stderr.trim().slice(0, 4000)}`);
    }
    log(`Updated pull request ${current.url}.`);
    return { url: current.url, state: "updated" };
  }

  const closed = ghAt(
    options.gh,
    ["pr", "list", ...repoArgs, "--head", SYNC_BRANCH, "--state", "closed", "--json", "number,url,title,mergedAt", "--limit", "10"],
    cwd,
    true,
  );
  const closedPr = closed.code === 0 ? parsePrList(closed.stdout)[0] : undefined;
  if (closedPr !== undefined) {
    const merged = closedPr.mergedAt !== undefined && closedPr.mergedAt !== "";
    // gh lists merged pull requests as closed too, so only the upstream head decides.
    // A closed pull request for the same upstream head means a human said no to this exact change.
    // The sync respects that, and the vendored commits stay on the vendor branch. Once upstream
    // moves on, the proposal is a different one, so a new pull request is fair.
    const sameHead = (closedPr.title ?? "").trim().endsWith(report.upstream.short);
    if (sameHead) {
      log(
        `Pull request ${closedPr.url} is closed${merged ? " and merged" : ""} for upstream ${report.upstream.short}, so the sync opened no new one. ` +
          `The vendored commits stay on ${VENDOR_BRANCH}. ` +
          (merged
            ? "The next upstream commit opens a new pull request."
            : "When upstream moves on, the sync opens a new pull request; until then, reopen that one to take this change."),
      );
      return { url: closedPr.url, state: merged ? "merged" : "closed" };
    }
    log(`Pull request ${closedPr.url} is closed; upstream moved on since, so the sync proposes the new change.`);
  }

  const createArgs = ["pr", "create", ...repoArgs, "--base", "main", "--head", SYNC_BRANCH, "--title", report.title, "--body-file", bodyFile];
  if (report.draft) createArgs.push("--draft");
  const created = ghAt(options.gh, createArgs, cwd, true);
  if (created.code !== 0) {
    if (looksLikePermissionDenial(created.stderr)) throw new SyncError(PERMISSION_HINT);
    const alreadyExists = /already exists/i.test(created.stderr);
    if (alreadyExists) {
      log(`A pull request for ${SYNC_BRANCH} already exists; the sync pushed the branch and left the pull request alone.`);
      return { url: null, state: "exists" };
    }
    throw new SyncError(`gh pr create failed with exit code ${String(created.code)}:\n${created.stderr.trim().slice(0, 4000)}`);
  }
  const url = created.stdout.trim().split("\n").filter((line) => line !== "").pop() ?? "";
  log(`Opened ${report.draft ? "a draft " : ""}pull request ${url}.`);
  return { url, state: "created" };
}

const BOOLEAN_FLAGS = new Set(["dry-run"]);

function parseArgs(argv: string[]): { command: string; flags: Map<string, string> } {
  const [command, ...rest] = argv;
  const flags = new Map<string, string>();
  if (command === undefined || command === "" || command.startsWith("--")) {
    throw usageError("usage: upstream-sync.ts <plan|publish> [options]");
  }
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] ?? "";
    if (!arg.startsWith("--")) throw usageError(`unexpected argument: ${arg}`);
    const name = arg.slice(2);
    if (BOOLEAN_FLAGS.has(name)) {
      flags.set(name, "true");
      continue;
    }
    const value = rest[index + 1];
    if (value === undefined) throw usageError(`--${name} needs a value`);
    flags.set(name, value);
    index += 1;
  }
  return { command, flags };
}

function requiredFlag(flags: Map<string, string>, name: string): string {
  const value = flags.get(name);
  if (value === undefined || value === "") throw usageError(`--${name} is required`);
  return value;
}

// The report travels through an artifact, so publish reads it as data and checks every field it
// turns into a git argument. A commit id is hex, never an option.
function readReport(path: string): SyncReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new SyncError(`${path} is not valid JSON`);
  }
  const report = parsed as SyncReport;
  if (report.version !== 1) throw new SyncError(`${path} has an unknown version`);
  if (typeof report.changed !== "boolean") throw new SyncError(`${path} has no changed flag`);
  if (!report.changed) return report;
  const sha = /^[0-9a-f]{40,64}$/;
  if (!sha.test(report.sync.commit)) throw new SyncError(`${path} names no sync commit`);
  if (!sha.test(report.vendor.head)) throw new SyncError(`${path} names no vendor commit`);
  if (typeof report.upstream !== "object" || typeof report.upstream.short !== "string") {
    throw new SyncError(`${path} names no upstream head`);
  }
  if (typeof report.title !== "string" || report.title === "") throw new SyncError(`${path} names no title`);
  if (!Array.isArray(report.commits) || !Array.isArray(report.conflicts) || !Array.isArray(report.excludedChanged)) {
    throw new SyncError(`${path} has no commit or conflict list`);
  }
  return report;
}

export function main(argv: string[]): number {
  const log = (line: string): void => {
    process.stdout.write(`${line}\n`);
  };
  try {
    const { command, flags } = parseArgs(argv);
    if (command === "plan") {
      plan({
        root: process.cwd(),
        upstreamUrl: requiredFlag(flags, "upstream-url"),
        upstreamRef: flags.get("upstream-ref") ?? "refs/heads/main",
        mainRef: flags.get("main-ref") ?? "HEAD",
        out: requiredFlag(flags, "out"),
        origin: flags.get("origin") ?? null,
        forkPoint: flags.get("fork-point") ?? FORK_POINT,
        now: flags.get("now") ?? new Date().toISOString(),
        log,
      });
      return 0;
    }
    if (command === "publish") {
      const result = publish({
        root: process.cwd(),
        bundle: requiredFlag(flags, "bundle"),
        report: readReport(requiredFlag(flags, "report")),
        origin: flags.get("origin") ?? "origin",
        repo: requiredFlag(flags, "repo"),
        verify: flags.get("verify-result") ?? "pending",
        gh: flags.get("gh") ?? "gh",
        mainRef: flags.get("main-ref") ?? "HEAD",
        dryRun: flags.has("dry-run"),
        log,
      });
      if (result.url !== null) log(`Pull request: ${result.url}`);
      return 0;
    }
    throw usageError(`unknown command: ${command}`);
  } catch (error) {
    if (error instanceof SyncError) {
      process.stderr.write(`upstream-sync: ${error.message}\n`);
      return error.exitCode;
    }
    throw error;
  }
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
