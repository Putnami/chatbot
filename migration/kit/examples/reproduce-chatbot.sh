#!/usr/bin/env bash
# Replays the kit on the oracle commit of this repository in a scratch
# worktree, then measures how much of phase A's diff it reproduces.
# Usage: examples/reproduce-chatbot.sh <scratch-dir>
# Needs the phase A branch fetched, and the workspace installed at the
# repository root (for the Biome binary and the app's lint presets).
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(git -C "$KIT" rev-parse --show-toplevel)"
SCRATCH="${1:?scratch directory}"
TREE="$SCRATCH/kit-run"
ORACLE=73550dd
REFERENCE="${REFERENCE:-origin/work/adoring-thompson-4y8k45-phase-a}"

git -C "$REPO" worktree remove --force "$TREE" 2>/dev/null || true
git -C "$REPO" worktree add --detach "$TREE" "$ORACLE" >/dev/null
kit() { bun "$KIT/bin/kit.ts" "$@"; }

kit inventory "$TREE" --json "$SCRATCH/plan.json" --md "$SCRATCH/plan.md"
kit freeze-deps "$TREE" > "$SCRATCH/freeze.txt"
# F6: the first sync of `putnami init` fails in a repository without a project; the files it needs are written
(cd "$TREE" && putnami init --extension typescript > "$SCRATCH/init.txt" 2>&1 || true)
kit layout "$TREE" --project chatbot --drop-next-files > "$SCRATCH/layout.txt"
kit codemods "$TREE" --drop-base-path NEXT_PUBLIC_BASE_PATH > "$SCRATCH/codemods.txt"
kit generate session-gate "$TREE" > "$SCRATCH/generate.txt"
kit generate migrations "$TREE" >> "$SCRATCH/generate.txt"
kit measure "$REPO" --oracle "$ORACLE" --reference "$REFERENCE" --kit-tree "$TREE" --md "$SCRATCH/measure-raw.md" --json "$SCRATCH/measure-raw.json"

# The skill's next step: the project's formatter, with the layout's biome.json
ln -sfn "$REPO/node_modules" "$TREE/node_modules"
(cd "$TREE" && ./node_modules/.bin/biome check --write "apps/chatbot/src" > "$SCRATCH/biome.txt" 2>&1 || true)
rm "$TREE/node_modules"
kit measure "$REPO" --oracle "$ORACLE" --reference "$REFERENCE" --kit-tree "$TREE" --md "$SCRATCH/measure.md" --json "$SCRATCH/measure.json"
