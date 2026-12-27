# Catálogo

`catalog.json` reúne lo que cuenta para el 100 % en Steam: logros, desbloqueos, Colección y secretos del juego base y de sus DLC. Lo genera `scripts/build.ts`; no se edita a mano.

## Regenerarlo

```sh
cd apps/guide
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

De la wiki solo se guardan datos, con la revisión de la que salen. Los pasos están escritos aquí. Todo el texto del catálogo está en inglés, como el juego.

## Carpetas

- `curated/`: lo que las fuentes no dan en un formato que se pueda leer solo. Aquí se corrige una ruta.
- `scripts/lib/`: lectura de cada fuente. `Conditions.ts` entiende las condiciones de los logros y `Resolve.ts` añade todo lo que hace falta antes de la partida.

## Lagunas

Cada objetivo dice en `verification` si está completo o qué falta por saber. Lo que falta en conjunto está en `curated/gaps.ts` y sale en `gaps`. Las que llevan `blocksCertification` impiden asegurar un 100 % real; las demás son avisos.

Los 13 objetivos parciales de hoy, y por qué lo son:

- Nueve recuentos de 5000 u 8000 derrotas en una partida (`Defeat5000Enemies` y ocho `TP_Weapon_GLYPH_*`): que quepan en 30 minutos es una deducción.
- `EvolveAll`: ninguna fuente dice qué evoluciones son «normales».
- `Dark_13Chula`: depende de un dado, sin combinación que asegure el +999 %.
- `pickup-friendship-amulet`: solo sale en cooperativo.
- `relic-biggus-discus-map`: falta el precio.

Dos rutas piden de más por prudencia. Sypha pide el portón semental, porque la wiki sitúa a sus jefes junto al primer portal. Los cuatro logros del minuto 31 piden la Lanceta temporal y el Laurel, porque la Muerte mata de un golpe y la wiki solo documenta congelarla, resistirla con escudos o resucitar.

## De 1124 a 1097 objetivos

La primera versión del catálogo (`1c35636`) tenía 1124 objetivos y la actual tiene 1097. No falta ninguno: 27 estaban contados dos veces.

| Identificador   | Antes    | Ahora    |
| --------------- | -------- | -------- |
| `achievement:`  | 501      | 501      |
| `purchase:`     | 228      | 228      |
| `secret:`       | 82       | 82       |
| `collection:`   | 313      | 286      |
| **Total único** | **1124** | **1097** |

Son logros que solo se consiguen obteniendo un objeto, como «encuentra un rosario». Ese objeto tenía además su propia entrada de Colección, así que la misma acción sumaba dos. Ahora el logro lleva también la faceta `collection` y la entrada suelta desaparece. El contador de Colección sigue en 529 y el de desbloqueos en 658.

Lo vigila la prueba «cuenta una vez cada entrada de la Colección».

| Objeto | Entrada retirada | Logro que la cuenta |
| --- | --- | --- |
| Phieraggi | `collection:weapon-phieraggi` | `achievement:EvolveGuns` |
| Tri-Bracelet | `collection:weapon-tri-bracelet` | `achievement:EvolveBracelet` |
| Stone Mask | `collection:passive-stone-mask` | `achievement:FindAStoneMask` |
| Rosary | `collection:pickup-rosary` | `achievement:FindARosary` |
| Orologion | `collection:pickup-orologion` | `achievement:FindAnOrologion` |
| Vacuum | `collection:pickup-vacuum` | `achievement:FindAVacuum` |
| Floor Chicken | `collection:pickup-floor-chicken` | `achievement:Eat5PotRoast` |
| Gilded Clover | `collection:pickup-gilded-clover` | `achievement:FindManyGildedClovers` |
| Little Clover | `collection:pickup-little-clover` | `achievement:FindAClover` |
| Arma Dio | `collection:weapon-arma-dio` | `achievement:FindAnArmaDio` |
| Amimic | `collection:passive-amimic` | `achievement:FindAmimic` |
| Parm Aegis | `collection:passive-parm-aegis` | `achievement:FindAParmAegis` |
| Karoma's Mana | `collection:passive-karomas-mana` | `achievement:FindKaromasMana` |
| Gold Finger | `collection:pickup-gold-finger` | `achievement:FindManyGoldenFinger` |
| Argent Flow | `collection:weapon-argent-flow` | `achievement:MOON25_EvolveFestiveWinds` |
| Night Sword | `collection:weapon-night-sword` | `achievement:MOON14_FindNightSword` |
| Pearl magatama | `collection:passive-pearl-magatama` | `achievement:MOON24_FindPearlMagatama` |
| Damnation | `collection:weapon-damnation` | `achievement:BMN23_EvolveBlackenFirmam` |
| FireStall | `collection:weapon-firestall` | `achievement:BMN13_UniteFire` |
| Rapid Fire | `collection:pickup-rapid-fire` | `achievement:FB_20_Find__Rapid` |
| Barrier | `collection:pickup-barrier` | `achievement:FB_17_Find__Barrier` |
| Grenade | `collection:pickup-grenade` | `achievement:FB_23_Find__Grenade` |
| Trinum Custodem | `collection:weapon-trinum-custodem` | `achievement:TP_Carrie_Custos` |
| Familiar Forge | `collection:weapon-familiar-forge` | `achievement:TP_Selector_FamiliarForge` |
| Heart Refresh | `collection:pickup-heart-refresh` | `achievement:TP_Sonia_HeartRefresh` |
| Karma Coin | `collection:pickup-karma-coin` | `achievement:TP_Hector_KarmaCoins` |
| Mirror of Truth | `collection:pickup-mirror-of-truth` | `achievement:TP_Charlotte_Mirrors` |

## Contenidos que se necesitan a la vez

`alsoPacks` nombra los otros DLC sin los que un objetivo es imposible. Solo cuenta para quien los tiene todos. Hoy es un caso: Road to Heaven es de Legacy of the Bloodmoon y une un arma suya con 108 Bocce, de Legacy of the Moonspell.
