import type { createDb } from "@juveco/db";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { users } from "@juveco/db/schema/users";
import { DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE, type IDwellingInput, formatDwellingCode } from "@juveco/shared/dwellings";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { and, eq, inArray, max } from "drizzle-orm";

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

/**
 * Pasa una vivienda a otro barrio (solo el superadmin, para corregir uno mal llenado; Thony,
 * 2026-12-01). Como el código lleva las iniciales del barrio, recibe el que sigue en el nuevo.
 * Sus integrantes que figuraban en el barrio anterior pasan con ella; los de otro barrio no se tocan.
 */
export const moveDwelling = async (
  db: TDb,
  dwelling: { id: string; neighborhoodId: string },
  neighborhoodId: string,
  changes: IDwellingInput,
): Promise<void> => {
  const { sequence } = await nextCodeOf(db, neighborhoodId);
  const memberIds = db
    .select({ id: familyMembers.userId })
    .from(familyMembers)
    .innerJoin(families, eq(families.id, familyMembers.familyId))
    .where(eq(families.dwellingId, dwelling.id));

  await db.batch([
    db
      .update(dwellings)
      .set({ ...changes, neighborhoodId, localSequence: sequence })
      .where(eq(dwellings.id, dwelling.id)),
    db
      .update(users)
      .set({ neighborhoodId })
      .where(and(inArray(users.id, memberIds), eq(users.neighborhoodId, dwelling.neighborhoodId))),
  ]);
};
