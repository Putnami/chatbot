// The module graph of the app: which modules import which, and which modules
// end up in the client bundle (reachable from a "use client" module).
import { directives, imports, parse, ts } from "./ast";
import type { Repo } from "./repo";

export type ModuleInfo = {
  path: string;
  sf: ts.SourceFile;
  directives: string[];
  /** Resolved repository files this module imports (type-only imports excluded). */
  deps: string[];
};

export class ModuleGraph {
  readonly modules = new Map<string, ModuleInfo>();
  private importers?: Map<string, string[]>;
  private clientSet?: Set<string>;

  constructor(readonly repo: Repo) {
    for (const path of repo.sourceFiles()) {
      let sf: ts.SourceFile;
      try {
        sf = parse(path, repo.read(path));
      } catch {
        continue;
      }
      const deps: string[] = [];
      for (const imp of imports(sf)) {
        if (imp.typeOnly) continue;
        if (imp.named.length > 0 && imp.named.every((n) => n.typeOnly) && !imp.defaultName) continue;
        const target = repo.resolveImport(path, imp.specifier);
        if (target) deps.push(target);
      }
      this.modules.set(path, { path, sf, directives: directives(sf), deps });
    }
  }

  get(path: string): ModuleInfo | undefined {
    return this.modules.get(path);
  }

  importersOf(path: string): string[] {
    if (!this.importers) {
      this.importers = new Map();
      for (const mod of this.modules.values()) {
        for (const dep of mod.deps) {
          const list = this.importers.get(dep) ?? [];
          list.push(mod.path);
          this.importers.set(dep, list);
        }
      }
    }
    return this.importers.get(path) ?? [];
  }

  /**
   * Modules in the client bundle: every "use client" module and what it
   * imports, transitively. A "use server" module is a boundary: the client
   * gets a reference to it, not its code.
   */
  clientModules(): Set<string> {
    if (this.clientSet) return this.clientSet;
    const out = new Set<string>();
    const stack = [...this.modules.values()].filter((m) => m.directives.includes("use client")).map((m) => m.path);
    while (stack.length) {
      const path = stack.pop() as string;
      if (out.has(path)) continue;
      const mod = this.modules.get(path);
      if (!mod || mod.directives.includes("use server")) continue;
      out.add(path);
      stack.push(...mod.deps);
    }
    this.clientSet = out;
    return out;
  }
}
