import type { createDb } from "@juveco/db";
import { users } from "@juveco/db/schema/users";
import { fullName } from "@juveco/shared/people";
import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import { assertDocumentAvailable, assertPhoneAvailable, assertUsernameAvailable } from "./person-guards";
import type { TPersonBody } from "./person-input";
import { type TPhoneInput, toPhoneColumns } from "./phone-input";
import { newId } from "./ids";
import { findUserByDocument, profileStatements, saveUserProfile } from "./user-profiles";

/**
 * Alta y edición de una persona (usuario + datos del censo) con sus guardias de teléfono,
 * usuario de WhatsApp y DNI. Las usa Usuarios y el registro de integrantes de una vivienda:
 * una sola lógica, sin copias.
 */

type TDb = ReturnType<typeof createDb>;
type TStatement = BatchItem<"sqlite">;
export type TUserRow = typeof users.$inferSelect;

const toMatch = (row: TUserRow | undefined) => (row ? { id: row.id, label: fullName(row) } : undefined);

export const findByPhone = (db: TDb) => async (phone: NonNullable<TPhoneInput>) => {
  const row = await db
    .select()
    .from(users)
    .where(and(eq(users.countryPrefix, phone.countryPrefix), eq(users.phone, phone.number)))
    .get();
  return toMatch(row);
};

export const findByDocument = (db: TDb) => async (documentNumber: string) => {
  const row = await findUserByDocument(db, documentNumber);
  return toMatch(row?.user);
};

/* Con la misma expresión del índice único. */
export const findByUsername = (db: TDb) => async (usernameLower: string) => {
  const row = await db
    .select()
    .from(users)
    .where(sql`lower(${users.whatsappUsername}) = ${usernameLower}`)
    .get();
  return toMatch(row);
};

/** Teléfono, usuario de WhatsApp y DNI libres (salvo para `exceptId`). Solo lee: va antes de escribir. */
export const assertPersonAvailable = async (db: TDb, body: Partial<TPersonBody>, exceptId?: string) => {
  await assertPhoneAvailable({ phone: body.phone, findByPhone: findByPhone(db), exceptId });
  await assertUsernameAvailable({
    username: body.whatsappUsername,
    findByUsername: findByUsername(db),
    exceptId,
  });
  await assertDocumentAvailable({
    documentNumber: body.details?.documentNumber,
    findByDocument: findByDocument(db),
    exceptId,
  });
};

/* Las columnas que cambian: solo lo que llega (`undefined` no se toca). */
const personChangesOf = (body: Partial<TPersonBody>) => ({
  ...(body.firstName !== undefined && { firstName: body.firstName }),
  ...(body.paternalLastName !== undefined && { paternalLastName: body.paternalLastName }),
  ...(body.maternalLastName !== undefined && { maternalLastName: body.maternalLastName }),
  ...(body.neighborhoodId !== undefined && { neighborhoodId: body.neighborhoodId }),
  ...(body.phone !== undefined && toPhoneColumns(body.phone)),
  ...(body.whatsappUsername !== undefined && { whatsappUsername: body.whatsappUsername }),
  ...(body.note !== undefined && { note: body.note }),
});

/*
  Alta y edición como escrituras sueltas, para meterlas en un `db.batch` junto con otras (la
  aprobación de una solicitud). Las guardias (`assertPersonAvailable`) van antes, aparte.
*/
export const personInsertStatements = (db: TDb, id: string, body: TPersonBody): TStatement[] => [
  db.insert(users).values({
    id,
    firstName: body.firstName,
    paternalLastName: body.paternalLastName ?? null,
    maternalLastName: body.maternalLastName ?? null,
    neighborhoodId: body.neighborhoodId ?? null,
    ...toPhoneColumns(body.phone ?? null),
    whatsappUsername: body.whatsappUsername ?? null,
    note: body.note ?? null,
  }),
  ...(body.details ? profileStatements(db, id, body.details) : []),
];

export const personUpdateStatements = (db: TDb, id: string, body: Partial<TPersonBody>): TStatement[] => {
  const changes = personChangesOf(body);
  return [
    ...(Object.keys(changes).length > 0 ? [db.update(users).set(changes).where(eq(users.id, id))] : []),
    ...(body.details ? profileStatements(db, id, body.details) : []),
  ];
};

/**
 * Crea la persona. Sin sus datos del censo no debe quedar a medias: si fallan, se deshace el alta.
 */
export const createPersonRecord = async (db: TDb, body: TPersonBody): Promise<TUserRow> => {
  await assertPersonAvailable(db, body);

  const [created] = await db
    .insert(users)
    .values({
      id: newId(),
      firstName: body.firstName,
      paternalLastName: body.paternalLastName ?? null,
      maternalLastName: body.maternalLastName ?? null,
      neighborhoodId: body.neighborhoodId ?? null,
      ...toPhoneColumns(body.phone ?? null),
      whatsappUsername: body.whatsappUsername ?? null,
      note: body.note ?? null,
    })
    .returning();

  if (body.details) {
    try {
      await saveUserProfile(db, created!.id, body.details);
    } catch (error) {
      await db.delete(users).where(eq(users.id, created!.id));
      throw error;
    }
  }
  return created!;
};

/** Actualiza solo lo que llega (`undefined` no se toca); `details` reemplaza los datos del censo. */
export const updatePersonRecord = async (
  db: TDb,
  current: TUserRow,
  body: Partial<TPersonBody>,
): Promise<TUserRow> => {
  await assertPersonAvailable(db, body, current.id);

  const changes = personChangesOf(body);
  /* Si solo cambió el acceso o el censo no hay nada que actualizar en la persona. */
  const [person] =
    Object.keys(changes).length > 0
      ? await db.update(users).set(changes).where(eq(users.id, current.id)).returning()
      : [current];
  if (body.details) {
    await saveUserProfile(db, current.id, body.details);
  }
  return person!;
};
