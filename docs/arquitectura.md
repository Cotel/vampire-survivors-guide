# Arquitectura de la guía

La raíz reúne los controles y un solo lockfile de pnpm. Cada paquete privado declara sus dependencias. Los enlaces `workspace:*` hacen que una dependencia interna ausente falle al instalar.

| Paquete | Responsabilidad | Depende de |
| --- | --- | --- |
| `packages/contracts` | Identificadores y esquemas de catálogo, progreso y planificación | Effect |
| `packages/planner` | Búsqueda, cliente y Web Worker | Contratos y Effect |
| `apps/guide` | Aplicación React, dominio, servidor, catálogo, pruebas de integración y stack de Alchemy | Contratos y motor |

Las bibliotecas exportan TypeScript desde `src/index.ts`. Vite empaqueta el worker que se crea desde el cliente del motor. El catálogo permanece junto a la aplicación y se descarga como recurso independiente. Para regenerarlo sigue [las instrucciones del catálogo](../apps/guide/data/README.md).

## Seguir un cambio de perfil

En `apps/guide/src/ui/features/profile`, `ProfileScreen.tsx` muestra la selección de DLC y `configure.ts` mantiene el envío aunque se cierre la pantalla. Si se perdió la respuesta, reintentar la misma selección reutiliza el identificador de comando. La prueba de navegador vive en `apps/guide/e2e/leaving.spec.ts`.

La interfaz importa `GuideApi` de `#api`. En el servidor, la sesión identifica al jugador: la guarda Better Auth en D1, y `OpenSessions.tsx` enseña las que hay abiertas. El agregado `Profile` comprueba la propiedad y emite `ProfileConfigured`. La vista `Progress` actualiza la configuración conservando las marcas. El Durable Object de cada jugador sigue siendo su único escritor. Consulta el [contrato de progreso](../apps/guide/src/domain/CONTRACT.md).

Las otras funcionalidades son `import` (lectura, revisión y aplicación), `progress` (objetivos, marcas e historial) y `runs` (recomendación, preguntas, partida y cierre). Sus pantallas, decisiones y pruebas específicas viven juntas. La conexión, navegación, componentes y estado que comparten se mantienen en `src/ui`. Cada funcionalidad expone un índice público mediante un alias del manifiesto de la app.

## Comprobar límites y caché

Desde la raíz, `pnpm check` comprueba formato, lint, tipos, reglas y pruebas. Oxlint restringe los alias por capa y la regla `guide/boundaries` resuelve las rutas relativas de imports y reexportaciones. `pnpm test:hook` introduce infracciones en un worktree temporal y comprueba también que el hook acepta y formatea código correcto.

Turbo ejecuta `pnpm typecheck`, `pnpm test` y `pnpm build` por paquete. El nodo virtual `sources` propaga el hash de las bibliotecas a las pruebas y al build sin generar JS intermedio. Los tipos dependen de los tipos de los paquetes que consumen. El chequeo de herramientas de la raíz se ejecuta siempre. La caché de build restaura `apps/guide/dist`. Las variables públicas `VITE_*` forman parte de la clave. Tras cambiar un contrato se invalidan motor y app. Tras cambiar una pantalla se reutiliza el motor.

Para inspeccionar las dependencias y las claves usa `pnpm exec turbo run build test typecheck --dry=json`. Ejecuta dos veces `pnpm build` para comprobar los aciertos. Para forzar una ejecución usa `pnpm exec turbo run build --force`.

El desarrollo y Playwright se delegan directamente a la aplicación. Reciben el entorno de la terminal y siempre se ejecutan. `pnpm dev` arranca `apps/guide/tools/dev.ts` con `apps/guide` como directorio de trabajo, y de ahí salen `.env` y `.alchemy`. `turbo.json` declara sus variables para que `pnpm exec turbo run dev` también las reciba. Desde la raíz usa `pnpm test:e2e`, después `pnpm test:cloudflare` y por último `pnpm test:restart`. Las dos últimas pruebas comparten recursos y deben ejecutarse en serie.
