# Catálogo

`catalog.json` reúne lo que cuenta para el 100 % en Steam: logros, desbloqueos, Colección y secretos del juego base y de sus DLC. Lo genera `scripts/build.ts`; no se edita a mano.

## Regenerarlo

```sh
node data/scripts/fetch.ts            # descarga las revisiones fijadas
node data/scripts/fetch.ts --update   # pasa a las últimas y actualiza el fijado
node data/scripts/build.ts            # escribe catalog.json
pnpm exec vitest run data
```

Las descargas quedan en `data/.cache`, fuera de git. `sources.lock.json` fija la revisión de cada página de la wiki. Steam y la hoja de Bioness no tienen revisión: al descargar siempre llega la última.

## Fuentes

| Fuente | Para qué |
| --- | --- |
| Logros de Steam | Lista oficial, nombres y condiciones |
| vampire.survivors.wiki | Entidades, recetas, recompensas, secretos y Colección |
| Hoja de Bioness, 1 de julio de 2025 | Builds y valoraciones |

De la wiki solo se guardan datos, con la revisión de la que salen. Los pasos están escritos aquí, en español.

## Carpetas

- `curated/`: lo que las fuentes no dan en un formato que se pueda leer solo. Aquí se corrige una ruta.
- `scripts/lib/`: lectura de cada fuente. `Conditions.ts` entiende las condiciones de los logros y `Resolve.ts` añade todo lo que hace falta antes de la partida.

## Lagunas

Cada objetivo dice en `verification` si está completo o qué falta por saber. Lo que falta en conjunto está en `curated/gaps.ts` y sale en `gaps`.
