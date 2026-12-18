// Command dispatch. Each command takes the repository path first and is
// read-only unless it says otherwise (`--dry-run` prints the diff instead).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type Args = { positional: string[]; flags: Record<string, string | boolean> };

export function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a.startsWith("--")) {
      const [key, value] = a.slice(2).split("=", 2) as [string, string | undefined];
      if (value !== undefined) flags[key] = value;
      else if (argv[i + 1] !== undefined && !(argv[i + 1] as string).startsWith("--") && VALUE_FLAGS.has(key)) flags[key] = argv[++i] as string;
      else flags[key] = true;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

const VALUE_FLAGS = new Set(["json", "out", "json", "md", "project", "apps-dir", "title", "drop-base-path", "only", "oracle", "reference", "kit-tree", "manifest", "report"]);

const HELP = `next-to-putnami: migrate a Next.js App Router app to Putnami TypeScript

Usage: bun bin/kit.ts <command> <repository> [options]

Commands
  inventory <repo> [--json <file>] [--md <file>] [--title <t>]
      Read-only. Writes the migration plan as JSON and Markdown (stdout when no file).
  freeze-deps <repo> [--dry-run]
      Pins the direct dependencies to the versions of the lockfile and writes
      root package.json "overrides" for every transitive package resolved to a
      single version. Prints what it could not pin.
  layout <repo> --project <name> [--apps-dir apps] [--drop-next-files] [--dry-run]
      Moves the app into apps/<name>/ (route handlers to src/api/), splits the
      manifests, writes the project tsconfig, and records the moves in
      .next-to-putnami.json for the codemods.
  codemods <repo> [name...] [--dry-run] [--drop-base-path NAME]
      Runs the named codemods (all when none), in order. --list lists them.
  generate <session-gate|server-actions|compat> <repo> [--dry-run]
      Writes the per-app modules from the templates.
  measure <repo> --oracle <rev> --reference <rev> --kit-tree <dir> [--md <file>]
      Compares a kit run with a reference migration, file by file.
`;

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const args = parseArgs(rest);
  switch (command) {
    case "inventory": {
      const repoPath = need(args.positional[0], "repository path");
      const { inventory } = await import("./inventory/scan");
      const { renderMarkdown } = await import("./inventory/render");
      const plan = inventory(resolve(repoPath));
      plan.repository = typeof args.flags.title === "string" ? args.flags.title : repoPath;
      const md = renderMarkdown(plan, typeof args.flags.title === "string" ? `Migration plan: ${args.flags.title}` : "Migration plan");
      if (typeof args.flags.json === "string") write(args.flags.json, `${JSON.stringify(plan, null, 2)}\n`);
      if (typeof args.flags.md === "string") write(args.flags.md, md);
      if (!args.flags.json && !args.flags.md) console.log(md);
      else console.log(`plan: ${plan.findings.length} constructs, ${plan.unknown.length} not covered, estimate ${plan.estimate.totalMinutes} min`);
      return 0;
    }
    case "freeze-deps": {
      const repoPath = need(args.positional[0], "repository path");
      const { freezeDeps } = await import("./freeze/freeze");
      const report = freezeDeps(resolve(repoPath), { dryRun: Boolean(args.flags["dry-run"]) });
      console.log(report.text);
      return 0;
    }
    case "layout": {
      const repoPath = need(args.positional[0], "repository path");
      const { layout } = await import("./layout/layout");
      const result = layout(resolve(repoPath), {
        project: need(args.flags.project as string, "--project <name>"),
        appsDir: typeof args.flags["apps-dir"] === "string" ? args.flags["apps-dir"] : "apps",
        dryRun: Boolean(args.flags["dry-run"]),
        dropNextFiles: Boolean(args.flags["drop-next-files"]),
      });
      console.log(result.text);
      return 0;
    }
    case "codemods": {
      const { CODEMODS, runCodemods } = await import("./codemods/index");
      if (args.flags.list) {
        for (const c of CODEMODS) console.log(`${c.name.padEnd(22)} ${c.entries.join(", ").padEnd(10)} ${c.description}`);
        return 0;
      }
      const repoPath = need(args.positional[0], "repository path");
      const names = args.positional.slice(1);
      const result = runCodemods(resolve(repoPath), names, {
        dryRun: Boolean(args.flags["dry-run"]),
        dropBasePath: typeof args.flags["drop-base-path"] === "string" ? args.flags["drop-base-path"] : undefined,
      });
      console.log(result.text);
      return result.ok ? 0 : 1;
    }
    case "generate": {
      const what = need(args.positional[0], "what to generate");
      const repoPath = need(args.positional[1], "repository path");
      const { generate } = await import("./generate/index");
      const result = generate(what, resolve(repoPath), { dryRun: Boolean(args.flags["dry-run"]) });
      console.log(result.text);
      return 0;
    }
    case "measure": {
      const repoPath = need(args.positional[0], "repository path");
      const { measure } = await import("./measure/measure");
      const result = measure(resolve(repoPath), {
        oracle: need(args.flags.oracle as string, "--oracle"),
        reference: need(args.flags.reference as string, "--reference"),
        kitTree: resolve(need(args.flags["kit-tree"] as string, "--kit-tree")),
      });
      if (typeof args.flags.md === "string") write(args.flags.md, result.markdown);
      if (typeof args.flags.json === "string") write(args.flags.json, `${JSON.stringify(result.rows, null, 2)}\n`);
      console.log(result.summary);
      return 0;
    }
    case undefined:
    case "help":
    case "--help":
      console.log(HELP);
      return 0;
    default:
      console.error(`unknown command: ${command}\n\n${HELP}`);
      return 2;
  }
}

function need<T>(value: T | undefined | boolean, what: string): T {
  if (value === undefined || value === true || value === false || value === "") {
    throw new Error(`missing ${what}`);
  }
  return value as T;
}

function write(path: string, text: string) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, text);
}
