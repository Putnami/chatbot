# Next.js to Putnami migration kit

A kit an agent uses to migrate a Next.js App Router app to Putnami
TypeScript, extracted from the manual migration of this repository
(phase A, `migration/MAPPING.md` and `migration/FRICTIONS.md`). It knows no
particular app: the chatbot appears only in `examples/`.

| Part | Where |
|---|---|
| Inventory (read-only plan, JSON and Markdown) | `src/inventory/`, command `inventory` |
| Dependency freeze from pnpm, npm, yarn or bun lockfiles | `src/freeze/`, command `freeze-deps` |
| Layout into a Putnami workspace project | `src/layout/`, command `layout` |
| Codemods (TypeScript AST, idempotent, dry run) | `src/codemods/`, command `codemods` |
| Generators (session gate, migrations plugin) | `src/generate/`, command `generate` |
| Templates of the modules written once per app | `templates/` ([README](templates/README.md)) |
| The agent skill and its references | `skills/migrate-from-next/` |
| Reproduction measure against a reference migration | `src/measure/`, command `measure` |

## Use

```bash
cd migration/kit && bun install          # typescript, diff
bun bin/kit.ts --help
bun bin/kit.ts inventory ../../path/to/next-app --md plan.md
```

The order of work, and when to run each command, is in
[`skills/migrate-from-next/SKILL.md`](skills/migrate-from-next/SKILL.md).
To install the skill in a Putnami workspace, copy
`skills/migrate-from-next/` under `.agents/skills/` (and `.claude/skills/`).

## Tests

```bash
bun test test/                             # inventory, freeze, layout, codemods, generators
bun scripts/check-templates.ts <project>   # templates against an installed Putnami project
examples/reproduce-chatbot.sh <scratch>    # the kit on this repository's oracle, measured
```

`test/fixtures/` holds small apps of the kit's own, not copies of the
chatbot.

## Records

[`REPORT.md`](REPORT.md) (coverage, reproduction, generality, timeline) and
[`FRICTIONS.md`](FRICTIONS.md).
