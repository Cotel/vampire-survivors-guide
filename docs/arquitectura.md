# Arquitectura de la guía

La raíz reúne los controles y un solo lockfile de pnpm. Cada paquete privado declara sus dependencias. Los enlaces `workspace:*` hacen que una dependencia interna ausente falle al instalar.

| Paquete | Responsabilidad | Depende de |
| --- | --- | --- |
| `packages/contracts` | Identificadores y esquemas de catálogo, progreso y planificación | Effect |
| `packages/planner` | Motor puro: recibe catálogo y petición y devuelve el plan | Contratos y Effect |
| `apps/guide` | Aplicación React, cliente y Web Worker del planner, dominio, servidor, catálogo, pruebas de integración y stack de Alchemy | Contratos y motor |

Las bibliotecas exportan TypeScript desde `src/index.ts`. Vite empaqueta aparte el worker que arranca `PlannerWorker.layerBrowser`. El catálogo permanece junto a la aplicación y se descarga como recurso independiente. Para regenerarlo sigue [las instrucciones del catálogo](../apps/guide/data/README.md).

## Dónde se ejecuta el planner

Todo el planner se ejecuta en el navegador del jugador. El servidor no calcula runs. El motor es un paquete puro. Lo que lo conecta con el navegador vive en `apps/guide/src/ui/planning`, porque solo lo usa la interfaz y lo comparten varias pantallas, así que no es de ninguna funcionalidad. Los archivos sin ruta de la tabla son de esa carpeta.

| Archivo | Dónde se ejecuta | Qué hace |
| --- | --- | --- |
| `PlannerClient.ts` | Hilo principal de la página | Servicio de Effect. `plan(request)` devuelve el plan o un error de `PlanFailure.ts` |
| `PlannerWorker.ts` | Hilo principal de la página | Servicio frontera que arranca y termina el Web Worker. `layerBrowser` usa el del navegador y las pruebas aportan otro |
| `worker.ts` y `handler.ts` | Web Worker | Reciben los mensajes, los validan y responden |
| `Protocol.ts` | Los dos hilos | Mensajes entre el cliente y el worker |
| `packages/planner/src` | Web Worker | La búsqueda. Es código puro: las pruebas de Node la llaman directamente |

`apps/guide/src/ui/connection/session.ts` construye las capas. El catálogo es un argumento de `PlannerClient.layer`: el servicio solo existe cuando ya se ha descargado, así que nadie puede pedir un plan sin él.

- **Solo cuenta la última petición.** La anterior falla con `Superseded`. Si estaba en espera, no llega a enviarse.
- **La búsqueda no se puede parar.** Es síncrona, y el worker no lee nada más hasta que acaba. Si se interrumpe o se sustituye una petición en curso, quien la hizo queda libre al momento, el worker termina ese cálculo, su respuesta se descarta y después empieza la última petición. No se mata el worker porque el siguiente tendría que volver a cargar el catálogo.
- **Un worker que falla se cambia por otro.** Si cae o responde algo inválido, la petición falla y la siguiente arranca otro worker. Si no se pudo arrancar o enviar, se intenta una vez más antes de fallar.

No se usan los módulos de workers de Effect 4.2.2. `RpcClient.layerProtocolWorker` reinicia un worker caído cada segundo sin que nadie lo pida y trata una respuesta inválida como defecto, no como error tipado. `BrowserWorker` no termina el worker al cerrarse ni escucha `messageerror`.

## Seguir un cambio de perfil

En `apps/guide/src/ui/features/profile`, `ProfileScreen.tsx` muestra la selección de DLC y `configure.ts` mantiene el envío aunque se cierre la pantalla. Si se perdió la respuesta, reintentar la misma selección reutiliza el identificador de comando. La prueba de navegador vive en `apps/guide/e2e/leaving.spec.ts`.

La interfaz importa `GuideApi` de `#api`. En el servidor, la sesión identifica al jugador: la guarda Better Auth en D1, y `OpenSessions.tsx` enseña las que hay abiertas. El agregado `Profile` comprueba la propiedad y emite `ProfileConfigured`. La vista `Progress` actualiza la configuración conservando las marcas. El Durable Object de cada jugador sigue siendo su único escritor. Consulta el [contrato de progreso](../apps/guide/src/domain/CONTRACT.md).

Las otras funcionalidades son `import` (lectura, revisión y aplicación), `progress` (objetivos, marcas e historial) y `runs` (recomendación, preguntas, partida y cierre). Sus pantallas, decisiones y pruebas específicas viven juntas. La conexión, navegación, componentes y estado que comparten se mantienen en `src/ui`. Cada funcionalidad expone un índice público mediante un alias del manifiesto de la app.

## Comprobar límites y caché

Desde la raíz, `pnpm check` comprueba formato, lint, tipos, reglas y pruebas. Oxlint restringe los alias por capa y la regla `guide/boundaries` resuelve las rutas relativas de imports y reexportaciones. `pnpm test:hook` introduce infracciones en un worktree temporal y comprueba también que el hook acepta y formatea código correcto.

Turbo ejecuta `pnpm typecheck`, `pnpm test` y `pnpm build` por paquete. El nodo virtual `sources` propaga el hash de las bibliotecas a las pruebas y al build sin generar JS intermedio. Los tipos dependen de los tipos de los paquetes que consumen. El chequeo de herramientas de la raíz se ejecuta siempre. La caché de build restaura `apps/guide/dist`. Las variables públicas `VITE_*` forman parte de la clave. Tras cambiar un contrato se invalidan motor y app. Tras cambiar una pantalla se reutiliza el motor.

Para inspeccionar las dependencias y las claves usa `pnpm exec turbo run build test typecheck --dry=json`. Ejecuta dos veces `pnpm build` para comprobar los aciertos. Para forzar una ejecución usa `pnpm exec turbo run build --force`.

El desarrollo y Playwright se delegan directamente a la aplicación. Reciben el entorno de la terminal y siempre se ejecutan. `pnpm dev` arranca `apps/guide/tools/dev.ts` con `apps/guide` como directorio de trabajo, y de ahí salen `.env` y `.alchemy`. `turbo.json` declara sus variables para que `pnpm exec turbo run dev` también las reciba. Desde la raíz usa `pnpm test:e2e`, después `pnpm test:cloudflare` y por último `pnpm test:restart`. Las dos últimas pruebas comparten recursos y deben ejecutarse en serie.
