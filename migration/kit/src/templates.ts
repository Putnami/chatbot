// The templates under templates/, with `{{name}}` placeholders.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const TEMPLATE_DIR = join(import.meta.dir, "..", "templates");

/** The Putnami version every template was checked against. */
export const CHECKED_AGAINST = "@putnami/application 0.7.1, @putnami/web 0.7.1, @putnami/storage 0.7.1, Bun 1.4.5";

export function readTemplate(name: string): string {
  return readFileSync(join(TEMPLATE_DIR, name), "utf8");
}

export function renderTemplate(name: string, vars: Record<string, string>): string {
  return readTemplate(name).replace(/\{\{(\w+)\}\}/g, (m, key: string) => {
    if (!(key in vars)) throw new Error(`template ${name}: no value for {{${key}}}`);
    return vars[key] as string;
  });
}
