# Guía de Vampire Survivors

Guarda tu progreso en Vampire Survivors y te dice qué run jugar, y cómo, para llegar al 100 %.

```sh
pnpm install
pnpm dev
pnpm check
```

## Desarrollo con Alchemy

Con Node 24, ejecuta `pnpm dev` y espera a que Alchemy muestre `Dev stack ready` (o `Done` si la salida no es un terminal). Abre <http://localhost:8788>. La guía React y la API comparten origen. Si el puerto está ocupado, usa `WEB_PORT=8931 pnpm dev`. Si defines también `APP_ORIGIN`, debe coincidir exactamente, sin ruta ni barra final.

Por defecto, «Sign in with Steam» abre un único perfil de práctica compartido por todos los navegadores. No contacta con Steam ni importa logros reales. No introduzcas datos privados en ese perfil. El servidor en memoria con elección de perfil queda reservado para las pruebas internas de Playwright.

Para usar Steam, copia [apps/guide/.env.example](apps/guide/.env.example) a `apps/guide/.env`, cambia `GUIDE_MODE` a `steam` y define `SESSION_SECRET` con `openssl rand -hex 32` y `STEAM_WEB_API_KEY` con [tu clave de Steam](https://steamcommunity.com/dev/apikey). Reinicia con `pnpm dev`. El acceso real requiere conexión y una cuenta de Steam. Para importar logros, las estadísticas deben ser públicas.

Cada modo tiene su propio directorio en `apps/guide/.alchemy/` (`practice` o `steam`), su propia firma y su propio estado local de Cloudflare, con las cuentas y sesiones en una base D1 local. Cambiar de modo puede requerir entrar de nuevo porque las cookies de un host se comparten entre puertos. El arranque usa un HOME aislado y no necesita cuenta de Cloudflare.

### Acceso desde una LAN de confianza

Configura en `apps/guide/.env` el nombre o la IP de una interfaz de este equipo y un puerto distinto del interno. Por ejemplo:

```dotenv
APP_ORIGIN=https://guia.lan:9443
WEB_PORT=8788
GUIDE_CERT=/ruta/privada/cadena.pem
GUIDE_KEY=/ruta/privada/clave.pem
```

El nombre debe resolver a esa interfaz también en el móvil. Usa un certificado vigente para ese nombre o IP, con su cadena y clave PEM fuera del repositorio. Los dispositivos deben confiar ya en la autoridad emisora. El comando no instala certificados. Si el navegador muestra un aviso, corrige el certificado antes de continuar.

Ejecuta el mismo `pnpm dev` y abre el origen HTTPS configurado. Solo el puerto HTTPS debe ser accesible desde la LAN. El proxy comprueba Host y Origin y pasa WebSockets y cookies sin retirar Secure. Limita el acceso a dispositivos de confianza mediante el cortafuegos. Vite sirve código de desarrollo. No publiques este servidor en Internet.

## Comprobar a mano que el progreso sobrevive a un reinicio

1. Ejecuta `pnpm dev`, entra y elige tus DLC. Marca un objetivo en Progress.
2. Para con Ctrl+C y repite la orden desde la misma carpeta y con la misma configuración.
3. Recarga la página. Deben seguir tus DLC, el objetivo marcado y el cambio en «Latest changes». Comprueba «Undo».

La prueba automática `pnpm test:restart` no necesita cuenta ni claves. No la lances a la vez que `pnpm test:cloudflare`.

## Comprobar a mano que se cierra otro dispositivo

1. Con `pnpm dev` en marcha, entra desde dos navegadores distintos y elige tus DLC. En modo práctica los dos usan el mismo perfil.
2. En uno, abre Profile. En «Open sessions» salen los dos. Pulsa «Close» en el otro.
3. El otro navegador vuelve a la pantalla de entrada él solo en unos 30 segundos, o al momento si recargas.

## Comprobar a mano el aviso de los DLC

No necesita cuenta ni claves:

1. Para esta prueba interna, abre dos terminales en `apps/guide`. Ejecuta `node test/server/local.ts` en una y `pnpm exec vite` en la otra.
2. Abre la dirección que muestra Vite, añadiendo `/api/test-session?profileId=76561190000000101`. Para repetir la prueba desde cero, cambia los últimos dígitos; que no acabe en 8 ni en 9.
3. En las herramientas del navegador, bloquea las peticiones a `*/api/rpc/`, con la barra final.
4. Marca un DLC y pulsa «Save my DLCs». A los pocos segundos sale «We couldn't save your DLCs» y, en Profile, el DLC sigue marcado. Import muestra además su propio aviso de conexión, porque el bloqueo también corta la lectura de Steam.
5. Quita el bloqueo y pulsa «Try again» en el aviso de los DLC. Ese aviso desaparece y Run propone una run.

Las normas para trabajar en el código están en [AGENTS.md](AGENTS.md). La organización de los paquetes, en [docs/arquitectura.md](docs/arquitectura.md).
