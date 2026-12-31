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

# oxlint picks its format from who runs it, and GitHub's leaves out the message of
# each rule. The one for agents has it all in one line, here and in CI.
hook() { AI_AGENT=1 pnpm exec lefthook run pre-commit --no-tty --colors off 2>&1; }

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

# The UI layers and the limits of each package. `probe` is a feature no
# configuration mentions, and `#shortcut` an alias added after the fence.
sed -i 's|"#ui/\*": |"#shortcut": "./src/ui/features/import/stores/import.ts",\n    &|' apps/guide/package.json
import="features/import/stores/import.ts"
between="A feature must not import another one"
upwards="A feature must not import app"
shared="Shared UI code must not import features or app"
unknown="with a plain string, or \`import type\`"
fenced="La interfaz llega al servidor solo por la Api"
planning="El cliente del planner solo conoce el catálogo y el motor"
account="La cuenta la comparten servidor e interfaz"
catalog="El catálogo es Effect Schema puro"
engine="El motor es TypeScript puro: solo catálogo y effect"
progress="El dominio no sabe dónde se aloja ni quién lo muestra"
alias="Use the public alias to cross a module boundary"
kebab="Files and folders of the UI are named in kebab-case"

# What it proves | file | code | what the lint must say
cases=$(cat <<CASES
una feature importa otra|apps/guide/src/ui/features/probe/api/direct.ts|export const run = Import.update; import * as Import from "#ui/$import";|$between
con ruta relativa|apps/guide/src/ui/features/probe/api/relative.ts|export const run = Import.update; import * as Import from "../../import/stores/import.ts";|$between
con un alias nuevo|apps/guide/src/ui/features/probe/api/alias.ts|export const run = Import.update; import * as Import from "#shortcut";|$between
con una reexportación|apps/guide/src/ui/features/probe/api/reexport.ts|export { update } from "#ui/$import";|$between
con export *|apps/guide/src/ui/features/probe/api/reexport-all.ts|export * from "#ui/$import";|$between
con import()|apps/guide/src/ui/features/probe/api/lazy.ts|export const load = async () => await import("#ui/$import");|$between
con import() y plantilla|apps/guide/src/ui/features/probe/api/template.ts|export const load = async () => await import(\`#ui/$import\`);|$unknown
con el tipo import()|apps/guide/src/ui/features/probe/api/type.ts|export type Update = import("#ui/$import").Update;|$unknown
con import() de una ruta calculada|apps/guide/src/ui/features/probe/api/computed.ts|export const load = async (file: string): Promise<unknown> => await import(file);|$unknown
con import.meta.glob|apps/guide/src/ui/features/probe/api/glob.ts|export const all = import.meta.glob("../../*/api/*.ts");|import.meta.glob
una feature importa app|apps/guide/src/ui/features/probe/api/upwards.ts|export { open } from "#ui/app/stores/view.ts";|$upwards
lo compartido importa una feature|apps/guide/src/ui/utils/probe-feature.ts|export { update } from "#ui/$import";|$shared
lo compartido importa app|apps/guide/src/ui/lib/probe-app.ts|export { open } from "#ui/app/stores/view.ts";|$shared
una carpeta nueva también es compartida|apps/guide/src/ui/probes/probe.ts|export { update } from "#ui/$import";|$shared
la prueba de una feature importa otra|apps/guide/test/ui/features/probe/api/probe.ts|export { update } from "#ui/$import";|$between
archivo sin kebab-case|apps/guide/src/ui/features/probe/utils/WrongName.ts|export const answer = 42;|$kebab
carpeta sin kebab-case|apps/guide/src/ui/features/probe/wrongFolder/answer.ts|export const answer = 42;|$kebab
import() del servidor|apps/guide/src/ui/features/probe/api/lazy-server.ts|export const load = async () => await import("#server");|$fenced
import() con plantilla del servidor|apps/guide/src/ui/app/probe-template.ts|export const load = async () => await import(\`#server\`);|$unknown
import() del dominio|apps/guide/src/ui/features/probe/api/lazy-domain.ts|export const load = async () => await import("#domain");|$fenced
import() del motor|apps/guide/src/ui/features/probe/api/lazy-planner.ts|export const load = async () => await import("#planner");|$fenced
import() de los datos|apps/guide/src/ui/lib/probe-data.ts|export const load = async () => await import("#data/catalog.json");|$fenced
import() de un paquete interno|apps/guide/src/ui/lib/probe-package.ts|export const load = async () => await import("@guide/progress/client");|$fenced
import de un paquete interno|apps/guide/src/ui/lib/probe-static.ts|export { GuideApi } from "@guide/progress/client";|$fenced
import() de la nube|apps/guide/src/ui/lib/probe-cloud.ts|export const load = async () => await import("alchemy/Cloudflare/Workers");|$fenced
el tipo import() del servidor|apps/guide/src/ui/lib/probe-type.ts|export type Server = typeof import("#server");|$unknown
import() de la Api en el cliente del planner|apps/guide/src/ui/lib/planning/probe.ts|export const load = async () => await import("#api");|$planning
import del dominio entero|apps/guide/src/ui/lib/probe-domain.ts|export { Guide } from "#domain";|$fenced
import del motor|apps/guide/src/ui/lib/probe-engine.ts|export { makePlanner } from "#planner";|$fenced
import del paquete del motor|apps/guide/src/ui/lib/probe-schema.ts|export { Planner } from "@guide/planner/schema";|$fenced
ruta relativa al interior del progreso|apps/guide/src/ui/lib/probe-inside.ts|export { Profile } from "../../../../../packages/progress/src/profile/Profile.aggregate.ts";|$alias
la cuenta importa el servidor|apps/guide/src/account/probe-server.ts|export * from "#server";|$account
la cuenta importa el dominio entero|apps/guide/src/account/probe-domain.ts|export { Guide } from "#domain";|$account
el catálogo importa el progreso|packages/catalog/src/probe.ts|export { Ids } from "@guide/progress";|$catalog
el motor importa el progreso|packages/planner/src/probe.ts|export { Ids } from "@guide/progress/client";|$engine
el progreso importa el motor|packages/progress/src/probe.ts|export { Planner } from "@guide/planner/schema";|$progress
index.ts en la interfaz|apps/guide/src/ui/features/probe/index.ts|export const answer = 42;|The UI has no index files
CASES
)

while IFS="|" read -r _ file code _; do
  mkdir -p "$(dirname "$file")"
  printf '%s\n' "$code" > "$file"
done <<<"$cases"
git add apps/guide/package.json apps/guide/src apps/guide/test packages/*/src

if output=$(hook); then
  echo "$output"
  echo "FALLO: el hook aceptó infracciones de las fronteras"
  exit 1
fi

while IFS="|" read -r name file _ expected; do
  if ! grep -F "$file:" <<<"$output" | grep -qF "$expected"; then
    echo "$output"
    echo "FALLO: el hook no bloqueó: $name ($file)"
    exit 1
  fi
  echo "bloquea: $name"
done <<<"$cases"

git reset -q --hard
mkdir -p apps/guide/src/ui/features/probe/{components,utils}
cat > apps/guide/src/ui/features/probe/utils/answer.ts <<'TS'
import { count } from "#ui/utils/count.ts";

export const answer = count(42, "goal");
TS
cat > apps/guide/src/ui/features/probe/components/answer-text.ts <<'TS'
import { answer } from "../utils/answer.ts";

export const text = `There are ${answer}`;
export const loadApi = async () => await import("#api");
export const loadSchema = async () => await import("#planner/schema");
TS
cat > apps/guide/src/ui/app/probe.ts <<'TS'
import { initial } from "#ui/features/import/stores/probe.ts";
import { text } from "#ui/features/probe/components/answer-text.ts";

export const both = [initial, text];
TS
cat > apps/guide/src/ui/features/import/stores/probe.ts <<'TS'
import * as Import from "./import.ts";

export const initial = Import.Import.Idle();
TS
git add apps/guide/package.json apps/guide/src apps/guide/test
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
echo "acepta una feature que usa lo compartido y carga con import() la Api y los esquemas del motor, y app que une dos features"
