import type { TAuth } from "@juveco/auth";
import type { createDb } from "@juveco/db";
import { authAccounts, authSessions, authUsers } from "@juveco/db/schema/auth";
import { users } from "@juveco/db/schema/users";
import { POPULATED_CENTERS, POPULATED_CENTER_IDS, type TPopulatedCenterId } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { ASSIGNABLE_ROLES, EUserRole, type TAssignableRole } from "@juveco/shared/roles";
import { USER_MIN_PASSWORD_LENGTH } from "@juveco/shared/users";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { badRequest, conflict } from "./errors";

type TDb = ReturnType<typeof createDb>;
type TUserRow = typeof users.$inferSelect;

/* better-auth guarda la contraseña del login con correo en la cuenta «credential». */
const CREDENTIAL_PROVIDER = "credential";
const PASSWORD_LENGTH_MESSAGE = "La contraseña debe tener al menos 8 caracteres.";
const EMAIL_TAKEN_MESSAGE = "Ya hay alguien que entra con ese correo.";

const emailSchema = z.email("Correo inválido.").transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(USER_MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE);

/* Administrador o brigadista: el superadmin no se asigna desde la app. */
const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES);

/*
  Los pueblos del brigadista, como las tiendas de id-pos (Thony, 2026-12-10): sin repetir y de la
  lista. Vacío es todos.
*/
const populatedCenterIdsSchema = z
  .array(z.enum(POPULATED_CENTER_IDS))
  .max(POPULATED_CENTERS.length)
  .transform((ids) => [...new Set(ids)]);

export const grantAccessSchema = z.object({
  role: assignableRoleSchema.default(EUserRole.ADMIN),
  email: emailSchema,
  password: passwordSchema,
  populatedCenterIds: populatedCenterIdsSchema.default([]),
});

export type TGrantAccess = z.infer<typeof grantAccessSchema>;

/**
 * Acceso al editar: `null` lo quita; con correo lo da o lo cambia. La contraseña es
 * obligatoria solo al darlo; si ya tenía acceso y llega vacía, no se cambia. Sin rol, al darlo
 * entra como administrador y al cambiarlo se queda con el que tenía. Sin pueblos, no se tocan.
 */
export const editAccessSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema.optional(),
    role: assignableRoleSchema.optional(),
    populatedCenterIds: populatedCenterIdsSchema.optional(),
  })
  .nullable()
  .optional();

/* Solo el brigadista se limita a sus pueblos: al administrador no se le guardan. */
const centersForRole = (role: TAssignableRole, populatedCenterIds: TPopulatedCenterId[]): TPopulatedCenterId[] =>
  role === EUserRole.BRIGADIST ? populatedCenterIds : [];

export type TEditAccess = z.infer<typeof editAccessSchema>;

/** Falla si el correo ya es de otro login. `exceptUserId`: la persona que se edita. */
export const assertEmailAvailable = async (db: TDb, email: string, exceptUserId?: string) => {
  const taken = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(exceptUserId ? and(eq(authUsers.email, email), ne(authUsers.userId, exceptUserId)) : eq(authUsers.email, email))
    .get();
  if (taken) {
    throw conflict(EMAIL_TAKEN_MESSAGE);
  }
};

interface IGrantLoginParams {
  db: TDb;
  auth: TAuth;
  person: TUserRow;
  access: TGrantAccess;
}

/* Crea el login de la persona y le pone el rol elegido; devuelve la persona ya actualizada. */
export const grantLogin = async ({ db, auth, person, access }: IGrantLoginParams): Promise<TUserRow> => {
  const { user: login } = await auth.api.signUpEmail({
    body: { name: fullName(person), email: access.email, password: access.password },
  });
  const [, [updated]] = await db.batch([
    db.update(authUsers).set({ userId: person.id }).where(eq(authUsers.id, login.id)),
    db
      .update(users)
      .set({ role: access.role, populatedCenterIds: centersForRole(access.role, access.populatedCenterIds) })
      .where(eq(users.id, person.id))
      .returning(),
  ]);
  return updated!;
};

interface IUpdateLoginParams {
  db: TDb;
  auth: TAuth;
  personId: string;
  email: string;
  password?: string;
  role?: TAssignableRole;
  populatedCenterIds?: TPopulatedCenterId[];
}

/**
 * Cambia el correo, la contraseña, el rol y/o los pueblos del login de la persona. Con
 * contraseña nueva se cierran sus sesiones abiertas: tiene que volver a entrar con la nueva. El
 * rol y los pueblos nuevos valen desde su siguiente pedido: la sesión lee a la persona cada vez.
 * Devuelve la persona ya actualizada.
 */
export const updateLogin = async ({
  db,
  auth,
  personId,
  email,
  password,
  role,
  populatedCenterIds,
}: IUpdateLoginParams): Promise<TUserRow> => {
  const login = await db.select({ id: authUsers.id }).from(authUsers).where(eq(authUsers.userId, personId)).get();
  if (!login) {
    throw badRequest("Esa persona no tiene acceso.");
  }
  await db.update(authUsers).set({ email }).where(eq(authUsers.id, login.id));
  const current = await db.select().from(users).where(eq(users.id, personId)).get();
  if (!current) {
    throw badRequest("Esa persona no tiene acceso.");
  }
  let person = current;
  if (role || populatedCenterIds) {
    const nextRole = role ?? (current.role === EUserRole.BRIGADIST ? EUserRole.BRIGADIST : EUserRole.ADMIN);
    const [updated] = await db
      .update(users)
      .set({
        role: role ?? current.role,
        populatedCenterIds: centersForRole(nextRole, populatedCenterIds ?? current.populatedCenterIds),
      })
      .where(eq(users.id, personId))
      .returning();
    person = updated ?? current;
  }
  if (!password) {
    return person;
  }
  const context = await auth.$context;
  const hashed = await context.password.hash(password);
  await db.batch([
    db
      .update(authAccounts)
      .set({ password: hashed })
      .where(and(eq(authAccounts.userId, login.id), eq(authAccounts.providerId, CREDENTIAL_PROVIDER))),
    db.delete(authSessions).where(eq(authSessions.userId, login.id)),
  ]);
  return person;
};

/**
 * Quita el acceso: borra el login (sus sesiones y cuentas también) y la persona vuelve a
 * USER. Devuelve la persona actualizada. Entrar depende de tener login
 * (ver docs/tecnico/accesos.md).
 */
export const revokeLogin = async (db: TDb, personId: string): Promise<TUserRow> => {
  const login = await db.select({ id: authUsers.id }).from(authUsers).where(eq(authUsers.userId, personId)).get();
  const roleUpdate = db
    .update(users)
    .set({ role: EUserRole.USER, populatedCenterIds: [] })
    .where(eq(users.id, personId))
    .returning();
  if (!login) {
    const [updated] = await roleUpdate;
    return updated!;
  }
  const [, , , [updated]] = await db.batch([
    db.delete(authSessions).where(eq(authSessions.userId, login.id)),
    db.delete(authAccounts).where(eq(authAccounts.userId, login.id)),
    db.delete(authUsers).where(eq(authUsers.id, login.id)),
    roleUpdate,
  ]);
  return updated!;
};
