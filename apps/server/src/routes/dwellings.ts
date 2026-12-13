import { createDb } from "@juveco/db";
import { censusEvents } from "@juveco/db/schema/census-events";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import {
  DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE,
  DWELLING_NEIGHBORHOOD_SUPERADMIN_MESSAGE,
  type IMeterMatchResource,
  dwellingCodeTakenMessage,
  dwellingHasFamiliesMessage,
} from "@juveco/shared/dwellings";
import { ECensusEventType, FOLLOW_UP_NOT_FOUND_MESSAGE } from "@juveco/shared/census-events";
import { isKnownNeighborhood } from "@juveco/shared/neighborhoods";
import { EUserRole } from "@juveco/shared/roles";
import { and, eq, ne, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";

import { censusEventValues } from "../lib/census-events";
import { moveDwelling, nextCodeOf } from "../lib/dwelling-codes";
import { addMember, addMembers, removeMember, updateMember } from "../lib/dwelling-members";
import {
  createDwellingSchema,
  createMemberSchema,
  createMembersBatchSchema,
  followUpSchema,
  updateDwellingSchema,
  updateMemberSchema,
} from "../lib/dwelling-input";
import {
  dwellingCodeOf,
  findDwellingDetail,
  findDwellingRow,
  listDwellings,
  listDwellingsForExport,
} from "../lib/dwelling-resources";
import type { TAppEnv } from "../lib/app-env";
import {
  addDwellingPhotos,
  dwellingPhotoResponse,
  listDwellingPhotos,
  removeDwellingPhoto,
  syncDwellingFolderName,
} from "../lib/dwelling-photos";
import { photosFromBody } from "../lib/photo-uploads";
import { assertNeighborhoodInScope, filterInScope, placeScopeOf, requireInScope } from "../lib/place-scope";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAuth } from "../middleware/require-role";

export const DWELLING_ROUTES = {
  DWELLINGS: "/dwellings",
  /* Antes de `DWELLING`: «next-code», «meter-matches» y «export» no son ids. */
  NEXT_CODE: "/dwellings/next-code",
  METER_MATCHES: "/dwellings/meter-matches",
  EXPORT: "/dwellings/export",
  FOLLOW_UP: "/dwellings/follow-up",
  DWELLING: "/dwellings/:id",
  FAMILY: "/dwellings/:id/families/:familyId",
  MEMBERS: "/dwellings/:id/members",
  MEMBERS_BATCH: "/dwellings/:id/members/batch",
  MEMBER: "/dwellings/:id/members/:memberId",
  PHOTOS: "/dwellings/:id/photos",
  PHOTO: "/dwellings/:id/photos/:fileId",
} as const;

const FAMILY_NOT_FOUND = "No encontramos esa familia.";
const METER_QUERY_MESSAGE = "Indica el número de medidor.";
const MAX_METER_MATCHES = 5;
/*
  D1 acepta hasta 100 valores por consulta y cada movimiento lleva 6: van de a 15 por inserción,
  todas en un solo `batch` (si una falla, no se guarda ninguna).
*/
const EVENTS_PER_INSERT = 15;

const chunksOf = <TItem>(items: readonly TItem[], size: number): TItem[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

type TDb = ReturnType<typeof createDb>;

/*
  Después de tocar familias o integrantes, la carpeta de fotos se renombra con el jefe(a) de hoy.
  En segundo plano (`waitUntil`): la respuesta no espera a Drive. Sin contexto de Worker (tests), se espera.
*/
const syncFolderInBackground = async (context: Context<TAppEnv>, db: TDb, dwellingId: string): Promise<void> => {
  const task = syncDwellingFolderName(db, dwellingId);
  try {
    context.executionCtx.waitUntil(task);
  } catch {
    await task;
  }
};

const findFamilyRow = async (db: TDb, dwellingId: string, familyId: string) => {
  const row = await db
    .select()
    .from(families)
    .where(and(eq(families.id, familyId), eq(families.dwellingId, dwellingId)))
    .get();
  if (!row) {
    throw notFound(FAMILY_NOT_FOUND);
  }
  return row;
};

/**
 * Viviendas, sus familias y los integrantes (empadronamiento). Solo administradores. Cada
 * escritura de familias e integrantes responde la vivienda completa, ya al día, para que la
 * pantalla se reemplace sin pedir nada más.
 */
/* Un brigadista con pueblos asignados solo toca las viviendas de esos pueblos (Thony, 2026-12-10). */
const dwellingInScope = requireInScope(
  async (id) =>
    (
      await createDb()
        .select({ neighborhoodId: dwellings.neighborhoodId })
        .from(dwellings)
        .where(eq(dwellings.id, id))
        .get()
    )?.neighborhoodId,
);

export const dwellingRoutes = new Hono<TAppEnv>()
  .get(DWELLING_ROUTES.DWELLINGS, requireAuth, async (context) =>
    ok(
      context,
      filterInScope(placeScopeOf(context), await listDwellings(createDb()), (dwelling) => dwelling.neighborhood.id),
    ),
  )

  /* El código que le tocaría hoy a una vivienda nueva del barrio. */
  .get(DWELLING_ROUTES.NEXT_CODE, requireAuth, async (context) => {
    const neighborhoodId = context.req.query("neighborhoodId") ?? "";
    if (!isKnownNeighborhood(neighborhoodId)) {
      throw badRequest(DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE);
    }
    assertNeighborhoodInScope(placeScopeOf(context), neighborhoodId);
    const { code } = await nextCodeOf(createDb(), neighborhoodId);
    return ok(context, { code });
  })

  /* Otras viviendas con el mismo medidor: solo avisa, no bloquea. */
  .get(DWELLING_ROUTES.METER_MATCHES, requireAuth, async (context) => {
    const meterNumber = (context.req.query("meterNumber") ?? "").trim();
    if (!meterNumber) {
      throw badRequest(METER_QUERY_MESSAGE);
    }
    const exceptId = context.req.query("exceptId") || undefined;
    const rows = await createDb()
      .select()
      .from(dwellings)
      .where(
        and(
          sql`lower(${dwellings.meterNumber}) = ${meterNumber.toLowerCase()}`,
          exceptId ? ne(dwellings.id, exceptId) : undefined,
        ),
      )
      .limit(MAX_METER_MATCHES);
    const matches: IMeterMatchResource[] = rows.map((row) => ({ id: row.id, code: dwellingCodeOf(row) }));
    return ok(context, matches);
  })

  /* El padrón completo para el Excel (se arma en el navegador). */
  .get(DWELLING_ROUTES.EXPORT, requireAuth, async (context) =>
    ok(
      context,
      filterInScope(placeScopeOf(context), await listDwellingsForExport(createDb()), (dwelling) => dwelling.neighborhood.id),
    ),
  )

  /*
    Enviadas a la municipalidad o atendidas, varias a la vez (Thony, 2026-12-13): una fila por
    vivienda en el registro de movimientos. Todas deben existir y caer en los pueblos de quien marca.
  */
  .post(DWELLING_ROUTES.FOLLOW_UP, requireAuth, validateJson(followUpSchema), async (context) => {
    const { dwellingIds, type } = context.req.valid("json");
    const db = createDb();
    /* Una lectura sin parámetros: con cientos de ids, `IN (…)` pasaría el límite de D1. */
    const places = new Map(
      (await db.select({ id: dwellings.id, neighborhoodId: dwellings.neighborhoodId }).from(dwellings)).map((row) => [
        row.id,
        row.neighborhoodId,
      ]),
    );
    if (dwellingIds.some((id) => !places.has(id))) {
      throw notFound(FOLLOW_UP_NOT_FOUND_MESSAGE);
    }
    const scope = placeScopeOf(context);
    for (const id of dwellingIds) {
      assertNeighborhoodInScope(scope, places.get(id));
    }

    const userId = context.get("user").id;
    const values = dwellingIds.map((dwellingId) => censusEventValues({ type, userId, dwellingId }));
    const [first, ...rest] = chunksOf(values, EVENTS_PER_INSERT).map((chunk) => db.insert(censusEvents).values(chunk));
    if (first) {
      await db.batch([first, ...rest]);
    }

    return ok(context, { dwellingIds });
  })

  .get(DWELLING_ROUTES.DWELLING, requireAuth, dwellingInScope, async (context) =>
    ok(context, await findDwellingDetail(createDb(), context.req.param("id"))),
  )

  .post(DWELLING_ROUTES.DWELLINGS, requireAuth, validateJson(createDwellingSchema), async (context) => {
    const { expectedCode, ...body } = context.req.valid("json");
    assertNeighborhoodInScope(placeScopeOf(context), body.neighborhoodId);
    const db = createDb();

    const { sequence, code } = await nextCodeOf(db, body.neighborhoodId);
    if (code !== expectedCode) {
      throw conflict(dwellingCodeTakenMessage(expectedCode, code));
    }

    const id = newId();
    /* Quien la registra en el panel se responsabiliza por ella y queda en su historia (Thony, 2026-12-13). */
    const userId = context.get("user").id;
    await db.batch([
      db.insert(dwellings).values({ id, ...body, localSequence: sequence, registeredBy: userId }),
      db
        .insert(censusEvents)
        .values(censusEventValues({ type: ECensusEventType.REGISTERED, userId, dwellingId: id })),
    ]);

    return ok(context, await findDwellingDetail(db, id), 201);
  })

  /*
    El barrio solo lo cambia el superadmin: el código lleva sus iniciales, así que la vivienda
    recibe uno nuevo y la carpeta de fotos se renombra.
  */
  .patch(DWELLING_ROUTES.DWELLING, requireAuth, dwellingInScope, validateJson(updateDwellingSchema), async (context) => {
    const { neighborhoodId, ...body } = context.req.valid("json");
    const db = createDb();
    const current = await findDwellingRow(db, context.req.param("id"));

    if (neighborhoodId === undefined || neighborhoodId === current.neighborhoodId) {
      await db.update(dwellings).set(body).where(eq(dwellings.id, current.id));
      return ok(context, await findDwellingDetail(db, current.id));
    }

    if (context.get("user").role !== EUserRole.SUPERADMIN) {
      throw forbidden(DWELLING_NEIGHBORHOOD_SUPERADMIN_MESSAGE);
    }
    await moveDwelling(db, current, neighborhoodId, body);
    await syncFolderInBackground(context, db, current.id);

    return ok(context, await findDwellingDetail(db, current.id));
  })

  .delete(DWELLING_ROUTES.DWELLING, requireAuth, dwellingInScope, async (context) => {
    const db = createDb();
    const current = await findDwellingRow(db, context.req.param("id"));
    const family = await db
      .select({ id: families.id })
      .from(families)
      .where(eq(families.dwellingId, current.id))
      .get();
    if (family) {
      throw conflict(dwellingHasFamiliesMessage(dwellingCodeOf(current)));
    }
    await db.delete(dwellings).where(eq(dwellings.id, current.id));

    return ok(context, { id: current.id });
  })

  /* Borra la familia y sus integrantes (nunca a las personas). */
  .delete(DWELLING_ROUTES.FAMILY, requireAuth, dwellingInScope, async (context) => {
    const db = createDb();
    const dwelling = await findDwellingRow(db, context.req.param("id"));
    const family = await findFamilyRow(db, dwelling.id, context.req.param("familyId"));
    await db.batch([
      db.delete(familyMembers).where(eq(familyMembers.familyId, family.id)),
      db.delete(families).where(eq(families.id, family.id)),
    ]);
    await syncFolderInBackground(context, db, dwelling.id);

    return ok(context, await findDwellingDetail(db, dwelling.id));
  })

  /* La persona, su familia y su jefatura en una sola escritura; la familia se crea sola si hace falta. */
  .post(DWELLING_ROUTES.MEMBERS, requireAuth, dwellingInScope, validateJson(createMemberSchema), async (context) => {
    const db = createDb();
    const dwelling = await findDwellingRow(db, context.req.param("id"));
    await addMember(db, dwelling, context.req.valid("json"));
    await syncFolderInBackground(context, db, dwelling.id);

    return ok(context, await findDwellingDetail(db, dwelling.id), 201);
  })

  /* Varias personas a la vez, atómico: si una ya integra otra familia, no se guarda ninguna. */
  .post(
    DWELLING_ROUTES.MEMBERS_BATCH,
    requireAuth,
    dwellingInScope,
    validateJson(createMembersBatchSchema),
    async (context) => {
      const db = createDb();
      const dwelling = await findDwellingRow(db, context.req.param("id"));
      await addMembers(db, dwelling, context.req.valid("json"));
      await syncFolderInBackground(context, db, dwelling.id);

      return ok(context, await findDwellingDetail(db, dwelling.id), 201);
    },
  )

  .patch(DWELLING_ROUTES.MEMBER, requireAuth, dwellingInScope, validateJson(updateMemberSchema), async (context) => {
    const db = createDb();
    const dwelling = await findDwellingRow(db, context.req.param("id"));
    await updateMember(db, dwelling, context.req.param("memberId"), context.req.valid("json"));
    await syncFolderInBackground(context, db, dwelling.id);

    return ok(context, await findDwellingDetail(db, dwelling.id));
  })

  .delete(DWELLING_ROUTES.MEMBER, requireAuth, dwellingInScope, async (context) => {
    const db = createDb();
    const dwelling = await findDwellingRow(db, context.req.param("id"));
    await removeMember(db, dwelling, context.req.param("memberId"));
    await syncFolderInBackground(context, db, dwelling.id);

    return ok(context, await findDwellingDetail(db, dwelling.id));
  })

  /* Fotos en Drive (decisión 12). Cada escritura responde la lista completa, ya al día. */
  .get(DWELLING_ROUTES.PHOTOS, requireAuth, dwellingInScope, async (context) =>
    ok(context, await listDwellingPhotos(createDb(), context.req.param("id"))),
  )

  .post(DWELLING_ROUTES.PHOTOS, requireAuth, dwellingInScope, async (context) => {
    const files = photosFromBody(await context.req.parseBody({ all: true }));
    return ok(context, await addDwellingPhotos(createDb(), context.req.param("id"), files), 201);
  })

  /* La imagen pasa por acá: los archivos de Drive son privados. */
  .get(DWELLING_ROUTES.PHOTO, requireAuth, dwellingInScope, async (context) =>
    dwellingPhotoResponse(createDb(), context.req.param("id"), context.req.param("fileId")),
  )

  .delete(DWELLING_ROUTES.PHOTO, requireAuth, dwellingInScope, async (context) =>
    ok(context, await removeDwellingPhoto(createDb(), context.req.param("id"), context.req.param("fileId"))),
  );
