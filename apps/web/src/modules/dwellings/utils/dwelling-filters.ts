import { type EFollowUpStatus, followUpStatusOf } from "@juveco/shared/census-events";
import type { EAgeGroup, EDwellingStatus, EWallMaterial, IDwellingResource } from "@juveco/shared/dwellings";
import type { EUserCondition } from "@juveco/shared/user-profiles";

/** Datos que le faltan a una vivienda: para salir a completarlos. */
export enum EMissingData {
  LOCATION = "LOCATION",
  CONTACT = "CONTACT",
  PHOTOS = "PHOTOS",
}

export const missingDataLabels: Record<EMissingData, string> = {
  [EMissingData.LOCATION]: "Sin ubicación",
  [EMissingData.CONTACT]: "Sin contacto",
  [EMissingData.PHOTOS]: "Sin fotos",
};

/**
 * Filtros de la lista de viviendas (Thony, 2026-11-29). Cada uno admite varias opciones: dentro de
 * un filtro basta con cumplir una («afectada» o «muy afectada»); entre filtros, todos a la vez
 * (de Samán Centro **y** afectada). Vacío es «todas».
 */
export interface IDwellingFilters {
  term: string;
  neighborhoodIds: string[];
  statuses: EDwellingStatus[];
  wallMaterials: EWallMaterial[];
  conditions: EUserCondition[];
  ageGroups: EAgeGroup[];
  missing: EMissingData[];
  /** Sin enviar / enviada a la municipalidad / atendida (Thony, 2026-12-13). */
  followUps: EFollowUpStatus[];
}

export const EMPTY_DWELLING_FILTERS: IDwellingFilters = {
  term: "",
  neighborhoodIds: [],
  statuses: [],
  wallMaterials: [],
  conditions: [],
  ageGroups: [],
  missing: [],
  followUps: [],
};

/** Cuántos filtros hay puestos (sin contar el buscador), para el globo del botón de filtros. */
export const countActiveDwellingFilters = ({ term: _term, ...filters }: IDwellingFilters): number =>
  Object.values(filters).filter((values) => (values as unknown[]).length > 0).length;

/* Sin tildes ni mayúsculas: «perez» encuentra «Pérez». */
const normalize = (text: string): string => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const matchesTerm = (dwelling: IDwellingResource, term: string): boolean => {
  const needle = normalize(term.trim());
  if (!needle) {
    return true;
  }
  return [dwelling.code, dwelling.meterNumber ?? "", ...dwelling.memberNames].some((text) =>
    normalize(text).includes(needle),
  );
};

const isMissing = (dwelling: IDwellingResource, data: EMissingData): boolean => {
  if (data === EMissingData.LOCATION) {
    return dwelling.latitude === null || dwelling.longitude === null;
  }
  if (data === EMissingData.CONTACT) {
    return !dwelling.hasContact;
  }
  return dwelling.photoCount === 0;
};

/* Sin opciones elegidas, pasa todo; con opciones, basta con cumplir una. */
const anyOf = <TValue>(chosen: TValue[], matches: (value: TValue) => boolean): boolean =>
  chosen.length === 0 || chosen.some(matches);

export const matchesDwellingFilters = (dwelling: IDwellingResource, filters: IDwellingFilters): boolean =>
  matchesTerm(dwelling, filters.term) &&
  anyOf(filters.neighborhoodIds, (id) => dwelling.neighborhood.id === id) &&
  anyOf(filters.statuses, (status) => dwelling.status === status) &&
  anyOf(filters.wallMaterials, (material) => dwelling.wallMaterial === material) &&
  anyOf(filters.conditions, (condition) => dwelling.conditions.includes(condition)) &&
  anyOf(filters.ageGroups, (group) => dwelling.ageGroups.includes(group)) &&
  anyOf(filters.missing, (data) => isMissing(dwelling, data)) &&
  anyOf(filters.followUps, (status) => followUpStatusOf(dwelling.history) === status);
