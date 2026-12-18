// What every codemod gets: the repository after the layout move (or as it is
// when no layout ran), where the kit's modules go, and a change set to fill.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, ts } from "../core/ast";
import { ModuleGraph } from "../core/graph";
import { Repo } from "../core/repo";
import { type KitState, projectPaths, readState } from "../core/state";
import { readTemplate } from "../templates";

export type Change = { path: string; before: string | null; after: string | null; note?: string };

export type CodemodOptions = { dryRun?: boolean; dropBasePath?: string };

export class CodemodContext {
  readonly repo: Repo;
  readonly state: KitState | null;
  readonly srcDir: string;
  readonly importPrefix: string;
  readonly apiDir: string;
  readonly apiPrefix: string;
  /** Pending file contents, by path; null deletes. */
  readonly pending = new Map<string, string | null>();
  readonly notes: string[] = [];
  private graphCache?: ModuleGraph;

  constructor(readonly root: string, readonly options: CodemodOptions) {
    this.repo = new Repo(root);
    this.state = readState(root);
    if (this.state) this.repo.aliasOverride = this.state.newAliases;
    const paths = projectPaths(root, this.state, this.repo.aliases());
    this.srcDir = paths.srcDir;
    this.importPrefix = paths.importPrefix;
    this.apiDir = paths.apiDir;
    this.apiPrefix = paths.apiPrefix;
  }

  /** Source files the codemods transform: the project's, or the whole repository's. */
  sourceFiles(): string[] {
    const files = this.repo.sourceFiles();
    if (this.state) return files.filter((f) => f.startsWith(`${this.state?.srcDir}/`));
    return files.filter((f) => !/^(tests?|e2e|scripts|migration)\//.test(f));
  }

  /** The app directory: `<src>/app` after a layout, else `app` or `src/app`. */
  appDir(): string | null {
    if (this.state) return `${this.state.srcDir}/app`;
    return this.repo.appDir();
  }

  graph(): ModuleGraph {
    if (!this.graphCache) this.graphCache = new ModuleGraph(this.repo);
    return this.graphCache;
  }

  read(path: string): string {
    const p = this.pending.get(path);
    if (p !== undefined && p !== null) return p;
    return this.repo.read(path);
  }

  exists(path: string): boolean {
    if (this.pending.has(path)) return this.pending.get(path) !== null;
    return existsSync(join(this.root, path));
  }

  parse(path: string): ts.SourceFile {
    return parse(path, this.read(path));
  }

  write(path: string, text: string) {
    if (!this.exists(path) || text !== this.read(path)) this.pending.set(path, text);
  }

  create(path: string, text: string) {
    if (!this.exists(path)) this.pending.set(path, text);
  }

  delete(path: string) {
    this.pending.set(path, null);
  }

  note(message: string) {
    this.notes.push(message);
  }

  /** Path of a kit module inside the project, e.g. `lib/http/fetch-handler.ts`. */
  modulePath(rel: string): string {
    return this.srcDir ? `${this.srcDir}/${rel}` : rel;
  }

  /** How project code imports a kit module, e.g. `@/lib/http/fetch-handler`. */
  moduleImport(rel: string): string {
    return `${this.importPrefix}${rel.replace(/\.(t|j)sx?$/, "")}`;
  }

  /** A kit template with its imports pointed at the project's alias. */
  templateText(template: string, vars: Record<string, string> = {}): string {
    let text = readTemplate(template).replace(/@\/(lib|server)\//g, `${this.importPrefix}$1/`);
    text = text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m);
    return text;
  }

  /** Writes a kit template into the project (path relative to src) unless the file exists. */
  ensureTemplate(template: string, rel: string, vars: Record<string, string> = {}) {
    this.create(this.modulePath(rel), this.templateText(template, vars));
  }

  /** Writes a kit template at a repository path unless the file exists. */
  ensureTemplateAt(template: string, path: string, vars: Record<string, string> = {}) {
    this.create(path, this.templateText(template, vars));
  }

  original(path: string): string | null {
    return existsSync(join(this.root, path)) ? readFileSync(join(this.root, path), "utf8") : null;
  }
}
