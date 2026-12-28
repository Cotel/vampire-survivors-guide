# Effect Traits en este proyecto

Copia sin modificar de [devinjameson/effect-traits](https://github.com/devinjameson/effect-traits), commit `f971bc9907306f6dbb97e28e82bbe6b95725c63f`.

- `.agents/traits/*.md`: 44 de las 56 reglas.
- `tools/effect-traits/effect.ts` y `effect/`: el plugin de Oxlint para Effect.
- `tools/effect-traits/rules.json`: qué regla de lint cubre cada trait. `oxlint.config.ts` lo lee.

Quedan fuera las 12 reglas que solo tienen sentido con Effect UI, porque la interfaz es React:
`match-query-results`, `build-view-pieces-as-fragments`, `compose-views-by-visible-role`,
`split-large-components-by-role`, `evolve-model-fields`, `use-null-for-a-model-without-state`,
`render-optional-children-with-and`, `separate-update-handlers`, `carry-requirements-through-view-helpers`,
`drop-command-results-nobody-reads`, `name-test-harnesses-by-kind` y `reserve-pascal-case-for-components`.

## Excepciones

`import-folders-through-barrels` no se aplica en `apps/guide/src/ui` ni en `apps/guide/test/ui`. La interfaz sigue bulletproof-react, por decisión de Miguel, y allí se importa el archivo exacto: un índice por feature esconde qué usa cada pantalla, facilita los ciclos y obliga a Vite a cargar toda la carpeta. Lo que protegía el índice lo protege la regla `guide/ui-layers`. En el resto del repositorio el trait sigue vigente.

## Origen y licencia

El repositorio de origen no declara licencia. Conviene aclararlo antes de publicar este código.

La skill `.agents/skills/effect` viene de [kitlangton/skills](https://github.com/kitlangton/skills), commit `71195e36024ebd2e66c5beac946e81eafd5abc43` (MIT).

Para actualizar: elegir un commit nuevo, copiar los archivos y revisar el diff.
