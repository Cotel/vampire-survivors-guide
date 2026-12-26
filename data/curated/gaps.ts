import type { Catalog } from "#contracts";

/** What the catalog as a whole does not know. */
export const GAPS: readonly Catalog.Gap[] = [
  {
    description:
      "La introducción de la wiki habla de 512 entradas de Colección, pero sus tablas suman 529. Se usan las tablas.",
    id: "collection-total",
    scope: "collection",
  },
  {
    description:
      "Los identificadores del guardado salen de la wiki y no se han comprobado contra un guardado real.",
    id: "save-ids",
    scope: "bindings",
  },
  {
    description:
      "En las evoluciones posteriores a la versión 1.0 se pide el pasivo al nivel máximo. Es una suposición prudente: en alguna puede bastar con llevarlo.",
    id: "maxed-catalysts",
    scope: "recipes",
  },
  {
    description:
      "Quedan fuera los PowerUps y las Aventuras, salvo las cuatro que dan un logro.",
    id: "out-of-scope",
    scope: "objectives",
  },
  {
    description:
      "Road to Heaven se cuenta en Legacy of the Bloodmoon, pero une un arma de ese contenido con otra de Legacy of the Moonspell. Sin los dos no hay ruta.",
    id: "cross-pack",
    scope: "collection:weapon-road-to-heaven",
  },
  {
    description:
      "Steam anuncia otro contenido descargable (5241360) sin publicar. No está en el catálogo.",
    id: "future-dlc",
    scope: "packs",
  },
  {
    description:
      "Las builds y valoraciones de Bioness son del 1 de julio de 2025. No cubren lo que salió después, y no valoran las variantes de Diva No. 5, Reborn She-Moon Eeta, Unblinded Imelda ni Retired Poe, que aquí no son personajes aparte.",
    id: "bioness-date",
    scope: "builds",
  },
  {
    description:
      "Las fuentes no dicen cuánto dura cada partida ni cuánto suma un acumulado. Las rutas sin minuto no lo conocen, y ningún acumulado lleva «perRun».",
    id: "run-times",
    scope: "objectives",
  },
  {
    description:
      "Que 8000 enemigos quepan en 30 minutos es una deducción: el juego pide 100 000 en una sola partida con varios personajes. La fuente no lo afirma.",
    id: "defeats-in-a-run",
    scope: "objectives",
  },
  {
    description:
      "Los totales del guardado que cuentan para cada objetivo salen de la wiki y no se han comprobado contra un guardado real. Murciélagos, enemigos que disparan y enemigos que explotan no tienen enlace: ninguna fuente dice cuáles cuentan.",
    id: "enemy-ids",
    scope: "bindings",
  },
  {
    description:
      "Queso, maíz, tarta, Starry Heavens, Lavatrix Machina y Weird Souls Purifier no tienen identificador en la wiki. Ningún objetivo cuenta estos objetos.",
    id: "pickup-ids",
    scope: "entities",
  },
];
