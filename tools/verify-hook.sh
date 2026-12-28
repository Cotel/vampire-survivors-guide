#!/usr/bin/env bash
# Proves that the pre-commit hook blocks known violations and formats the rest.
# Works in a throwaway worktree, so it never touches the current one.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
sandbox=$(mktemp -d)
trap 'cd "$root"; git -C "$root" worktree remove --force "$sandbox/repo" >/dev/null 2>&1 || true; rm -rf "$sandbox"' EXIT

git -C "$root" worktree add --quiet --detach "$sandbox/repo" HEAD
ln -s "$root/node_modules" "$sandbox/repo/node_modules"
for package in apps/guide packages/*/; do
  ln -s "$root/$package/node_modules" "$sandbox/repo/$package/node_modules"
done
cd "$sandbox/repo"
mkdir -p packages/planner/src

hook() { pnpm exec lefthook run pre-commit --no-tty --colors off 2>&1; }

cat > packages/planner/src/violation.ts <<'TS'
import { Effect } from "effect";
import { useState } from "react";
export * from "../../../apps/guide/src/server/index.ts";

export const broken: number = "not a number";
export const first = (x: number) => x + Math.random();
export const program = Effect.gen(function* () {
  Effect.log("never runs");
  yield* Effect.void;
});
export const state = useState;
export const notify = () => fetch("/notify");
TS
mkdir packages/planner/src/Wrong
printf 'export const answer = 42;\n' > packages/planner/src/Wrong/misplaced.test.ts
git add packages/planner/src

if output=$(hook); then
  echo "$output"
  echo "FALLO: el hook aceptó una infracción conocida"
  exit 1
fi

for expected in \
  "effecttsgo(floating-effect)" \
  "effect(spell-out-application-names)" \
  "guide(boundaries)" \
  "Folder names are lowercase" \
  "Tests live in test/" \
  "no-restricted-imports" \
  "no-restricted-globals" \
  "no-restricted-properties" \
  "TS2322"; do
  if ! grep -qF "$expected" <<<"$output"; then
    echo "$output"
    echo "FALLO: el hook no informó de $expected"
    exit 1
  fi
  echo "bloquea: $expected"
done

git rm -rqf packages/planner/src/violation.ts packages/planner/src/Wrong
printf 'export const answer   =   42\n' > packages/planner/src/unformatted.ts
git add packages/planner/src/unformatted.ts

if ! output=$(hook); then
  echo "$output"
  echo "FALLO: el hook rechazó código correcto"
  exit 1
fi

if [ "$(git show :packages/planner/src/unformatted.ts)" != "export const answer = 42;" ]; then
  echo "FALLO: el hook no dejó el archivo formateado en el índice"
  exit 1
fi
echo "acepta código correcto y lo formatea"
