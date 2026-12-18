import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { freezeDeps } from "../src/freeze/freeze";
import { splitPnpmKey } from "../src/freeze/lockfiles";
import { copyFixture, readJson, readText } from "./helpers";

describe("freeze-deps", () => {
  test("pnpm: pins direct dependencies, overrides single versions, reports multi-version packages", () => {
    const dir = copyFixture("basic");
    const before = readText(join(dir, "package.json"));
    const r = freezeDeps(dir);
    const pkg = readJson(join(dir, "package.json"));
    expect(pkg.dependencies.react).toBe("19.0.0");
    expect(pkg.dependencies.next).toBe("15.0.0");
    expect(pkg.dependencies["@vercel/analytics"]).toBe("1.3.1");
    expect(pkg.devDependencies.typescript).toBe("5.6.3");
    expect(pkg.overrides.scheduler).toBe("0.25.0");
    expect(pkg.overrides.postcss).toBeUndefined();
    expect(r.notPinned.find((n) => n.name === "postcss")?.reason).toContain("2 versions");
    expect(r.text).toContain("remove node_modules");
    // idempotent
    const again = freezeDeps(dir);
    expect(again.after).toBe(readText(join(dir, "package.json")));
    expect(again.pinnedDirect).toEqual([]);
    expect(before).not.toBe(again.after);
  });

  test("dry run changes nothing and prints the diff", () => {
    const dir = copyFixture("basic");
    const before = readText(join(dir, "package.json"));
    const r = freezeDeps(dir, { dryRun: true });
    expect(readText(join(dir, "package.json"))).toBe(before);
    expect(r.text).toContain('-    "react": "^19.0.0"');
    expect(r.text).toContain('+    "react": "19.0.0"');
  });

  test("npm lockfile v3: nested versions are not overridden, links are local", () => {
    const dir = copyFixture("src-layout");
    const r = freezeDeps(dir, { dryRun: true });
    const pkg = JSON.parse(r.after);
    expect(pkg.dependencies["@clerk/nextjs"]).toBe("5.7.5");
    expect(pkg.overrides["loose-envify"]).toBe("1.4.0");
    expect(pkg.overrides["js-tokens"]).toBeUndefined();
    expect(pkg.overrides.linked).toBeUndefined();
  });

  test("yarn classic: descriptors with alternatives, npm aliases", () => {
    const r = freezeDeps(copyFixture("locks/yarn1"), { dryRun: true });
    const pkg = JSON.parse(r.after);
    expect(pkg.dependencies.react).toBe("18.3.1");
    expect(pkg.dependencies["left-pad"]).toBe("npm:pad-left@1.0.2");
    expect(pkg.devDependencies.typescript).toBe("5.4.5");
    expect(pkg.overrides["loose-envify"]).toBe("1.4.0");
    expect(pkg.overrides["js-tokens"]).toBeUndefined();
  });

  test("yarn berry: workspace packages stay local", () => {
    const r = freezeDeps(copyFixture("locks/berry"), { dryRun: true });
    const pkg = JSON.parse(r.after);
    expect(pkg.dependencies.react).toBe("18.3.1");
    expect(pkg.dependencies["local-lib"]).toBe("workspace:*");
    expect(r.notPinned.some((n) => n.name === "local-lib")).toBe(true);
  });

  test("bun.lock: nested keys count as other versions", () => {
    const r = freezeDeps(copyFixture("locks/bun"), { dryRun: true });
    const pkg = JSON.parse(r.after);
    expect(pkg.dependencies.react).toBe("18.3.1");
    expect(pkg.devDependencies.typescript).toBe("5.6.3");
    expect(pkg.overrides["loose-envify"]).toBe("1.4.0");
    expect(pkg.overrides["js-tokens"]).toBeUndefined();
  });

  test("pnpm keys of every lockfile version", () => {
    expect(splitPnpmKey("react-dom@19.0.0(react@19.0.0)")).toEqual(["react-dom", "19.0.0"]);
    expect(splitPnpmKey("/@types/node@20.1.0")).toEqual(["@types/node", "20.1.0"]);
    expect(splitPnpmKey("/@babel/core/7.22.0_supports-color@5")).toEqual(["@babel/core", "7.22.0"]);
  });
});
