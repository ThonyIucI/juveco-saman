/**
 * Viviendas del empadronamiento. La vivienda es la casa física: su código lleva las iniciales
 * del barrio y un correlativo por barrio («SR-0001»). El número de medidor de luz es un dato
 * aparte, opcional y repetible (un medidor puede alimentar varias casas).
 *
 * Todo es dato **actual**, sin historial. El estado y el material son listas fijas con su
 * etiqueta: renombrarlas no toca el resto.
 */
import type { ICensusEventResource } from "./census-events";
import type { ICompleteness } from "./completeness";
import type { IFamilyResource } from "./families";
import type { INeighborhood } from "./neighborhoods";
import type { IPhone } from "./phones";
import type { EUserCondition } from "./user-profiles";

export const DWELLING_METER_MAX_LENGTH = 20;
export const DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH = 120;
/* Techo y piso: el mismo largo que el de las paredes. */
export const DWELLING_MATERIAL_OTHER_MAX_LENGTH = DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH;
/* Dirección o referencia: el largo de «concepto». */
export const DWELLING_ADDRESS_MAX_LENGTH = 160;
export const DWELLING_TEXT_MAX_LENGTH = 500;
export const DWELLING_COORDINATE_DECIMALS = 6;

export const DWELLING_CODE_DIGITS = 4;

export const DWELLING_LATITUDE_RANGE = { min: -90, max: 90 } as const;
export const DWELLING_LONGITUDE_RANGE = { min: -180, max: 180 } as const;

/* Sirve para los dos selects: sin pueblo, o en Samán sin barrio. */
export const DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE = "Elige el centro poblado y, si tiene, el barrio.";
export const DWELLING_NEIGHBORHOOD_SUPERADMIN_MESSAGE = "Solo el superadmin puede cambiar el barrio de una vivienda.";
export const DWELLING_METER_LENGTH_MESSAGE = "El medidor va hasta 20 caracteres.";
/* Lo confunden con el lote (Thony, 2026-12-13): el del medidor es largo, el del lote casi nunca pasa de 3 cifras. */
export const DWELLING_METER_MIN_DIGITS = 4;
export const DWELLING_METER_SHORT_MESSAGE =
  "Ese número es muy corto, quizá es el lote. El del medidor es más largo, como 10991111: está en el medidor y en el recibo de luz.";
/* Ayuda junto al campo, en el panel y en el formulario público. */
export const DWELLING_METER_HELP =
  "Es el número largo (como 10991111) que está en el medidor y en el recibo de luz. No es el número del lote.";

/** `true` si escribió algo con menos de 4 cifras. Vacío no cuenta: el medidor es opcional. */
export const isMeterNumberTooShort = (value: string): boolean => {
  const trimmed = value.trim();
  return trimmed !== "" && (trimmed.match(/\d/g)?.length ?? 0) < DWELLING_METER_MIN_DIGITS;
};
export const DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE = "Especifica el material de las paredes.";
export const DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE = "El material va hasta 120 caracteres.";
export const DWELLING_ROOF_MATERIAL_OTHER_REQUIRED_MESSAGE = "Especifica el material del techo.";
export const DWELLING_FLOOR_MATERIAL_OTHER_REQUIRED_MESSAGE = "Especifica el material del piso.";
export const DWELLING_ADDRESS_LENGTH_MESSAGE = "La dirección va hasta 160 caracteres.";
export const DWELLING_TEXT_LENGTH_MESSAGE = "El texto va hasta 500 letras.";
export const DWELLING_LATITUDE_INVALID_MESSAGE = "La latitud va entre -90 y 90.";
export const DWELLING_LONGITUDE_INVALID_MESSAGE = "La longitud va entre -180 y 180.";
export const DWELLING_COORDINATES_PAIR_MESSAGE = "Escribe la latitud y la longitud juntas.";
export const DWELLING_STATUS_INVALID_MESSAGE = "Elige el estado de la vivienda.";
export const DWELLING_MATERIAL_INVALID_MESSAGE = "Elige un material de la lista.";

export const dwellingHasFamiliesMessage = (code: string): string =>
  `La vivienda ${code} tiene familias: primero elimínalas.`;

export const dwellingCodeTakenMessage = (expectedCode: string, nextCode: string): string =>
  `El código ${expectedCode} ya lo tomó otra vivienda. Ahora le toca ${nextCode}: confirma de nuevo.`;

export const meterAlreadyUsedMessage = (codes: readonly string[]): string =>
  `Este medidor ya está en ${codes.join(", ")}. Puedes seguir si comparten medidor.`;

/** «SR» + 1 → «SR-0001». */
export const formatDwellingCode = (prefix: string, sequence: number): string =>
  `${prefix}-${String(sequence).padStart(DWELLING_CODE_DIGITS, "0")}`;

/**
 * Estado actual de la vivienda; el primero es el valor por defecto. Las de daño son las de la
 * ficha de empadronamiento (Thony, 2026-12-01): «Muy afectada» se quitó y pasó a «Afectada».
 */
export enum EDwellingStatus {
  NONE = "NONE",
  AFFECTED = "AFFECTED",
  UNINHABITABLE = "UNINHABITABLE",
  DESTROYED = "DESTROYED",
}

export const dwellingStatusLabels: Record<EDwellingStatus, string> = {
  [EDwellingStatus.NONE]: "Sin daño",
  [EDwellingStatus.AFFECTED]: "Afectada",
  [EDwellingStatus.UNINHABITABLE]: "Inhabitable",
  [EDwellingStatus.DESTROYED]: "Destruida",
};

export const DEFAULT_DWELLING_STATUS = EDwellingStatus.NONE;

/** De más daño a menos: para listar primero las más afectadas (Thony, 2026-12-09). */
export const DWELLING_STATUS_SEVERITY: Record<EDwellingStatus, number> = {
  [EDwellingStatus.DESTROYED]: 3,
  [EDwellingStatus.UNINHABITABLE]: 2,
  [EDwellingStatus.AFFECTED]: 1,
  [EDwellingStatus.NONE]: 0,
};

export const isDwellingStatus = (value: string): value is EDwellingStatus => value in dwellingStatusLabels;

/** Material predominante de las paredes, con la lista del censo del INEI. */
export enum EWallMaterial {
  BRICK_OR_CEMENT_BLOCK = "BRICK_OR_CEMENT_BLOCK",
  STONE_OR_ASHLAR_WITH_LIME = "STONE_OR_ASHLAR_WITH_LIME",
  ADOBE = "ADOBE",
  TAPIA = "TAPIA",
  QUINCHA = "QUINCHA",
  STONE_WITH_MUD = "STONE_WITH_MUD",
  WOOD = "WOOD",
  PLYWOOD_OR_CALAMINA_OR_MAT = "PLYWOOD_OR_CALAMINA_OR_MAT",
  OTHER = "OTHER",
}

export const wallMaterialLabels: Record<EWallMaterial, string> = {
  [EWallMaterial.BRICK_OR_CEMENT_BLOCK]: "Ladrillo o bloque de cemento",
  [EWallMaterial.STONE_OR_ASHLAR_WITH_LIME]: "Piedra o sillar con cal o cemento",
  [EWallMaterial.ADOBE]: "Adobe",
  [EWallMaterial.TAPIA]: "Tapia",
  [EWallMaterial.QUINCHA]: "Quincha (caña con barro)",
  [EWallMaterial.STONE_WITH_MUD]: "Piedra con barro",
  [EWallMaterial.WOOD]: "Madera",
  [EWallMaterial.PLYWOOD_OR_CALAMINA_OR_MAT]: "Triplay, calamina o estera",
  [EWallMaterial.OTHER]: "Otro",
};

export const isWallMaterial = (value: string): value is EWallMaterial => value in wallMaterialLabels;

/** Material predominante del techo, con la lista del censo del INEI (ficha, 2026-12-01). */
export enum ERoofMaterial {
  CONCRETE = "CONCRETE",
  WOOD = "WOOD",
  TILES = "TILES",
  CALAMINA_OR_FIBER_CEMENT = "CALAMINA_OR_FIBER_CEMENT",
  CANE_OR_MAT_WITH_MUD = "CANE_OR_MAT_WITH_MUD",
  PLYWOOD_OR_MAT = "PLYWOOD_OR_MAT",
  STRAW_OR_LEAVES = "STRAW_OR_LEAVES",
  OTHER = "OTHER",
}

export const roofMaterialLabels: Record<ERoofMaterial, string> = {
  [ERoofMaterial.CONCRETE]: "Concreto armado",
  [ERoofMaterial.WOOD]: "Madera",
  [ERoofMaterial.TILES]: "Tejas",
  [ERoofMaterial.CALAMINA_OR_FIBER_CEMENT]: "Calamina, fibrocemento o similares",
  [ERoofMaterial.CANE_OR_MAT_WITH_MUD]: "Caña o estera con torta de barro o cemento",
  [ERoofMaterial.PLYWOOD_OR_MAT]: "Triplay, estera o carrizo",
  [ERoofMaterial.STRAW_OR_LEAVES]: "Paja, hojas de palmera o similares",
  [ERoofMaterial.OTHER]: "Otro",
};

export const isRoofMaterial = (value: string): value is ERoofMaterial => value in roofMaterialLabels;

/** Material predominante del piso, con la lista del censo del INEI (ficha, 2026-12-01). */
export enum EFloorMaterial {
  EARTH = "EARTH",
  CEMENT = "CEMENT",
  TILES = "TILES",
  PARQUET = "PARQUET",
  WOOD = "WOOD",
  VINYL = "VINYL",
  OTHER = "OTHER",
}

export const floorMaterialLabels: Record<EFloorMaterial, string> = {
  [EFloorMaterial.EARTH]: "Tierra",
  [EFloorMaterial.CEMENT]: "Cemento",
  [EFloorMaterial.TILES]: "Losetas, terrazos o cerámicos",
  [EFloorMaterial.PARQUET]: "Parquet o madera pulida",
  [EFloorMaterial.WOOD]: "Madera (pona, tornillo, etc.)",
  [EFloorMaterial.VINYL]: "Láminas asfálticas o vinílicos",
  [EFloorMaterial.OTHER]: "Otro",
};

export const isFloorMaterial = (value: string): value is EFloorMaterial => value in floorMaterialLabels;

/**
 * De dónde saca el agua la vivienda (Thony, 2026-12-08). Basada en «abastecimiento de agua» del
 * censo del INEI, con lo de la zona: la red de la JASS del caserío, la de EPS Grau y la compra
 * a cisterna.
 */
export enum EWaterSource {
  JASS_NETWORK = "JASS_NETWORK",
  EPS_NETWORK = "EPS_NETWORK",
  PUBLIC_TAP = "PUBLIC_TAP",
  TANKER = "TANKER",
  WELL = "WELL",
  RIVER = "RIVER",
  NEIGHBOR = "NEIGHBOR",
  OTHER = "OTHER",
}

export const waterSourceLabels: Record<EWaterSource, string> = {
  [EWaterSource.JASS_NETWORK]: "Red de la JASS",
  [EWaterSource.EPS_NETWORK]: "Red pública de EPS Grau",
  [EWaterSource.PUBLIC_TAP]: "Pilón o pileta de uso público",
  [EWaterSource.TANKER]: "Compra a camión cisterna",
  [EWaterSource.WELL]: "Pozo",
  [EWaterSource.RIVER]: "Río, canal, acequia o manantial",
  [EWaterSource.NEIGHBOR]: "Del vecino",
  [EWaterSource.OTHER]: "Otro",
};

export const isWaterSource = (value: string): value is EWaterSource => value in waterSourceLabels;

export const DWELLING_WATER_SOURCE_INVALID_MESSAGE = "Elige de dónde sacan el agua.";
export const DWELLING_WATER_SOURCE_OTHER_REQUIRED_MESSAGE = "Especifica de dónde sacan el agua.";

/** «Sí» / «No» para la luz propia; las solicitudes de antes del campo (2026-12-08) no lo traen. */
export const electricityText = (hasElectricity: boolean | undefined): string | null =>
  hasElectricity === undefined ? null : hasElectricity ? "Sí" : "No";

/* Paredes, techo, piso y agua comparten el valor «OTHER»: con él se muestra lo que se especificó. */
const OTHER_MATERIAL: string = "OTHER";

const materialText = <TMaterial extends string>(
  labels: Record<TMaterial, string>,
  material: TMaterial | null,
  other: string | null,
): string | null => {
  if (!material) {
    return null;
  }
  return material === OTHER_MATERIAL && other ? other : labels[material];
};

/** Lo que se muestra como material de las paredes: con «Otro», lo que se especificó. */
export const wallMaterialText = (material: EWallMaterial | null, other: string | null): string | null =>
  materialText(wallMaterialLabels, material, other);

export const roofMaterialText = (material: ERoofMaterial | null, other: string | null): string | null =>
  materialText(roofMaterialLabels, material, other);

export const floorMaterialText = (material: EFloorMaterial | null, other: string | null): string | null =>
  materialText(floorMaterialLabels, material, other);

export const waterSourceText = (source: EWaterSource | null, other: string | null): string | null =>
  materialText(waterSourceLabels, source, other);

/** «Sí» / «No» / `null` para la vivienda propia. */
export const ownershipText = (isOwned: boolean | null): string | null =>
  isOwned === null ? null : isOwned ? "Sí" : "No";

/** El enlace de Google Maps armado con las coordenadas; `null` sin ubicación. */
export const mapsUrlOf = (latitude: number | null, longitude: number | null): string | null =>
  latitude !== null && longitude !== null ? `https://www.google.com/maps?q=${latitude},${longitude}` : null;

/** Lo que se escribe en el formulario de una vivienda. El barrio solo viaja al crear. */
export interface IDwellingInput {
  /** `null` = sin medidor. */
  meterNumber: string | null;
  /**
   * `false` = «No tiene luz propia» (Thony, 2026-12-08): entonces no hay medidor. Las solicitudes
   * de antes no lo traen.
   */
  hasElectricity: boolean;
  /** De dónde sacan el agua; `null` = no se sabe. */
  waterSource: EWaterSource | null;
  /** Solo con «Otro» (máx. 120). */
  waterSourceOther: string | null;
  /** Dirección o referencia escrita (máx. 160); la ubicación exacta es el pin. */
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: EDwellingStatus;
  wallMaterial: EWallMaterial | null;
  /** Solo con material «Otro»: qué material es (máx. 120). */
  wallMaterialOther: string | null;
  roofMaterial: ERoofMaterial | null;
  roofMaterialOther: string | null;
  floorMaterial: EFloorMaterial | null;
  floorMaterialOther: string | null;
  /** Vivienda propia; `null` = no se sabe. */
  isOwned: boolean | null;
  note: string | null;
}

/**
 * Al editar. El barrio solo lo cambia el superadmin, para corregir uno mal llenado (Thony,
 * 2026-12-01): la vivienda recibe el código que sigue en el barrio nuevo.
 */
export interface IDwellingUpdateInput extends IDwellingInput {
  neighborhoodId?: string;
}

export interface IDwellingCreateInput extends IDwellingInput {
  neighborhoodId: string;
  /** El código que se le mostró a quien confirma: si otro lo ocupó, la API responde 409. */
  expectedCode: string;
}

/**
 * Grupos de edad que se filtran en la lista (Thony, 2026-11-29): las ayudas suelen ir a niños
 * pequeños y a adultos mayores.
 */
export enum EAgeGroup {
  UNDER_FIVE = "UNDER_FIVE",
  SENIOR = "SENIOR",
}

export const ageGroupLabels: Record<EAgeGroup, string> = {
  [EAgeGroup.UNDER_FIVE]: "Niños menores de 5 años",
  [EAgeGroup.SENIOR]: "Adultos mayores (65 o más)",
};

const UNDER_FIVE_LIMIT = 5;
const SENIOR_MIN_AGE = 65;

/** El grupo de una edad, o `null` si no entra en ninguno. */
export const ageGroupOf = (age: number): EAgeGroup | null =>
  age < UNDER_FIVE_LIMIT ? EAgeGroup.UNDER_FIVE : age >= SENIOR_MIN_AGE ? EAgeGroup.SENIOR : null;

const ADULT_MIN_AGE = 18;

/**
 * Cuántas personas hay por edad, para el resumen del mapa (Thony, 2026-11-29): los menores de 5
 * aparte por ser los más críticos. Quien no tiene fecha de nacimiento va en `unknown`.
 */
export interface IDwellingAgeCounts {
  underFive: number;
  children: number;
  adults: number;
  seniors: number;
  unknown: number;
}

export const EMPTY_AGE_COUNTS: IDwellingAgeCounts = { underFive: 0, children: 0, adults: 0, seniors: 0, unknown: 0 };

export const ageCountLabels: Record<keyof IDwellingAgeCounts, string> = {
  underFive: "Menores de 5 años",
  children: "Niños (5 a 17)",
  adults: "Adultos (18 a 64)",
  seniors: "Adultos mayores (65 o más)",
  unknown: "Sin fecha de nacimiento",
};

/** En qué casillero de `IDwellingAgeCounts` va una edad (`null` = sin fecha). */
export const ageCountKeyOf = (age: number | null): keyof IDwellingAgeCounts => {
  if (age === null) {
    return "unknown";
  }
  if (age < UNDER_FIVE_LIMIT) {
    return "underFive";
  }
  if (age < ADULT_MIN_AGE) {
    return "children";
  }
  return age < SENIOR_MIN_AGE ? "adults" : "seniors";
};

/** Una vivienda en la lista. */
export interface IDwellingResource extends IDwellingInput {
  id: string;
  /** «SR-0001». */
  code: string;
  neighborhood: INeighborhood;
  familyCount: number;
  memberCount: number;
  /** Los nombres de los jefes de hogar, para reconocerla en la lista. */
  headNames: string[];
  /** Los mismos jefes, en el mismo orden, con primer nombre y primer apellido («Carlos Escobar»). */
  headShortNames: string[];
  /** Los nombres de todos sus integrantes: el buscador los encuentra. */
  memberNames: string[];
  /** Las condiciones que tiene alguno de sus integrantes (gestante, discapacidad…), sin repetir. */
  conditions: EUserCondition[];
  /** Los grupos de edad que hay entre sus integrantes. */
  ageGroups: EAgeGroup[];
  /**
   * La vivienda tiene a quién avisar (Thony, 2026-12-14): algún integrante de cualquier familia con
   * celular, algún contacto alternativo o el celular de quien llenó la ficha.
   */
  hasContact: boolean;
  /** Los apellidos del jefe(a) de la primera familia («Farias Urbina»); `null` sin jefe(a). */
  familyName: string | null;
  /** Cuántas gestantes hay. */
  pregnantCount: number;
  /** Sus integrantes por edad. */
  ageCounts: IDwellingAgeCounts;
  photoCount: number;
  /** Cuánto de la ficha está lleno y qué falta (Thony, 2026-12-13). */
  completeness: ICompleteness;
  /**
   * Quién se responsabiliza: quien la registró en el panel o, si vino del formulario público,
   * quien aprobó la solicitud. `null` en las antiguas del panel (Thony, 2026-12-13).
   */
  registeredByName: string | null;
  /** De dónde salió: quién la llenó, la aprobó o la registró, y cuándo; lo más antiguo primero. */
  history: ICensusEventResource[];
  createdAt: string;
}

/**
 * Quien llenó la encuesta pública de la que salió la vivienda. Es la primera opción para mandarle
 * el resumen por WhatsApp: hay jefes cuyo número no tiene WhatsApp (Thony, 2026-11-30).
 */
export interface IDwellingSubmitter {
  name: string;
  phone: IPhone | null;
}

/** Una vivienda con sus familias e integrantes. */
export interface IDwellingDetailResource extends IDwellingResource {
  families: IFamilyResource[];
  /** `null` si se registró desde el panel, no por la encuesta pública. */
  submitter: IDwellingSubmitter | null;
}

/** Otra vivienda que ya tiene ese medidor. */
export interface IMeterMatchResource {
  id: string;
  code: string;
}
