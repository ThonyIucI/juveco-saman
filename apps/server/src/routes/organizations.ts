import { createDb } from "@juveco/db";
import { contributions } from "@juveco/db/schema/contributions";
import { organizations } from "@juveco/db/schema/organizations";
import { users } from "@juveco/db/schema/users";
import {
  type IOrganizationResource,
  ORGANIZATION_NAME_LENGTH_MESSAGE,
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_REQUIRED_MESSAGE,
  ORGANIZATION_NAME_TAKEN_MESSAGE,
  ORGANIZATION_NOTE_LENGTH_MESSAGE,
  ORGANIZATION_NOTE_MAX_LENGTH,
  ORGANIZATION_TYPES,
  ORGANIZATION_TYPE_REQUIRED_MESSAGE,
} from "@juveco/shared/organizations";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { conflict, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

import type { TDb } from "./activities";
import { requiredText } from "./activity-finances";

export const ORGANIZATION_ROUTES = {
  ORGANIZATIONS: "/organizations",
  USER_ORGANIZATIONS: "/users/:id/organizations",
  ORGANIZATION: "/organizations/:id",
} as const;

const USER_NOT_FOUND = "No encontramos a esa persona.";
const ORGANIZATION_NOT_FOUND = "No encontramos ese negocio.";

/** Texto opcional largo (nota): vacío o `null` se guarda como `null`. */
export const optionalLongText = (maxLength: number, message: string) =>
  z
    .string(message)
    .trim()
    .max(maxLength, message)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

const organizationSchema = z.object({
  type: z.enum(ORGANIZATION_TYPES, ORGANIZATION_TYPE_REQUIRED_MESSAGE),
  name: requiredText(ORGANIZATION_NAME_MAX_LENGTH, ORGANIZATION_NAME_REQUIRED_MESSAGE, ORGANIZATION_NAME_LENGTH_MESSAGE),
  note: optionalLongText(ORGANIZATION_NOTE_MAX_LENGTH, ORGANIZATION_NOTE_LENGTH_MESSAGE),
});

type TOrganizationRow = typeof organizations.$inferSelect;

export const toOrganizationResource = (row: TOrganizationRow): IOrganizationResource => ({
  id: row.id,
  ownerUserId: row.ownerUserId,
  type: row.type,
  name: row.name,
  note: row.note,
  createdAt: row.createdAt.toISOString(),
});

const findOrganization = async (db: TDb, id: string) => {
  const row = await db.select().from(organizations).where(eq(organizations.id, id)).get();
  if (!row) {
    throw notFound(ORGANIZATION_NOT_FOUND);
  }
  return row;
};

/*
  El índice único compara con `lower` de SQLite, que no baja tildes: «ROSITA» y «Rosita» chocan
  ahí, pero «Ñaño» y «ñaño» no. Se compara antes en JS para responder con el aviso.
*/
const assertNameAvailable = async (db: TDb, ownerUserId: string, name: string, exceptId?: string) => {
  const siblings = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(
      exceptId
        ? and(eq(organizations.ownerUserId, ownerUserId), ne(organizations.id, exceptId))
        : eq(organizations.ownerUserId, ownerUserId),
    );
  const key = name.toLocaleLowerCase("es");
  if (siblings.some((sibling) => sibling.name.toLocaleLowerCase("es") === key)) {
    throw conflict(ORGANIZATION_NAME_TAKEN_MESSAGE);
  }
};

/**
 * Negocios e instituciones de una persona (acordado 2026-12-09): se agregan desde su ficha. Son
 * de la parte de aportes, así que solo los ve y edita un administrador.
 */
export const organizationRoutes = new Hono<TAppEnv>()
  /* Todos, para el buscador de quién apoya: son pocos y se filtran en el navegador. */
  .get(ORGANIZATION_ROUTES.ORGANIZATIONS, requireAdmin, async (context) => {
    const db = createDb();
    const rows = await db.select().from(organizations).orderBy(asc(organizations.name));
    return ok(context, rows.map(toOrganizationResource));
  })

  .get(ORGANIZATION_ROUTES.USER_ORGANIZATIONS, requireAdmin, async (context) => {
    const db = createDb();
    const rows = await db
      .select()
      .from(organizations)
      .where(eq(organizations.ownerUserId, context.req.param("id")))
      .orderBy(asc(organizations.name));
    return ok(context, rows.map(toOrganizationResource));
  })

  .post(ORGANIZATION_ROUTES.USER_ORGANIZATIONS, requireAdmin, validateJson(organizationSchema), async (context) => {
    const body = context.req.valid("json");
    const ownerUserId = context.req.param("id");
    const db = createDb();

    const owner = await db.select({ id: users.id }).from(users).where(eq(users.id, ownerUserId)).get();
    if (!owner) {
      throw notFound(USER_NOT_FOUND);
    }
    await assertNameAvailable(db, ownerUserId, body.name);

    const id = newId();
    await db.insert(organizations).values({ id, ownerUserId, ...body });
    return ok(context, toOrganizationResource(await findOrganization(db, id)), 201);
  })

  .patch(ORGANIZATION_ROUTES.ORGANIZATION, requireAdmin, validateJson(organizationSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const current = await findOrganization(db, context.req.param("id"));
    await assertNameAvailable(db, current.ownerUserId, body.name, current.id);

    await db.update(organizations).set(body).where(eq(organizations.id, current.id));
    return ok(context, toOrganizationResource(await findOrganization(db, current.id)));
  })

  .delete(ORGANIZATION_ROUTES.ORGANIZATION, requireAdmin, async (context) => {
    const db = createDb();
    const current = await findOrganization(db, context.req.param("id"));
    const used = await db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(contributions)
      .where(eq(contributions.organizationId, current.id))
      .get();
    if ((used?.count ?? 0) > 0) {
      throw conflict(`«${current.name}» tiene aportes: primero quítalo de esos aportes.`);
    }
    await db.delete(organizations).where(eq(organizations.id, current.id));
    return ok(context, { id: current.id });
  });
