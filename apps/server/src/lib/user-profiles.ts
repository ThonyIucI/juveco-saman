import type { createDb } from "@juveco/db";
import { userConditions, userProfiles } from "@juveco/db/schema/user-profiles";
import { users } from "@juveco/db/schema/users";
import { EMPTY_USER_PROFILE, type IUserProfile } from "@juveco/shared/user-profiles";
import { asc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import type { TUserProfileBody } from "./user-profile-input";

type TDb = ReturnType<typeof createDb>;
type TStatement = BatchItem<"sqlite">;

/** Los datos del censo de una persona; vacíos si nunca se le cargó nada. */
export const loadUserProfile = async (db: TDb, userId: string): Promise<IUserProfile> => {
  const row = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).get();
  const conditionRows = await db
    .select({ condition: userConditions.condition })
    .from(userConditions)
    .where(eq(userConditions.userId, userId))
    .orderBy(asc(userConditions.condition));

  return {
    ...EMPTY_USER_PROFILE,
    documentNumber: row?.documentNumber ?? null,
    birthDate: row?.birthDate ?? null,
    gender: row?.gender ?? null,
    conditionNote: row?.conditionNote ?? null,
    personalDamage: row?.personalDamage ?? null,
    gestationMonths: row?.gestationMonths ?? null,
    disabilityType: row?.disabilityType ?? null,
    disabilityOther: row?.disabilityOther ?? null,
    chronicIllness: row?.chronicIllness ?? null,
    conditions: conditionRows.map((conditionRow) => conditionRow.condition),
  };
};

/**
 * Las escrituras que reemplazan los datos del censo de la persona por los recibidos, para meterlas
 * en un `batch` (solas o junto con otras). Sin ningún dato en la fila, no se deja una fila vacía.
 */
export const profileStatements = (db: TDb, userId: string, details: TUserProfileBody): TStatement[] => {
  const columns = {
    documentNumber: details.documentNumber,
    birthDate: details.birthDate,
    gender: details.gender,
    conditionNote: details.conditionNote,
    /* Las solicitudes guardadas antes de la ficha (2026-12-01) no traen estos datos. */
    personalDamage: details.personalDamage ?? null,
    gestationMonths: details.gestationMonths ?? null,
    disabilityType: details.disabilityType ?? null,
    disabilityOther: details.disabilityOther ?? null,
    chronicIllness: details.chronicIllness ?? null,
  };
  const hasColumnsData = Object.values(columns).some((value) => value !== null);

  const writeRow = hasColumnsData
    ? db
        .insert(userProfiles)
        .values({ userId, ...columns })
        .onConflictDoUpdate({ target: userProfiles.userId, set: { ...columns, updatedAt: new Date() } })
    : db.delete(userProfiles).where(eq(userProfiles.userId, userId));
  const clearConditions = db.delete(userConditions).where(eq(userConditions.userId, userId));

  if (details.conditions.length === 0) {
    return [writeRow, clearConditions];
  }
  const conditionRows = details.conditions.map((condition) => ({ userId, condition }));
  return [writeRow, clearConditions, db.insert(userConditions).values(conditionRows)];
};

/** Reemplaza los datos del censo de la persona, en un solo `batch`. */
export const saveUserProfile = async (db: TDb, userId: string, details: TUserProfileBody) => {
  const [first, ...rest] = profileStatements(db, userId, details);
  await db.batch([first!, ...rest]);
};

/** Quién tiene ese DNI, si alguien. */
export const findUserByDocument = (db: TDb, documentNumber: string) =>
  db
    .select({ user: users })
    .from(userProfiles)
    .innerJoin(users, eq(users.id, userProfiles.userId))
    .where(eq(userProfiles.documentNumber, documentNumber))
    .get();
