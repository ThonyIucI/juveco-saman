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
} as const;

export type TPopulatedCenterId = (typeof POPULATED_CENTER_IDS)[keyof typeof POPULATED_CENTER_IDS];

export interface IPopulatedCenter {
  id: TPopulatedCenterId;
  name: string;
  /** Donde abre el mapa para marcar una casa de este pueblo a mano. */
  mapCenter: IMapCenter;
}

/*
  Plaza de Marcavelica, la capital del distrito: los seis pueblos quedan a pocos kilómetros. Cuando
  se tenga el punto de cada pueblo, va en su `mapCenter` con zoom 16.
*/
const DISTRICT_MAP_CENTER: IMapCenter = { latitude: -4.8778, longitude: -80.7053, zoom: 13 };

/** En el orden en que se muestran: Samán primero, que es donde empezó el padrón. */
export const POPULATED_CENTERS: readonly IPopulatedCenter[] = [
  { id: POPULATED_CENTER_IDS.SAMAN, name: "Samán", mapCenter: DISTRICT_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.SAMAN_CHICO, name: "Samán Chico", mapCenter: DISTRICT_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.LA_NORIA, name: "La Noria", mapCenter: DISTRICT_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.MONTERON, name: "Monterón", mapCenter: DISTRICT_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.GOLONDRINAS, name: "Golondrinas", mapCenter: DISTRICT_MAP_CENTER },
  { id: POPULATED_CENTER_IDS.MALLARES, name: "Mallares", mapCenter: DISTRICT_MAP_CENTER },
];

export interface INeighborhood {
  id: string;
  name: string;
  /** Iniciales para el código de vivienda («SR» → «SR-0001»). Solo en la constante, no en la base. */
  prefix: string;
  populatedCenterId: TPopulatedCenterId;
  /** Zona única de un pueblo sin barrios conocidos: se llama como el pueblo. */
  isWholeCenter: boolean;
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
} as const;

const samanBarrio = (id: string, name: string, prefix: string): INeighborhood => ({
  id,
  name,
  prefix,
  populatedCenterId: POPULATED_CENTER_IDS.SAMAN,
  isWholeCenter: false,
});

const wholeCenter = (id: string, populatedCenterId: TPopulatedCenterId, prefix: string): INeighborhood => ({
  id,
  name: POPULATED_CENTERS.find((center) => center.id === populatedCenterId)?.name ?? prefix,
  prefix,
  populatedCenterId,
  isWholeCenter: true,
});

/** En el orden en que se muestran en los selects: los barrios de Samán y después los otros pueblos. */
export const NEIGHBORHOODS: readonly INeighborhood[] = [
  samanBarrio(NEIGHBORHOOD_IDS.SANTA_ROSA, "Santa Rosa", "SR"),
  samanBarrio(NEIGHBORHOOD_IDS.RAMON_CASTILLA, "Ramón Castilla", "RC"),
  samanBarrio(NEIGHBORHOOD_IDS.MARIA_AUXILIADORA, "María Auxiliadora", "MA"),
  samanBarrio(NEIGHBORHOOD_IDS.EL_PATIO, "El Patio", "EP"),
  samanBarrio(NEIGHBORHOOD_IDS.NUEVA_ESPERANZA, "Nueva Esperanza", "NE"),
  wholeCenter(NEIGHBORHOOD_IDS.SAMAN_CHICO, POPULATED_CENTER_IDS.SAMAN_CHICO, "SCH"),
  wholeCenter(NEIGHBORHOOD_IDS.LA_NORIA, POPULATED_CENTER_IDS.LA_NORIA, "LN"),
  wholeCenter(NEIGHBORHOOD_IDS.MONTERON, POPULATED_CENTER_IDS.MONTERON, "MO"),
  wholeCenter(NEIGHBORHOOD_IDS.GOLONDRINAS, POPULATED_CENTER_IDS.GOLONDRINAS, "GO"),
  wholeCenter(NEIGHBORHOOD_IDS.MALLARES, POPULATED_CENTER_IDS.MALLARES, "MLL"),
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

/** Los barrios o la zona única de un pueblo. */
export const neighborhoodsOf = (populatedCenterId: string): INeighborhood[] =>
  NEIGHBORHOODS.filter((neighborhood) => neighborhood.populatedCenterId === populatedCenterId);

/** Si el pueblo se divide en barrios (hoy solo Samán): ahí se pregunta el barrio. */
export const hasNeighborhoods = (populatedCenterId: string): boolean =>
  neighborhoodsOf(populatedCenterId).some((neighborhood) => !neighborhood.isWholeCenter);

/** La zona única de un pueblo sin barrios; `null` si el pueblo tiene barrios. */
export const wholeCenterZoneOf = (populatedCenterId: string): INeighborhood | null =>
  neighborhoodsOf(populatedCenterId).find((neighborhood) => neighborhood.isWholeCenter) ?? null;

/** Donde abre el mapa para marcar una casa de ese barrio; sin barrio, el de Samán. */
export const mapCenterOf = (neighborhoodId: string | null): IMapCenter =>
  (populatedCenterOf(neighborhoodId) ?? POPULATED_CENTERS[0]!).mapCenter;
