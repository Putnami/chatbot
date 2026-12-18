import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const fixture = (name: string) => join(import.meta.dir, "fixtures", name);

/** A writable copy of a fixture. */
export function copyFixture(name: string): string {
  const dir = mkdtempSync(join(process.env.KIT_TMP ?? tmpdir(), `kit-${name.replace(/\//g, "-")}-`));
  cpSync(fixture(name), dir, { recursive: true });
  return dir;
}

export const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));
export const readText = (path: string) => readFileSync(path, "utf8");
