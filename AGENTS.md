# Guía de Vampire Survivors

App web en inglés que guarda tu progreso en Vampire Survivors y te dice qué run jugar para llegar al 100 %.

## Antes de escribir código

- Effect v4: usa la skill `effect` (`.agents/skills/effect`). Modelo de dominio: la skill `alchemy-domain`.
- Preferencias de estilo: `.agents/traits/*.md`. El lint comprueba algunas; las demás dependen de ti: contrasta tu diff con ellas antes de entregarlo.
- Sin revisor externo de Traits, por decisión de Miguel: el código no sale a servicios de IA para revisarlo.
- La versión instalada manda sobre la documentación. Las versiones están fijadas: no las cambies sin motivo.

## Carpetas

| Carpeta | Qué contiene | Qué puede importar |
| --- | --- | --- |
| `packages/catalog/src` | Tipos del catálogo del juego en Effect Schema | `effect` |
| `apps/guide/data` | Catálogo versionado, fuentes y validación | catálogo |
| `packages/planner/src` | Motor de recomendaciones: entra catálogo y petición, sale plan. También los tipos de la petición y del plan | catálogo |
| `packages/progress/src` | Progreso del jugador: tipos, identificadores, agregado, comandos, vista, importación y Api | catálogo y `@alchemy.run/domain` |
| `apps/guide/src/account` | Api de la cuenta y sus sesiones, que comparten servidor e interfaz | `effect` y `#api` |
| `apps/guide/src/server` | Worker de Cloudflare, sesiones (Better Auth y D1) y Steam | todo menos la interfaz |
| `apps/guide/tools` | Arranque de `pnpm dev`: configuración y proxy para la LAN | Node y `http-proxy-3` |
| `apps/guide/src/ui` | React 19 y Effect Atom | `#catalog`, `#api`, `#planner/schema` y `#account`. Por dentro, las capas de abajo |
| `apps/guide/src/ui/lib/planning` | Cliente del motor, su Web Worker y el protocolo entre ambos | catálogo y motor |

Cada tipo vive con su dueño: no hay un paquete común. El progreso tiene dos entradas: `#domain` para el servidor y `#api`, la única que puede usar la UI. El motor, otras dos: `#planner` y `#planner/schema`, que lleva solo los tipos de la petición y del plan. Fuera de la interfaz, cada carpeta se importa por su `index.ts` y su alias: `import { Catalog } from "#catalog"`. Dentro de una carpeta, rutas relativas con extensión `.ts`. El lint hace cumplir la tabla.

- Un paquete de dominio se llama como su bounded context, no `domain`. Dentro sigue la [organización de Alchemy Domain](.claude/skills/alchemy-domain/references/layout.md): un bloque por archivo, `Profile.aggregate.ts`.
- Las carpetas van en minúsculas.
- Fuera de la interfaz, un archivo va en mayúscula si su nombre es el de un concepto del código: una clase, un componente, un bloque de dominio o un módulo que se usa como `Catalog.EntryId`. Va en minúscula si es una entrada, un índice, configuración o datos, o si solo reúne funciones, átomos o fixtures: `index.ts`, `fixtures.ts`.
- Las pruebas y sus fixtures van en `test/`, al lado de `src/` y con su misma estructura. Importan lo que prueban con rutas relativas (las de la interfaz, con `#ui/…`) y tienen sus mismas fronteras. En la raíz de `apps/guide/test` están las que cruzan varias carpetas. `apps/guide/e2e` recorre la app entera.

### La interfaz

`apps/guide/src/ui` sigue [bulletproof-react](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md), por decisión de Miguel. El código fluye en un solo sentido: compartido → features → app.

| Capa | Carpetas | Qué puede importar de la interfaz |
| --- | --- | --- |
| Compartido | `components`, `lib`, `stores`, `utils` y cualquier otra que no sea `app` ni `features` | compartido |
| Feature | `features/<nombre>/{api,components,stores,utils…}` | compartido y ella misma, nunca otra feature |
| App | `app` | todo. Aquí se combinan las features |

- Importa el archivo exacto: `import { Goal } from "#ui/components/goal.tsx"`. Sin `index.ts`: es la excepción al trait `import-folders-through-barrels`, explicada en `tools/effect-traits/README.md`. Rutas relativas solo dentro de la misma feature o carpeta de primer nivel.
- Todos los archivos y carpetas van en kebab-case, también los componentes: `goal-browser.tsx`. Aquí no se aplica la norma de mayúsculas del resto del repositorio.
- Crea solo las carpetas que tengan contenido. Algo sube a compartido cuando lo usan dos features o una feature y la app.
- Las pruebas repiten el árbol en `apps/guide/test/ui` y cumplen las mismas capas.
- `guide/ui-layers` y `guide/ui-names` lo comprueban. Una feature nueva queda protegida sin tocar la configuración.

## Comprobar el trabajo

- `pnpm dev`: la web y el servidor con Alchemy, con un perfil de práctica y sin cuenta. Lee `apps/guide/.env` y guarda su estado en `apps/guide/.alchemy`.
- `pnpm check`: formato, lint, tipos, pruebas y reglas de Traits en paralelo.
- `pnpm test:e2e`: navegador, en escritorio y móvil.
- `pnpm test:cloudflare`: la web y el servidor juntos en el motor de Cloudflare, en este equipo y sin cuenta. Tarda más de un minuto. Ejecútala si tocas `apps/guide/src/server`, `apps/guide/src/account`, `packages/progress` o `apps/guide/alchemy.run.ts`.
- `pnpm test:restart`: el progreso sigue ahí después de parar y volver a arrancar el servidor. Ejecútala en los mismos casos, pero nunca a la vez que la anterior.
- `pnpm test:hook`: demuestra que el pre-commit bloquea infracciones conocidas.

Nunca uses `--no-verify` ni `LEFTHOOK=0`. Si una regla está equivocada, se cambia en `oxlint.config.ts` con su motivo.

## Reglas del proyecto

- En `packages/` solo hay código de librería, lo más puro posible. Las fronteras con el mundo real (Web Workers, red, disco, navegador, Node) viven en `apps/`, por decisión de Miguel. El lint y `packages/tsconfig.json`, sin tipos de DOM ni de Node, lo hacen cumplir.
- Criterio de Miguel: un programa bien hecho con Alchemy Domain, Alchemy y Effect. Entre dos soluciones, la idiomática. Los milisegundos de arranque en Cloudflare no importan.
- `apps/guide/alchemy.run.ts` se lee como un inventario, por decisión de Miguel: una línea por pieza, con sus dependencias a la vista. Los detalles van en el archivo de cada pieza. Describe solo la app real: la práctica (`practice.run.ts`) y las pruebas (`e2e/cloudflare/alchemy.run.ts`) tienen su propio stack, que se niega a desplegarse.
- Interfaz en React. Ni Foldkit ni Effect UI.
- Toda la app en inglés, por decisión de Miguel: pantallas, errores, recomendaciones y los textos del catálogo, con los nombres del juego en inglés. Código y comentarios de código, también en inglés. La documentación del repositorio sigue en español.
- Solo Miguel decide fusionar a `main` y desplegar.
- Sin secretos en el repositorio: `.env` está ignorado.
