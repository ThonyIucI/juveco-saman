import { createDb } from "@juveco/db";
import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { users } from "@juveco/db/schema/users";
import {
  DELIVERY_AMOUNT_MESSAGE,
  DELIVERY_CONCEPT,
  DELIVERY_EMPTY_MESSAGE,
  DELIVERY_ITEM_COUNT_MESSAGE,
  DELIVERY_MAX_ITEM_COUNT,
  DELIVERY_PERSON_REQUIRED_MESSAGE,
  type IActivityDeliveryResource,
} from "@juveco/shared/activity-deliveries";
import { hasAtMostTwoDecimals, roundSoles } from "@juveco/shared/money";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { noteSchema } from "../lib/person-input";
import { assertActivityOpen } from "../lib/project-guards";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

import { type TDb, findActivity } from "./activities";

export const ACTIVITY_DELIVERY_ROUTES = {
  DELIVERIES: "/activities/:id/deliveries",
  DELIVERY: "/activities/:id/deliveries/:deliveryId",
} as const;

const DELIVERY_NOT_FOUND = "No encontramos esa entrega.";
const PERSON_NOT_FOUND = "No encontramos a quien entregó.";

/* Un monto de la entrega: 0 vale (entregó todo por el otro medio). */
const amountSchema = z
  .number(DELIVERY_AMOUNT_MESSAGE)
  .min(0, DELIVERY_AMOUNT_MESSAGE)
  .refine(hasAtMostTwoDecimals, DELIVERY_AMOUNT_MESSAGE)
  .transform(roundSoles);

const deliverySchema = z
  .object({
    deliveredById: z.string(DELIVERY_PERSON_REQUIRED_MESSAGE).min(1, DELIVERY_PERSON_REQUIRED_MESSAGE),
    /* Opcional: sin ella, lo vendido es lo entregado. */
    itemCount: z
      .number(DELIVERY_ITEM_COUNT_MESSAGE)
      .int(DELIVERY_ITEM_COUNT_MESSAGE)
      .min(0, DELIVERY_ITEM_COUNT_MESSAGE)
      .max(DELIVERY_MAX_ITEM_COUNT, DELIVERY_ITEM_COUNT_MESSAGE)
      .nullable()
      .optional(),
    yapeAmount: amountSchema,
    cashAmount: amountSchema,
    note: noteSchema.optional(),
  })
  .refine((body) => body.yapeAmount + body.cashAmount > 0, { path: ["yapeAmount"], message: DELIVERY_EMPTY_MESSAGE })
  .transform((body) => ({
    deliveredById: body.deliveredById,
    itemCount: body.itemCount ?? null,
    yapeAmount: body.yapeAmount,
    cashAmount: body.cashAmount,
    amount: roundSoles(body.yapeAmount + body.cashAmount),
    note: body.note ?? null,
  }));

interface IDeliveryRow {
  income: typeof activityIncomes.$inferSelect;
  person: typeof users.$inferSelect;
}

const toDeliveryResource = ({ income, person }: IDeliveryRow): IActivityDeliveryResource => ({
  id: income.id,
  activityId: income.activityId,
  deliveredBy: {
    id: person.id,
    firstName: person.firstName,
    paternalLastName: person.paternalLastName,
    maternalLastName: person.maternalLastName,
  },
  itemCount: income.itemCount,
  yapeAmount: income.yapeAmount ?? 0,
  cashAmount: income.cashAmount ?? 0,
  amount: income.amount,
  note: income.note,
  createdAt: income.createdAt.toISOString(),
});

const selectDeliveries = (db: TDb) =>
  db
    .select({ income: activityIncomes, person: users })
    .from(activityIncomes)
    .innerJoin(users, eq(users.id, activityIncomes.deliveredById));

const findDelivery = async (db: TDb, activityId: string, deliveryId: string) => {
  const row = await selectDeliveries(db)
    .where(and(eq(activityIncomes.id, deliveryId), eq(activityIncomes.activityId, activityId)))
    .get();
  if (!row) {
    throw notFound(DELIVERY_NOT_FOUND);
  }
  return row;
};

const assertPersonExists = async (db: TDb, userId: string) => {
  const person = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).get();
  if (!person) {
    throw badRequest(PERSON_NOT_FOUND);
  }
};

/**
 * Entregas del equipo (Thony, 2026-12-08): cuánto entregó cada integrante por Yape y en efectivo
 * y, si se anota, cuántas se llevó. Mismas reglas que los ingresos: cualquier administrador las
 * agrega, edita y elimina mientras el proyecto esté abierto.
 */
export const activityDeliveryRoutes = new Hono<TAppEnv>()
  .get(ACTIVITY_DELIVERY_ROUTES.DELIVERIES, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    const rows = await selectDeliveries(db)
      .where(and(eq(activityIncomes.activityId, activity.id), isNotNull(activityIncomes.deliveredById)))
      .orderBy(asc(activityIncomes.createdAt));
    return ok(context, rows.map(toDeliveryResource));
  })

  .post(ACTIVITY_DELIVERY_ROUTES.DELIVERIES, requireAdmin, validateJson(deliverySchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);
    await assertPersonExists(db, body.deliveredById);

    const id = newId();
    await db.insert(activityIncomes).values({ id, activityId: activity.id, concept: DELIVERY_CONCEPT, ...body });

    return ok(context, toDeliveryResource(await findDelivery(db, activity.id, id)), 201);
  })

  .patch(ACTIVITY_DELIVERY_ROUTES.DELIVERY, requireAdmin, validateJson(deliverySchema), async (context) => {
    const body = context.req.valid("json");
    const activityId = context.req.param("id");
    const deliveryId = context.req.param("deliveryId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    await findDelivery(db, activityId, deliveryId);
    await assertPersonExists(db, body.deliveredById);
    await db.update(activityIncomes).set(body).where(eq(activityIncomes.id, deliveryId));

    return ok(context, toDeliveryResource(await findDelivery(db, activityId, deliveryId)));
  })

  .delete(ACTIVITY_DELIVERY_ROUTES.DELIVERY, requireAdmin, async (context) => {
    const activityId = context.req.param("id");
    const deliveryId = context.req.param("deliveryId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    await findDelivery(db, activityId, deliveryId);
    await db.delete(activityIncomes).where(eq(activityIncomes.id, deliveryId));

    return ok(context, { id: deliveryId });
  });
