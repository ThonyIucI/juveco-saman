import type { createDb } from "@juveco/db";
import { dwellings } from "@juveco/db/schema/dwellings";
import { DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE, formatDwellingCode } from "@juveco/shared/dwellings";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { eq, max } from "drizzle-orm";

import { badRequest } from "./errors";

type TDb = ReturnType<typeof createDb>;

/* El correlativo que sigue en el barrio: el máximo actual más uno. */
const nextSequenceOf = async (db: TDb, neighborhoodId: string): Promise<number> => {
  const row = await db
    .select({ last: max(dwellings.localSequence) })
    .from(dwellings)
    .where(eq(dwellings.neighborhoodId, neighborhoodId))
    .get();
  return (row?.last ?? 0) + 1;
};

/**
 * El código que le toca hoy a una vivienda nueva del barrio («SR-0001»). Lo usan el alta de
 * viviendas y la aprobación de solicitudes del formulario público.
 */
export const nextCodeOf = async (db: TDb, neighborhoodId: string): Promise<{ sequence: number; code: string }> => {
  const neighborhood = neighborhoodOf(neighborhoodId);
  if (!neighborhood) {
    throw badRequest(DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE);
  }
  const sequence = await nextSequenceOf(db, neighborhoodId);
  return { sequence, code: formatDwellingCode(neighborhood.prefix, sequence) };
};
