import type { IDwellingResource } from "@juveco/shared/dwellings";

/** Una vivienda con ubicación: la única que puede ir en el mapa. */
export interface ILocatedDwelling extends IDwellingResource {
  latitude: number;
  longitude: number;
}

export const isLocated = (dwelling: IDwellingResource): dwelling is ILocatedDwelling =>
  dwelling.latitude !== null && dwelling.longitude !== null;

/**
 * Cómo se llama en el mapa (Thony, 2026-11-29): la familia, «Farias Urbina»; con más familias,
 * «Farias Urbina +1». Sin jefe(a) todavía, su código.
 */
export const dwellingMapName = (dwelling: IDwellingResource): string => {
  if (!dwelling.familyName) {
    return dwelling.code;
  }
  const others = dwelling.familyCount - 1;
  return others > 0 ? `${dwelling.familyName} +${others}` : dwelling.familyName;
};
