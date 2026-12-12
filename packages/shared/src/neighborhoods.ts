/**
 * Centros poblados y barrios (acordado 2026-11-07; centros poblados 2026-11-30, ver
 * `docs/propuestas/centros-poblados.md`). Como las monedas en id-backend: los barrios viven en
 * la tabla `neighborhoods` (para la llave foránea) pero el código **nunca la consulta**: los lee
 * de acá, porque casi nunca cambian. Los IDs son UUID v7 fijos que insertan las migraciones; si
 * se agrega uno, va acá **y** en una migración nueva.
 *
 * Un centro poblado del que no se conocen sus barrios entra como **una sola zona** con su nombre
 * («La Noria», `isWholeCenter`). Así la vivienda, la solicitud y la persona siguen apuntando a un
 * barrio y el código sale solo («LN-0001»). Los centros poblados no tienen tabla: solo agrupan.
 */

/**
 * Dónde quedan los centros poblados (Thony, 2026-12-01: todos son del distrito de
 * Marcavelica). Va en la cabecera de la ficha de empadronamiento y del Excel.
 */
export const ADMINISTRATIVE_LOCATION = {
  department: "Piura",
  province: "Sullana",
  district: "Marcavelica",
} as const;

export interface IMapCenter {
  latitude: number;
  longitude: number;
  /** Con el punto exacto del pueblo, cerca; con el del distrito, más lejos para que entren todos. */
  zoom: number;
}

export const POPULATED_CENTER_IDS = {
  SAMAN: "SAMAN",
  SAMAN_CHICO: "SAMAN_CHICO",
  LA_NORIA: "LA_NORIA",
  MONTERON: "MONTERON",
  GOLONDRINAS: "GOLONDRINAS",
  MALLARES: "MALLARES",
  EL_YUCAL: "EL_YUCAL",
} as const;

export type TPopulatedCenterId = (typeof POPULATED_CENTER_IDS)[keyof typeof POPULATED_CENTER_IDS];

export interface IPopulatedCenter {
  id: TPopulatedCenterId;
  name: string;
  /** Donde abre el mapa para marcar una casa de este pueblo a mano. */
  mapCenter: IMapCenter;
}

/* Con el punto de un pueblo o barrio se abre cerca, como al marcar una casa. */
const PLACE_ZOOM = 16;

const pointAt = (latitude: number, longitude: number, zoom = PLACE_ZOOM): IMapCenter => ({ latitude, longitude, zoom });

/*
  Los puntos de cada pueblo y de cada barrio de Samán los pasó Thony (2026-11-30). Samán abre en
  el medio de sus cinco barrios, un poco más lejos para que entren todos.
*/
const SAMAN_MAP_CENTER = pointAt(-4.835438, -80.762058, 15);

/** Con «Todos» o sin pueblo: el medio de los seis pueblos (de La Noria a Monterón), de lejos. */
export const ALL_CENTERS_MAP_CENTER = pointAt(-4.833, -80.772, 12);

/** En el orden en que se muestran: Samán primero, que es donde empezó el padrón. */
export const POPULATED_CENTERS: readonly IPopulatedCenter[] = [
  { id: POPULATED_CENTER_IDS.SAMAN, name: "Samán", mapCenter: SAMAN_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.SAMAN_CHICO, name: "Samán Chico", mapCenter: pointAt(-4.815229, -80.753165) },
  { id: POPULATED_CENTER_IDS.LA_NORIA, name: "La Noria", mapCenter: pointAt(-4.790299, -80.745111) },
  { id: POPULATED_CENTER_IDS.MONTERON, name: "Monterón", mapCenter: pointAt(-4.875568, -80.799407) },
  { id: POPULATED_CENTER_IDS.GOLONDRINAS, name: "Golondrinas", mapCenter: pointAt(-4.849997, -80.784215) },
  { id: POPULATED_CENTER_IDS.MALLARES, name: "Mallares", mapCenter: pointAt(-4.861244, -80.771733) },
  /* Thony, 2026-12-09: también de Marcavelica. */
  { id: POPULATED_CENTER_IDS.EL_YUCAL, name: "El Yucal", mapCenter: pointAt(-4.820898, -80.724488) },
];

export interface INeighborhood {
  id: string;
  name: string;
  /** Iniciales para el código de vivienda («SR» → «SR-0001»). Solo en la constante, no en la base. */
  prefix: string;
  populatedCenterId: TPopulatedCenterId;
  /** Zona única de un pueblo sin barrios conocidos: se llama como el pueblo. */
  isWholeCenter: boolean;
  /** Donde abre el mapa en ese barrio; la zona de un pueblo usa el punto del pueblo. */
  mapCenter?: IMapCenter;
  /**
   * La zona única de un pueblo que después recibió sus barrios (La Noria, 2026-12-10): lo ya
   * registrado sigue apuntando acá («sin barrio»), pero no se elige para registros nuevos.
   */
  isRetired?: boolean;
}

export const NEIGHBORHOOD_IDS = {
  SANTA_ROSA: "01a1b5a4-1e79-77b7-a475-9eb90ece04fc",
  RAMON_CASTILLA: "01a1b5a4-1eb6-7718-ac25-f691ba91e2ad",
  MARIA_AUXILIADORA: "01a1b5a4-1eeb-7523-84f6-a36a72275e8f",
  EL_PATIO: "01a1b5a4-1f20-70ee-98d2-07b87a38869a",
  NUEVA_ESPERANZA: "01a1b5a4-1f55-72f2-9967-31f121e72497",
  SAMAN_CHICO: "01a2f0c1-3a10-7c21-8a41-5d2e7b9c1f01",
  LA_NORIA: "01a2f0c1-3a45-7d32-9b52-6e3f8cad2f02",
  MONTERON: "01a2f0c1-3a7a-7e43-ac63-7f4a9dbe3f03",
  GOLONDRINAS: "01a2f0c1-3aaf-7f54-bd74-805baecf4f04",
  MALLARES: "01a2f0c1-3ae4-7065-8e85-916cbfd05f05",
  EL_YUCAL: "01a2f0c1-3b19-7176-9f96-a20dd0e16f06",
  /* Los barrios de La Noria (Thony, 2026-12-10). */
  LN_FUERZA_CELESTE: "01a3c2d0-4b10-7a01-8c11-1f2e3d4c5b01",
  LN_ESTRELLA_ROJA: "01a3c2d0-4b45-7a02-9c22-2f3e4d5c6b02",
  LN_JUVENTUD_UNIDA: "01a3c2d0-4b7a-7a03-ac33-3f4e5d6c7b03",
  LN_PLAZA: "01a3c2d0-4baf-7a04-bc44-4f5e6d7c8b04",
  LN_BARRIO_NORTE: "01a3c2d0-4be4-7a05-8c55-5f6e7d8c9b05",
} as const;

const barrio = (
  populatedCenterId: TPopulatedCenterId,
  id: string,
  name: string,
  prefix: string,
  mapCenter?: IMapCenter,
): INeighborhood => ({
  id,
  name,
  prefix,
  populatedCenterId,
  isWholeCenter: false,
  mapCenter,
});

const samanBarrio = (id: string, name: string, prefix: string, mapCenter: IMapCenter): INeighborhood =>
  barrio(POPULATED_CENTER_IDS.SAMAN, id, name, prefix, mapCenter);

/* Sin el punto de cada barrio: el mapa abre en el del pueblo. El código lleva «LN-» delante (LN-FC-0001). */
const laNoriaBarrio = (id: string, name: string, initials: string): INeighborhood =>
  barrio(POPULATED_CENTER_IDS.LA_NORIA, id, name, `LN-${initials}`);

const wholeCenter = (
  id: string,
  populatedCenterId: TPopulatedCenterId,
  prefix: string,
  isRetired = false,
): INeighborhood => ({
  id,
  name: POPULATED_CENTERS.find((center) => center.id === populatedCenterId)?.name ?? prefix,
  prefix,
  populatedCenterId,
  isWholeCenter: true,
  isRetired,
});

/** En el orden en que se muestran en los selects: los barrios de Samán y después los otros pueblos. */
export const NEIGHBORHOODS: readonly INeighborhood[] = [
  samanBarrio(NEIGHBORHOOD_IDS.SANTA_ROSA, "Santa Rosa", "SR", pointAt(-4.834275, -80.762847)),
  samanBarrio(NEIGHBORHOOD_IDS.RAMON_CASTILLA, "Ramón Castilla", "RC", pointAt(-4.83659, -80.763904)),
  samanBarrio(NEIGHBORHOOD_IDS.MARIA_AUXILIADORA, "María Auxiliadora", "MA", pointAt(-4.840593, -80.767739)),
  samanBarrio(NEIGHBORHOOD_IDS.EL_PATIO, "El Patio", "EP", pointAt(-4.834403, -80.754629)),
  samanBarrio(NEIGHBORHOOD_IDS.NUEVA_ESPERANZA, "Nueva Esperanza", "NE", pointAt(-4.83133, -80.761169)),
  wholeCenter(NEIGHBORHOOD_IDS.SAMAN_CHICO, POPULATED_CENTER_IDS.SAMAN_CHICO, "SCH"),
  /* Antes de sus barrios, La Noria era una sola zona: queda para lo ya registrado (LN-0001). */
  wholeCenter(NEIGHBORHOOD_IDS.LA_NORIA, POPULATED_CENTER_IDS.LA_NORIA, "LN", true),
  laNoriaBarrio(NEIGHBORHOOD_IDS.LN_FUERZA_CELESTE, "Fuerza Celeste", "FC"),
  laNoriaBarrio(NEIGHBORHOOD_IDS.LN_ESTRELLA_ROJA, "Estrella Roja", "ER"),
  laNoriaBarrio(NEIGHBORHOOD_IDS.LN_JUVENTUD_UNIDA, "Juventud Unida", "JU"),
  laNoriaBarrio(NEIGHBORHOOD_IDS.LN_PLAZA, "Plaza", "PZ"),
  laNoriaBarrio(NEIGHBORHOOD_IDS.LN_BARRIO_NORTE, "Barrio Norte", "BN"),
  wholeCenter(NEIGHBORHOOD_IDS.MONTERON, POPULATED_CENTER_IDS.MONTERON, "MO"),
  wholeCenter(NEIGHBORHOOD_IDS.GOLONDRINAS, POPULATED_CENTER_IDS.GOLONDRINAS, "GO"),
  wholeCenter(NEIGHBORHOOD_IDS.MALLARES, POPULATED_CENTER_IDS.MALLARES, "MLL"),
  wholeCenter(NEIGHBORHOOD_IDS.EL_YUCAL, POPULATED_CENTER_IDS.EL_YUCAL, "EY"),
];

const NEIGHBORHOODS_BY_ID = new Map(NEIGHBORHOODS.map((neighborhood) => [neighborhood.id, neighborhood]));
const POPULATED_CENTERS_BY_ID = new Map(POPULATED_CENTERS.map((center) => [center.id, center]));

export const NEIGHBORHOOD_INVALID_MESSAGE = "Elige un barrio de la lista.";
export const POPULATED_CENTER_REQUIRED_MESSAGE = "Elige el centro poblado.";

export const isKnownNeighborhood = (id: string): boolean => NEIGHBORHOODS_BY_ID.has(id);

export const isKnownPopulatedCenter = (id: string): id is TPopulatedCenterId =>
  POPULATED_CENTERS_BY_ID.has(id as TPopulatedCenterId);

/** El barrio de un ID; `null` si no tiene o si el ID no es de la lista. */
export const neighborhoodOf = (id: string | null): INeighborhood | null =>
  (id ? NEIGHBORHOODS_BY_ID.get(id) : undefined) ?? null;

export const populatedCenterById = (id: string | null): IPopulatedCenter | null =>
  (id ? POPULATED_CENTERS_BY_ID.get(id as TPopulatedCenterId) : undefined) ?? null;

/** El centro poblado de un barrio o zona; `null` si no tiene. */
export const populatedCenterOf = (neighborhoodId: string | null): IPopulatedCenter | null =>
  populatedCenterById(neighborhoodOf(neighborhoodId)?.populatedCenterId ?? null);

/** Los barrios o la zona única de un pueblo, con la zona retirada: para filtrar y para el Excel. */
export const neighborhoodsOf = (populatedCenterId: string): INeighborhood[] =>
  NEIGHBORHOODS.filter((neighborhood) => neighborhood.populatedCenterId === populatedCenterId);

/** Los que se pueden elegir al registrar: sin la zona retirada. */
export const selectableNeighborhoodsOf = (populatedCenterId: string): INeighborhood[] =>
  neighborhoodsOf(populatedCenterId).filter((neighborhood) => !neighborhood.isRetired);

/** Si el pueblo se divide en barrios (Samán y La Noria): ahí se pregunta el barrio. */
export const hasNeighborhoods = (populatedCenterId: string): boolean =>
  neighborhoodsOf(populatedCenterId).some((neighborhood) => !neighborhood.isWholeCenter);

/** La zona única de un pueblo sin barrios; `null` si el pueblo tiene barrios. */
export const wholeCenterZoneOf = (populatedCenterId: string): INeighborhood | null =>
  hasNeighborhoods(populatedCenterId)
    ? null
    : (neighborhoodsOf(populatedCenterId).find((neighborhood) => neighborhood.isWholeCenter) ?? null);

/** Cómo se lista en filtros y en el Excel: la zona retirada, como «La Noria (sin barrio)». */
export const neighborhoodLabelOf = (neighborhood: INeighborhood): string =>
  neighborhood.isRetired ? `${neighborhood.name} (sin barrio)` : neighborhood.name;

/** Cómo se llama el dato en una fila de detalle: «Centro poblado» para la zona de un pueblo, si no «Barrio». */
export const placeLabelOf = (neighborhoodId: string | null): "Centro poblado" | "Barrio" =>
  neighborhoodOf(neighborhoodId)?.isWholeCenter ? "Centro poblado" : "Barrio";

/** Donde abre el mapa para marcar una casa: el punto del barrio, si no el del pueblo; sin nada, todos. */
export const mapCenterOf = (neighborhoodId: string | null): IMapCenter =>
  neighborhoodOf(neighborhoodId)?.mapCenter ?? populatedCenterOf(neighborhoodId)?.mapCenter ?? ALL_CENTERS_MAP_CENTER;
