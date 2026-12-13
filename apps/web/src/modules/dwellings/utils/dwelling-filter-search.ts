import { type EFollowUpStatus, followUpStatusLabels } from "@juveco/shared/census-events";
import {
  type EAgeGroup,
  type EDwellingStatus,
  type EWallMaterial,
  ageGroupLabels,
  isDwellingStatus,
  wallMaterialLabels,
} from "@juveco/shared/dwellings";
import { isKnownNeighborhood } from "@juveco/shared/neighborhoods";
import { type EUserCondition, userConditionLabels } from "@juveco/shared/user-profiles";

import { type EMissingData, type IDwellingFilters, missingDataLabels } from "@/modules/dwellings/utils/dwelling-filters";

/*
  Los filtros de la lista viajan a las fichas en la dirección (Thony, 2026-12-13): así se imprime
  justo lo que se estaba viendo y la hoja «Resumen» dice qué filtros había. Solo van los puestos.
*/
export interface IDwellingFilterSearch {
  buscar?: string;
  barrios?: string[];
  estados?: EDwellingStatus[];
  paredes?: EWallMaterial[];
  condiciones?: EUserCondition[];
  edades?: EAgeGroup[];
  falta?: EMissingData[];
  seguimiento?: EFollowUpStatus[];
}

/* Como el buscador de la lista: un nombre (120). */
const TERM_MAX_LENGTH = 120;

const listOrUndefined = <TValue>(values: TValue[]): TValue[] | undefined => (values.length > 0 ? values : undefined);

export const toDwellingFilterSearch = (filters: IDwellingFilters): IDwellingFilterSearch => ({
  buscar: filters.term.trim() || undefined,
  barrios: listOrUndefined(filters.neighborhoodIds),
  estados: listOrUndefined(filters.statuses),
  paredes: listOrUndefined(filters.wallMaterials),
  condiciones: listOrUndefined(filters.conditions),
  edades: listOrUndefined(filters.ageGroups),
  falta: listOrUndefined(filters.missing),
  seguimiento: listOrUndefined(filters.followUps),
});

const isKeyOf =
  (labels: Record<string, string>) =>
  (value: string): boolean =>
    Object.prototype.hasOwnProperty.call(labels, value);

/* Solo los valores que existen: la dirección se puede editar a mano. */
const listOf = <TValue extends string>(value: unknown, isValid: (item: string) => boolean): TValue[] | undefined =>
  listOrUndefined(
    (Array.isArray(value) ? value : []).filter(
      (item: unknown): item is TValue => typeof item === "string" && isValid(item),
    ),
  );

/* Un código como «0012» puede llegar como número. */
const termOf = (value: unknown): string | undefined => {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  return text.trim() ? text.slice(0, TERM_MAX_LENGTH) : undefined;
};

export const validateDwellingFilterSearch = (search: Record<string, unknown>): IDwellingFilterSearch => ({
  buscar: termOf(search.buscar),
  barrios: listOf<string>(search.barrios, isKnownNeighborhood),
  estados: listOf<EDwellingStatus>(search.estados, isDwellingStatus),
  paredes: listOf<EWallMaterial>(search.paredes, isKeyOf(wallMaterialLabels)),
  condiciones: listOf<EUserCondition>(search.condiciones, isKeyOf(userConditionLabels)),
  edades: listOf<EAgeGroup>(search.edades, isKeyOf(ageGroupLabels)),
  falta: listOf<EMissingData>(search.falta, isKeyOf(missingDataLabels)),
  seguimiento: listOf<EFollowUpStatus>(search.seguimiento, isKeyOf(followUpStatusLabels)),
});

export const dwellingFiltersOf = (search: IDwellingFilterSearch): IDwellingFilters => ({
  term: search.buscar ?? "",
  neighborhoodIds: search.barrios ?? [],
  statuses: search.estados ?? [],
  wallMaterials: search.paredes ?? [],
  conditions: search.condiciones ?? [],
  ageGroups: search.edades ?? [],
  missing: search.falta ?? [],
  followUps: search.seguimiento ?? [],
});
