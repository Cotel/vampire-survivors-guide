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
];
