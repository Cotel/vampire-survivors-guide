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
| `packages/contracts/src` | Tipos compartidos en Effect Schema | `effect` |
| `apps/guide/data` | Catálogo versionado, fuentes y validación | contratos |
| `packages/planner/src` | Motor de recomendaciones: entra catálogo y petición, sale plan | contratos |
| `apps/guide/src/domain` | Modelo de progreso, Api y Stories | contratos y `@alchemy.run/domain` |
| `apps/guide/src/server` | Worker de Cloudflare, sesiones (Better Auth y D1) y Steam | todo menos la interfaz |
| `apps/guide/migrations` | Tablas de cuentas y sesiones. Una aplicada no se edita: se añade otra | nada |
| `apps/guide/tools` | Arranque de `pnpm dev`: configuración y proxy para la LAN | Node y `http-proxy-3` |
| `apps/guide/src/ui` | React 19 y Effect Atom | contratos, `#planning` y la Api del dominio |
| `apps/guide/src/ui/planning` | Cliente del motor, su Web Worker y el protocolo entre ambos | contratos y motor |

Las funcionalidades de UI viven en `apps/guide/src/ui/features`. Para acceder al dominio desde UI usa `#api`. Cada carpeta se importa desde fuera por su `index.ts` y su alias: `import { Catalog } from "#contracts"`. Dentro de una carpeta, rutas relativas con extensión `.ts`. El lint hace cumplir la tabla.

## Comprobar el trabajo

- `pnpm dev`: la web y el servidor con Alchemy, con un perfil de práctica y sin cuenta. Lee `apps/guide/.env` y guarda su estado en `apps/guide/.alchemy`.
- `pnpm check`: formato, lint, tipos, pruebas y reglas de Traits en paralelo.
- `pnpm test:e2e`: navegador, en escritorio y móvil.
- `pnpm test:cloudflare`: la web y el servidor juntos en el motor de Cloudflare, en este equipo y sin cuenta. Tarda más de un minuto. Ejecútala si tocas `apps/guide/src/server`, `apps/guide/src/domain`, `apps/guide/migrations` o `apps/guide/alchemy.run.ts`.
- `pnpm test:restart`: el progreso sigue ahí después de parar y volver a arrancar el servidor. Ejecútala en los mismos casos, pero nunca a la vez que la anterior.
- `pnpm test:hook`: demuestra que el pre-commit bloquea infracciones conocidas.

Nunca uses `--no-verify` ni `LEFTHOOK=0`. Si una regla está equivocada, se cambia en `oxlint.config.ts` con su motivo.

## Reglas del proyecto

- En `packages/` solo hay código de librería, lo más puro posible. Las fronteras con el mundo real (Web Workers, red, disco, navegador, Node) viven en `apps/`, por decisión de Miguel. El lint y `packages/tsconfig.json`, sin tipos de DOM ni de Node, lo hacen cumplir.
- Interfaz en React. Ni Foldkit ni Effect UI.
- Toda la app en inglés, por decisión de Miguel: pantallas, errores, recomendaciones y los textos del catálogo, con los nombres del juego en inglés. Código y comentarios de código, también en inglés. La documentación del repositorio sigue en español.
- Solo Miguel decide fusionar a `main` y desplegar.
- Sin secretos en el repositorio: `.env` está ignorado.
