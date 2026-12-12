import {
  NEIGHBORHOODS,
  type TPopulatedCenterId,
  hasNeighborhoods,
  neighborhoodLabelOf,
  neighborhoodsOf,
} from "@juveco/shared/neighborhoods";

import type { IOption } from "@/common/components/select";

export interface IPlaceFilter {
  label: string;
  options: IOption[];
}

/**
 * El filtro de lugar según el pueblo elegido en el menú (2026-11-30). En Samán van sus barrios.
 * Con «Todos» van los barrios de Samán y los otros pueblos. En un pueblo sin barrios no hay nada
 * que elegir: `null`, y el filtro no se muestra.
 */
/** «Todos»: los barrios de Samán y los otros pueblos (también para las ventas, que no van por pueblo). */
export const ALL_PLACES_FILTER: IPlaceFilter = {
  label: "Centro poblado o barrio",
  options: NEIGHBORHOODS.map((neighborhood) => ({ value: neighborhood.id, label: neighborhoodLabelOf(neighborhood) })),
};

export const placeFilterOf = (populatedCenterId: TPopulatedCenterId | null): IPlaceFilter | null => {
  if (populatedCenterId === null) {
    return ALL_PLACES_FILTER;
  }
  if (!hasNeighborhoods(populatedCenterId)) {
    return null;
  }
  return {
    label: "Barrio",
    /* Con «La Noria (sin barrio)»: así se encuentra lo registrado antes de sus barrios. */
    options: neighborhoodsOf(populatedCenterId).map((neighborhood) => ({
      value: neighborhood.id,
      label: neighborhoodLabelOf(neighborhood),
    })),
  };
};
