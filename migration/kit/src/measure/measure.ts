// measure: how much of a reference migration (phase A) a kit run reproduces.
// For every file the reference moved, adapted, added or deleted (from the
// oracle commit), the kit's file at the same path is compared with the
// reference's: identical, close (and how), partial, or not handled. The
// reproduced share counts lines: of the lines the reference changed in a
// file, those the kit's version no longer differs on.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { diffArrays } from "diff";

export type Row = {
  path: string;
  from: string | null;
  fate: "moved" | "moved+adapted" | "adapted" | "added" | "deleted";
  /** Lines the reference changed (added + removed), against the oracle file. */
  changed: number;
  /** Lines the kit's file still differs on from the reference's. */
  remaining: number;
  verdict: "identical" | "close" | "partial" | "not handled";
  how: string;
};

const EXCLUDE = [/^tests\//, /^migration\//, /(^|\/)(pnpm-lock\.yaml|bun\.lock|package-lock\.json|yarn\.lock|putnami\.lock\.json)$/, /(^|\/)schema\//, /(^|\/)infra\//, /(^|\/)(AGENTS|CLAUDE)\.md$/, /^apps\/[^/]+\/README\.md$/, /^\.gitattributes$/, /^\.npmrc$/, /^playwright\.config\.ts$/];

function git(repo: string, args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", maxBuffer: 1 << 28 });
}

function show(repo: string, rev: string, path: string): string | null {
  try {
    return git(repo, ["show", `${rev}:${path}`]);
  } catch {
    return null;
  }
}

function lines(text: string | null): string[] {
  if (text === null || text === "") return [];
  return text.replace(/\n$/, "").split("\n");
}

export function lineDelta(a: string | null, b: string | null): number {
  let n = 0;
  for (const part of diffArrays(lines(a), lines(b))) if (part.added || part.removed) n += part.count ?? part.value.length;
  return n;
}

function describe(kit: string, ref: string): string {
  const squash = (s: string) => s.replace(/\s+/g, "").replace(/[;,]/g, "").replace(/'/g, '"');
  if (squash(kit) === squash(ref)) return "formatting only";
  const sorted = (s: string) => lines(s).map((l) => l.trim()).filter(Boolean).sort().join("\n");
  if (sorted(kit) === sorted(ref)) return "same lines, other order (imports)";
  return "";
}

export function measure(repo: string, opts: { oracle: string; reference: string; kitTree: string }) {
  const status = git(repo, ["diff", "-M50%", "--name-status", opts.oracle, opts.reference]).trim().split("\n");
  const rows: Row[] = [];
  for (const line of status) {
    const [code, a, b] = line.split("\t") as [string, string, string | undefined];
    const path = b ?? a;
    const from = code.startsWith("A") ? null : a;
    if (EXCLUDE.some((re) => re.test(path)) && (!from || EXCLUDE.some((re) => re.test(from)))) continue;
    const fate: Row["fate"] = code.startsWith("D")
      ? "deleted"
      : code.startsWith("A")
        ? "added"
        : code === "R100"
          ? "moved"
          : code.startsWith("R")
            ? "moved+adapted"
            : "adapted";
    const before = from ? show(repo, opts.oracle, from) : null;
    const after = fate === "deleted" ? null : show(repo, opts.reference, path);
    const changed = lineDelta(before, after);
    const kitPath = join(opts.kitTree, fate === "deleted" ? (from as string) : path);
    const kit = existsSync(kitPath) ? readFileSync(kitPath, "utf8") : null;
    let remaining: number;
    let verdict: Row["verdict"];
    let how = "";
    if (fate === "deleted") {
      remaining = kit === null ? 0 : changed;
      verdict = kit === null ? "identical" : "not handled";
      how = kit === null ? "deleted" : "kept";
    } else if (kit === null) {
      remaining = changed;
      verdict = "not handled";
      how = "absent";
    } else {
      remaining = Math.min(changed, lineDelta(kit, after));
      if (kit === after) {
        verdict = "identical";
      } else {
        how = describe(kit, after as string);
        const rest = lineDelta(kit, after);
        if (how) verdict = "close";
        else if (changed > 0 && rest >= changed) verdict = "not handled";
        else if (changed > 0 && rest <= Math.max(2, changed * 0.25)) verdict = "close";
        else verdict = "partial";
        if (!how) how = `${rest} line(s) differ`;
      }
    }
    rows.push({ path, from, fate, changed, remaining, verdict, how });
  }
  const totalChanged = rows.reduce((s, r) => s + r.changed, 0);
  const totalRemaining = rows.reduce((s, r) => s + r.remaining, 0);
  const reproduced = totalChanged - totalRemaining;
  const byVerdict = (v: Row["verdict"]) => rows.filter((r) => r.verdict === v);
  const share = totalChanged ? (100 * reproduced) / totalChanged : 0;

  const md: string[] = [];
  md.push(`| Verdict | Files | Lines changed by the reference | Lines the kit reproduces |`);
  md.push(`|---|---|---|---|`);
  for (const v of ["identical", "close", "partial", "not handled"] as const) {
    const list = byVerdict(v);
    const c = list.reduce((s, r) => s + r.changed, 0);
    const rem = list.reduce((s, r) => s + r.remaining, 0);
    md.push(`| ${v} | ${list.length} | ${c} | ${c - rem} |`);
  }
  md.push(`| **all** | **${rows.length}** | **${totalChanged}** | **${reproduced} (${share.toFixed(1)}%)** |`);
  md.push("");
  md.push(`| File | Reference | Lines changed | Kit | Lines left | How |`);
  md.push(`|---|---|---|---|---|---|`);
  for (const r of [...rows].sort((x, y) => x.verdict.localeCompare(y.verdict) || y.changed - x.changed || x.path.localeCompare(y.path))) {
    if (r.fate === "moved" && r.verdict === "identical") continue;
    md.push(`| \`${r.path}\`${r.from && r.from !== r.path ? ` (from \`${r.from}\`)` : ""} | ${r.fate} | ${r.changed} | ${r.verdict} | ${r.remaining} | ${r.how} |`);
  }
  const movedIdentical = rows.filter((r) => r.fate === "moved" && r.verdict === "identical").length;
  const movedTotal = rows.filter((r) => r.fate === "moved").length;
  md.push("");
  md.push(`Files the reference moved unchanged: ${movedTotal}; the kit put ${movedIdentical} of them at the same path with the same content (not listed above).`);
  const summary = `measure: ${rows.length} files; reference changed ${totalChanged} lines; the kit reproduces ${reproduced} (${share.toFixed(1)}%). identical ${byVerdict("identical").length}, close ${byVerdict("close").length}, partial ${byVerdict("partial").length}, not handled ${byVerdict("not handled").length}`;
  return { rows, markdown: `${md.join("\n")}\n`, summary, share, totalChanged, reproduced };
}
