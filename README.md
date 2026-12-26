# Guía de Vampire Survivors

Guarda tu progreso en Vampire Survivors y te dice qué run jugar, y cómo, para llegar al 100 %.

```sh
pnpm install
pnpm dev
pnpm check
```

## Comprobar a mano que el progreso sobrevive a un reinicio

La prueba automática es `pnpm test:restart`: tarda algo más de un minuto y no necesita cuenta, claves ni navegador. No la lances a la vez que `pnpm test:cloudflare`.

Para verlo en el navegador necesitas una cuenta de Steam:

1. Copia `.env.example` a `.env` y rellénalo. `APP_ORIGIN` es `http://localhost:8788` y `SESSION_SECRET` sale de `openssl rand -hex 32`. Sin una clave de Steam válida puedes entrar y marcar a mano, pero no importar tus logros.
2. Arranca el servidor. La carpeta `HOME` propia evita que use tu cuenta de Cloudflare:

   ```sh
   mkdir -p node_modules/.cache/manual
   HOME="$PWD/node_modules/.cache/manual" pnpm exec alchemy dev --env-file .env --stage manual
   ```

3. Cuando salga `Done`, abre <http://localhost:8788>, entra con Steam, elige tus DLC y marca un objetivo en Progress.
4. Para el servidor con Ctrl+C y repite la orden del paso 2 desde la misma carpeta, con el mismo `.env`.
5. Recarga la página. Deben seguir tus DLC, el objetivo marcado y el cambio en «Latest changes», y «Undo» debe funcionar.

El progreso se guarda en `.alchemy/`, que git ignora. Si el puerto 8788 está ocupado, añade `WEB_PORT=8931` a la orden y pon ese mismo puerto en `APP_ORIGIN`.

## Comprobar a mano el aviso de los DLC

No necesita cuenta ni claves:

1. En una terminal, `node src/server/local.ts`; en otra, `pnpm dev`.
2. Abre la dirección que muestra `pnpm dev`, añadiendo `/api/test-session?profileId=76561190000000101`. Para repetir la prueba desde cero, cambia los últimos dígitos; que no acabe en 8 ni en 9.
3. En las herramientas del navegador, bloquea las peticiones a `*/api/rpc/`, con la barra final.
4. Marca un DLC y pulsa «Save my DLCs». A los pocos segundos sale «We couldn't save your DLCs» y, en Profile, el DLC sigue marcado. Import muestra además su propio aviso de conexión, porque el bloqueo también corta la lectura de Steam.
5. Quita el bloqueo y pulsa «Try again» en el aviso de los DLC. Ese aviso desaparece y Run propone una run.

Las normas para trabajar en el código están en [AGENTS.md](AGENTS.md).
