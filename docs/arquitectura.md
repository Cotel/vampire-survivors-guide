# Arquitectura de la guía

La raíz reúne los controles y un solo lockfile de pnpm. Cada paquete privado declara sus dependencias. Los enlaces `workspace:*` hacen que una dependencia interna ausente falle al instalar.

| Paquete | Responsabilidad | Depende de |
| --- | --- | --- |
| `packages/catalog` | Esquemas e identificadores del catálogo del juego | Effect |
| `packages/planner` | Motor puro: recibe catálogo y petición y devuelve el plan. Declara los esquemas de los dos últimos | Catálogo y Effect |
| `packages/progress` | Bounded context del progreso: tipos, identificadores del jugador, agregado, comandos, vista, importación, Api y el puerto `AchievementSource` | Catálogo, Effect y Alchemy Domain |
| `apps/guide` | Aplicación React, cliente y Web Worker del planner, servidor, catálogo, pruebas de integración y stack de Alchemy | Catálogo, motor y progreso |

No hay un paquete común de tipos: cada uno vive con su dueño. El motor y el progreso no se conocen. `PlanRequest` declara lo poco que necesita de las marcas, y la interfaz se lo pasa.

Las bibliotecas exportan TypeScript desde `src/index.ts`. Las que usa la interfaz tienen además una entrada reducida:

| La interfaz importa | De | Qué lleva |
| --- | --- | --- |
| `#catalog` | `@guide/catalog` | Los tipos del catálogo |
| `#api` | `@guide/progress/client` | `Progress`, `Ids`, la Api y las funciones de importación |
| `#planner/schema` | `@guide/planner/schema` | `Planner`: la petición y el plan, sin la búsqueda |
| `#account` | `apps/guide/src/account` | `Account`: la Api de las sesiones, que también usa el servidor |

Solo `lib/planning` puede importar además `#planner`, porque ahí se ejecuta el motor.

Vite empaqueta aparte el worker que arranca `PlannerWorker.layerBrowser`. El catálogo permanece junto a la aplicación y se descarga como recurso independiente. Para regenerarlo sigue [las instrucciones del catálogo](../apps/guide/data/README.md).

## El paquete de progreso

`packages/progress` declara qué se puede hacer con el progreso, sin saber dónde se guarda ni quién lo muestra. Lo que toca el mundo real está en `apps/guide/src/server`: `Authentication.ts` comprueba la sesión que declara `Session.middleware.ts`, `SteamWebApi.ts` implementa `AchievementSource` y `Hosted.ts` elige los Durable Objects.

Tiene dos entradas. `@guide/progress` (`#domain`) es para el servidor y las pruebas. `@guide/progress/client` (`#api`) lleva solo los tipos, la Api y las funciones de importación, y es la única que el lint deja usar a la interfaz.

- **El modelo se llama `Guide` y no puede cambiar.** Su nombre forma la clase del Durable Object (`Guide.Domain`). Con otro nombre, el progreso ya guardado quedaría inaccesible. Los nombres de agregados, eventos y vistas también se guardan. El del paquete, no.
- **`@distilled.cloud/cloudflare` es solo de desarrollo y nadie la importa.** Sin ella, pnpm instala dos copias de `@alchemy.run/domain`, una para la app y otra para el paquete.
- **Para renombrar el paquete:** la carpeta, `name` en su `package.json`, la dependencia y los alias `#domain` y `#api` en `apps/guide/package.json`, su frontera en `oxlint.config.ts` y la documentación. Después, `pnpm install`. El código usa los alias y no cambia.

## Dónde se ejecuta el planner

Todo el planner se ejecuta en el navegador del jugador. El servidor no calcula runs. El motor es un paquete puro. Lo que lo conecta con el navegador vive en `apps/guide/src/ui/lib/planning`, porque solo lo usa la interfaz y lo comparten varias pantallas, así que no es de ninguna funcionalidad. Los archivos sin ruta de la tabla son de esa carpeta.

| Archivo | Dónde se ejecuta | Qué hace |
| --- | --- | --- |
| `planner-client.ts` | Hilo principal de la página | Servicio de Effect. `plan(request)` devuelve el plan o un error de `plan-failure.ts` |
| `planner-worker.ts` | Hilo principal de la página | Servicio frontera que arranca y termina el Web Worker. `layerBrowser` usa el del navegador y las pruebas aportan otro |
| `worker.ts` y `handler.ts` | Web Worker | Reciben los mensajes, los validan y responden |
| `protocol.ts` | Los dos hilos | Mensajes entre el cliente y el worker |
| `packages/planner/src` | Web Worker | La búsqueda. Es código puro: las pruebas de Node la llaman directamente |

`apps/guide/src/ui/stores/session-atom.ts` construye las capas. El catálogo es un argumento de `PlannerClient.layer`: el servicio solo existe cuando ya se ha descargado, así que nadie puede pedir un plan sin él.

- **Solo cuenta la última petición.** La anterior falla con `Superseded`. Si estaba en espera, no llega a enviarse.
- **La búsqueda no se puede parar.** Es síncrona, y el worker no lee nada más hasta que acaba. Si se interrumpe o se sustituye una petición en curso, quien la hizo queda libre al momento, el worker termina ese cálculo, su respuesta se descarta y después empieza la última petición. No se mata el worker porque el siguiente tendría que volver a cargar el catálogo.
- **Un worker que falla se cambia por otro.** Si cae o responde algo inválido, la petición falla y la siguiente arranca otro worker. Si no se pudo arrancar o enviar, se intenta una vez más antes de fallar.

No se usan los módulos de workers de Effect 4.2.2. `RpcClient.layerProtocolWorker` reinicia un worker caído cada segundo sin que nadie lo pida y trata una respuesta inválida como defecto, no como error tipado. `BrowserWorker` no termina el worker al cerrarse ni escucha `messageerror`.

## Infraestructura

[`apps/guide/alchemy.run.ts`](../apps/guide/alchemy.run.ts) es el único sitio donde se monta: la base D1 de las cuentas, el secreto de las sesiones, el Worker de la Api y el de la web. Se lee como un inventario: una línea por pieza, que recibe las que necesita. Los detalles están en el archivo de cada una, en `src/server`.

La práctica (`apps/guide/practice.run.ts`) y las pruebas (`apps/guide/e2e/cloudflare/alchemy.run.ts`) tienen su propio stack con las mismas piezas y otra Api, que deja entrar a cualquiera. Por eso se niegan a arrancar fuera de `alchemy dev`. `tools/dev.ts` elige el stack según `GUIDE_MODE`.

El archivo de una Api es también lo que ejecuta Cloudflare, donde no hay stack que le pase nada. Por eso exporta dos cosas: la función que usa el stack y, por defecto, esa misma función con la base y el secreto de `Accounts.ts`, que allí se buscan por su nombre. El stack tiene que pasarle esos mismos.

## Seguir un cambio de perfil

En `apps/guide/src/ui/features/profile`, `components/profile-screen.tsx` muestra la selección de DLC y `api/configure.ts` mantiene el envío aunque se cierre la pantalla. Si se perdió la respuesta, reintentar la misma selección reutiliza el identificador de comando. La prueba de navegador vive en `apps/guide/e2e/leaving.spec.ts`.

La interfaz importa `GuideApi` de `#api`. En el servidor, la sesión identifica al jugador: la guarda Better Auth en D1. El agregado `Profile` comprueba la propiedad y emite `ProfileConfigured`. La vista `Progress` actualiza la configuración conservando las marcas. El Durable Object de cada jugador sigue siendo su único escritor. Consulta el [contrato de progreso](../packages/progress/CONTRACT.md).

Las otras funcionalidades son `auth` (entrada con Steam), `import` (lectura, revisión y aplicación), `progress` (objetivos, marcas e historial) y `runs` (recomendación, preguntas, partida y cierre). Ninguna importa a otra. `src/ui/app` las combina: por ejemplo, al terminar la primera configuración del perfil, `app/routes/profile.tsx` arranca la importación de Steam.

## Capas de la interfaz

`apps/guide/src/ui` sigue bulletproof-react: lo compartido (`components`, `lib`, `stores`, `utils`) no conoce las features, las features no se conocen entre sí y `app` lo une todo. Las reglas para escribir código están en `AGENTS.md`. Se aparta del original en esto:

- `stores` contiene átomos de Effect Atom, y las llamadas al servidor usan `GuideApi` en lugar de React Query.
- `main.tsx` y `styles.css` viven en `app`, para que la raíz de `src/ui` solo tenga capas.
- No hay librería de rutas. `app/stores/view.ts` guarda la pantalla abierta y `app/router.tsx` la elige.
- Las pruebas están en `apps/guide/test/ui`, con el mismo árbol, y no junto al código.

## Comprobar límites y caché

Desde la raíz, `pnpm check` comprueba formato, lint, tipos, reglas y pruebas. Oxlint restringe los alias por capa y la regla `guide/boundaries` resuelve las rutas relativas de imports, reexportaciones e `import()`. Una prueba tiene las fronteras de la carpeta que refleja, y el código no puede importar de `test/`. `guide/layout` rechaza carpetas con mayúsculas y pruebas fuera de `test/`. `guide/ui-layers` hace cumplir las capas de la interfaz por ruta relativa o por alias, y dentro de la interfaz rechaza los `import()` que no llevan un texto literal y los tipos `import("…")`, porque la lista de alias prohibidos no los ve. `guide/ui-names` exige kebab-case y prohíbe `index.ts` en la interfaz. Ninguna regla ve las rutas de `new URL("…", import.meta.url)` ni los alias definidos fuera de `package.json`. `pnpm test:hook` introduce infracciones en un worktree temporal y comprueba también que el hook acepta y formatea código correcto.

Turbo ejecuta `pnpm typecheck`, `pnpm test` y `pnpm build` por paquete. El nodo virtual `sources` propaga el hash de las bibliotecas a las pruebas y al build sin generar JS intermedio. Los tipos dependen de los tipos de los paquetes que consumen. El chequeo de herramientas de la raíz se ejecuta siempre. La caché de build restaura `apps/guide/dist`. Las variables públicas `VITE_*` forman parte de la clave. Tras cambiar el catálogo se invalida todo. Tras cambiar los tipos del progreso se reutiliza el motor, y al revés. Tras cambiar una pantalla se reutiliza el motor.

Para inspeccionar las dependencias y las claves usa `pnpm exec turbo run build test typecheck --dry=json`. Ejecuta dos veces `pnpm build` para comprobar los aciertos. Para forzar una ejecución usa `pnpm exec turbo run build --force`.

El desarrollo y Playwright se delegan directamente a la aplicación. Reciben el entorno de la terminal y siempre se ejecutan. `pnpm dev` arranca `apps/guide/tools/dev.ts` con `apps/guide` como directorio de trabajo, y de ahí salen `.env` y `.alchemy`. `turbo.json` declara sus variables para que `pnpm exec turbo run dev` también las reciba. Desde la raíz usa `pnpm test:e2e`, después `pnpm test:cloudflare` y por último `pnpm test:restart`. Las dos últimas pruebas comparten recursos y deben ejecutarse en serie.
