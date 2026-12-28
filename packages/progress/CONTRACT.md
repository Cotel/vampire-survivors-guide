# Contrato de progreso

El modelo está en este paquete. Lo que lo aloja y las sesiones, en `apps/guide`: las rutas `src/server`, `test/server`, `migrations` y `e2e` de este documento salen de ahí.

Los tipos están en `packages/contracts/src/Progress.ts` (`import { Progress } from "#contracts"`). La Api, los errores y las funciones de importación salen de `#domain`. La interfaz usa `#api`, que lleva solo la Api y la importación. El paquete no importa el catálogo, el motor ni la interfaz.

## Leer

`client.Progress.watch(profileId)` emite `{ state, cursor, position }`. `state` es `Progress.Progress`, o nulo si el perfil aún no tiene nada. Una clave ausente en `marks` significa «no se sabe»; `denied` es un «no lo tengo» explícito.

`operations` trae las 50 últimas, que son las únicas que se pueden deshacer. `summary` son cifras (`confirmed`, `denied`, `cleared`): cuentan lo que cambió de estado, y la interfaz las pone en palabras.

## Escribir: `client.X(input, { commandId })`

| Comando | Entrada, además de `profileId` | Rechazos, además de `NotOwner` |
| --- | --- | --- |
| `ConfigureProfile` | `setup` |  |
| `MarkEntries` | `marks: { entryId, status }[]` |  |
| `ApplyImport` | `source`, `present`, `resolutions`, `expectedRevision`, `counters?` | `StalePreview { revision }` |
| `StartRun` | `runId`, `objectives`, `guide` | `RunInProgress`, `RunAlreadyFinished` |
| `AdaptRun` | `runId`, `objectives`, `guide` | `RunNotActive` |
| `FinishRun` | `runId`, `achieved`, `findings` | `RunNotActive`, `RunAlreadyFinished` |
| `DiscardRun` | `runId` | `RunAlreadyFinished` |
| `UndoOperation` | `operationId` | `OperationNotFound` |

- Reintentar con el mismo `commandId` devuelve el mismo recibo. Usa uno por pulsación, no uno por petición.
- Confirmar la misma run con el mismo resultado desde otro dispositivo no hace nada. Con otro resultado, o si ya se deshizo, da `RunAlreadyFinished`.
- `unknown` en `MarkEntries` retira lo dicho a mano. Si Steam, el guardado o una run lo confirmaron, sigue confirmado.
- Para leer lo que acabas de escribir: `{ commandId, consistency: "strong" }`.

### Objetivos que piden una run con cada personaje

Maria se desbloquea al completar una fase con Shanoa y otra con Juste Belmont. Haber completado una fase con un personaje es una marca más: `Catalog.completedWith("character:shanoa")`, que da `completed:shanoa`.

- El motor la propone como meta de la run, así que llega en `achieved` como cualquier otra. La run que da el último paso lleva el objetivo, no el paso.
- La run cerrada no guarda con qué personaje se jugó. Si nadie confirma el paso, no se sabe.
- Deshacer, reintentar y ver el cambio en otro dispositivo funcionan como con cualquier marca. También se puede marcar a mano con `MarkEntries`.
- No es un logro ni cuenta en ningún total. `summary.confirmed` sí la incluye, porque cuenta marcas.
- Las importaciones no traen estas marcas ni las quitan.

## Importar

1. Steam: `client.SteamAchievements({ profileId })`. Guardado: `parseSave(text)` en el navegador; el archivo no se sube.
2. `observe({ source: "steam", achievements } | save, catalog.bindings)` traduce a entradas del catálogo.
3. `diffImport(progress, observation)` da `{ additions, discrepancies, unmapped }`. Hay dos motivos de discrepancia: `missing` (confirmado aquí, ausente en lo importado) y `denied` (negado a mano, presente en lo importado).
4. `ApplyImport` con `present: observation.present`, `expectedRevision: progress.revision` y una resolución `{ entryId, keep: "mine" | "import" }` por discrepancia. Sin resolución se conserva lo que había.
5. Si `observation.counters` existe, pásalo también en `ApplyImport`, aunque no haya nada más que añadir.

### Contadores totales

`progress.counters` trae los totales del último guardado importado: `defeated` (enemigos, suma de `KillCount`), `defeatedBy` (por enemigo, solo los que nombra algún `Binding.counts`) y `found` (objetos por `gameId`, de `PickupCount`). Steam no los da. Ausente significa «no se sabe», no cero. Deshacer la importación devuelve los anteriores.

`remainingOf(progress.counters, catalog)` da el `remaining` de `PlanRequest`. Solo incluye los objetivos cuyo contador se puede enlazar. `minMinute` no estorba. `stages` solo se acepta si el catálogo enlaza el objetivo con `Binding.counts`, que afirma que cuenta lo conseguido en cualquier sitio. Con cualquier otra condición, como un personaje, el objetivo se queda fuera. Las partidas jugadas después del guardado no cuentan, así que puede sobrar, nunca faltar.

Las claves salen de la [página SaveData del wiki](https://vampire.survivors.wiki/w/SaveData) y de un [editor de guardados](https://github.com/benediktwerner/vampire-survivors-save-editor/blob/master/index.html). Se probaron con un guardado real de Steam en diciembre de 2026. Una entrada puede tener varios `Binding`: basta con que se cumpla uno.

## Errores que ve la interfaz

| Situación                                 | `_tag`                       |
| ----------------------------------------- | ---------------------------- |
| Sin sesión o caducada                     | `Unauthorized`               |
| Perfil de Steam privado                   | `SteamProfilePrivate`        |
| Steam no responde                         | `SteamUnavailable`           |
| El progreso cambió mientras se revisaba   | `StalePreview`               |
| Archivo ilegible, o que no es un guardado | `SaveUnreadable`, `NotASave` |

## Entrar

| Ruta | Qué hace |
| --- | --- |
| `GET /api/auth/steam` | Lleva a Steam. Al volver abre la sesión y redirige a `/`, o a `/?signIn=Rejected` o `/?signIn=Unavailable` |
| `GET /api/session` | `{ profileId }`, o 401 |
| `DELETE /api/session` | Cierra la sesión de ese navegador |
| `GET /api/sessions` | Las sesiones abiertas del jugador: `{ id, device, isCurrent, openedAt }`, sin sus claves |
| `DELETE /api/sessions?id=` | Cierra una de ellas. 404 si no es suya o ya no existe |
| `/api/rpc` | La Api |

La sesión dura 30 días desde que se abre, sin renovarse, en una cookie `HttpOnly`. Los clientes que no son navegadores mandan esa misma cookie con `sessionClient(cookie)`.

Las cuentas y las sesiones las lleva [Better Auth](https://www.better-auth.com/) en una base D1 (`src/server/D1.ts`, tablas en `migrations`). El progreso no está ahí.

- El identificador de la cuenta es el SteamID64, el mismo que nombra el Durable Object del progreso.
- Better Auth no publica ninguna ruta: `Sessions.ts` lo llama desde dentro. `SteamPlugin.ts` abre la sesión cuando `SteamOpenId.ts` ya ha comprobado la respuesta de Steam. Esa respuesta debe traer sus diez campos `openid.*` y `state`, una vez cada uno. A Steam solo se le reenvían esos diez. Cualquier otro se ignora y su nombre queda en el registro. Si Steam añadiera uno a los firmados (`openid.signed`), la entrada daría `Rejected` hasta incluirlo en `FIELDS`.
- Cada respuesta de Steam vale una vez y cinco minutos. Dos altas a la vez, o una que se quedó a medias, acaban en la misma cuenta.
- Cada entrada borra las sesiones y respuestas caducadas. No hay tarea programada.
- Cada petición consulta la base, así que cerrar una sesión rechaza la siguiente al momento. Una vista en vivo ya abierta dura como mucho `LIVE_AUTHORIZATION` (30 segundos, en `Session.ts`): entonces se reconecta y vuelve a preguntar. Pedida por HTTP normal, en vez de por WebSocket, acaba ahí con `Unauthorized` aunque la sesión siga abierta: hay que volver a pedirla. La web usa WebSocket.
- Al subir Better Auth de versión, `Migrations.test.ts` dice si pide tablas o columnas nuevas. Van en otra migración: no cambies una ya aplicada.

## Dónde se guarda

Cada jugador tiene un Durable Object, que guarda su progreso y es el único que lo escribe. `src/server/Worker.ts` lo aloja. El Stack que lo despliegue necesita `DomainCloudflare.providers()` (de `@alchemy.run/domain/Cloudflare`) junto a `Cloudflare.providers()`.

La primera escritura de un perfil con `consistency: "strong"` puede tardar varios segundos. Sin esa opción responde en cuanto se guarda, y `watch` trae el cambio después.

### CPU del Worker de entrada

Medido el 2026-12-26, antes de Better Auth, con workerd en local: Worker y objeto en procesos separados y 1100 marcas (89 KB). Son milisegundos de CPU por llamada, media y p95 de dos rondas. El plan gratis da al Worker [10 ms por petición](https://developers.cloudflare.com/workers/platform/limits/) y tolera pasarse de vez en cuando, sin decir cuánto.

| Llamada | Worker: media | Worker: p95 | Objeto: media |
| --- | --- | --- | --- |
| Sesión | 1,6 | 4 | 0 |
| Marcar o cerrar run | 4,2 | 6 | 29 |
| Abrir `watch` | 4,8 | 7-10 | 11 |
| `get` | 10,8 | 20-21 | 7 |
| Importar 1100 entradas nuevas | 13 | 20-25 | 94 |
| Importar otra vez, sin nada pendiente | 3,8 | 6-7 | 11 |
| Primera petición con el Worker recién cargado: sesión | 51 | 63 | 0 |
| Primera petición con el Worker recién cargado: `watch` | 57 | 66 | 61 |

- `watch` sale barato porque el Worker entrega la conexión al objeto, y los cambios ya no pasan por él. Para leer a menudo, usa `watch`, no `get`.
- Antes de importar, usa la copia que ya trae `watch` y envía solo `pendingImport(progress, observation)`. Si la copia es vieja, `ApplyImport` responde `StalePreview` con la revisión actual.
- `Rehearsal.ts` recorre el código una vez al cargar el Worker, que tiene [un segundo aparte](https://developers.cloudflare.com/workers/platform/limits/). Quita unos 18 ms a la primera petición y añade unos 42 ms a la carga.
- Siguen por encima de 10 ms la primera petición y la primera importación completa.
- No son cifras de Cloudflare: otra máquina, con carga ajena, y la CPU es la de todo el proceso, con compilador y recolector de basura. No se han medido `SteamAchievements` ni el Worker que reenvía `/api` (`Gateway.ts`).

## En local

`node test/server/local.ts` sirve todo en `http://127.0.0.1:8787`, en memoria, sin secretos y sin llamar a Steam. Las sesiones de prueba están explicadas al principio de ese archivo. Usa Better Auth de verdad sobre un SQLite en memoria.

Lo necesitan las pruebas de navegador, que entran como muchos jugadores distintos. Tiene un límite: su modo en memoria no entrega el rechazo de una vista en vivo (`@alchemy.run/domain` 2.0.0-beta.88). Un dispositivo cerrado desde otro deja de recibir datos, pero no vuelve a la pantalla de entrada hasta que pide algo. En el motor de Cloudflare sí vuelve, y lo comprueba `pnpm test:cloudflare`.

`pnpm test:cloudflare` y `pnpm test:restart` usan su propio stack, `e2e/cloudflare/alchemy.run.ts`. Es el Worker real con un Steam fingido que confirma solo las respuestas que firman las pruebas, y se niega a desplegarse.

### Reiniciar sin perder nada

`pnpm test:restart` arranca el servidor en el motor local de Cloudflare, lo para y lo vuelve a arrancar con la misma carpeta, una vez con Ctrl+C y otra matando todos sus procesos. Comprueba que siguen el progreso, el historial y la sesión abierta, que una sesión cerrada sigue cerrada, que un reintento con el mismo `commandId` no se aplica dos veces y que se puede deshacer un cambio anterior al reinicio.

Usa un puerto libre y una carpeta temporal propia (`ALCHEMY_DIR`), que borra al terminar, así que no toca `.alchemy`. Tarda algo más de un minuto. Va aparte de `pnpm test:cloudflare` porque dos servidores a la vez compartirían la caché de Vite: no los lances juntos.

Demuestra que los datos llegan al disco de este equipo, no cómo se comporta Cloudflare desplegado.

## Variables del servidor

`APP_ORIGIN` (`https`, o `http` solo en `localhost`), `SESSION_SECRET` (32 caracteres o más) y `STEAM_WEB_API_KEY`.
