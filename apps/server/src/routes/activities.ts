import { createDb } from "@juveco/db";
import { activities } from "@juveco/db/schema/activities";
import { activityItemPayments } from "@juveco/db/schema/activity-item-payments";
import { activityItems } from "@juveco/db/schema/activity-items";
import { users } from "@juveco/db/schema/users";
import type { IActivityResource } from "@juveco/shared/activities";
import {
  EPaymentMethod,
  type IActivityItemPaymentResource,
  type IActivitySummary,
  PAYMENT_ALREADY_PAID_MESSAGE,
  PAYMENT_COLLECTOR_REQUIRED_MESSAGE,
  PAYMENT_METHODS,
  PAYMENT_METHOD_REQUIRED_MESSAGE,
  paymentOverPendingMessage,
} from "@juveco/shared/activity-item-payments";
import {
  ACTIVITY_ITEM_BUYER_REQUIRED_MESSAGE,
  ACTIVITY_ITEM_SERIAL_LENGTH_MESSAGE,
  ACTIVITY_ITEM_SERIAL_MAX_LENGTH,
  ACTIVITY_ITEM_SELLER_REQUIRED_MESSAGE,
  ACTIVITY_ITEM_SERIAL_REQUIRED_MESSAGE,
  ACTIVITY_ITEM_VOIDED_MESSAGE,
  type IActivityItemResource,
  padItemSerial,
} from "@juveco/shared/activity-items";
import { INVALID_SOLES_MESSAGE, formatSoles, hasAtMostTwoDecimals, roundSoles } from "@juveco/shared/money";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { EUserRole } from "@juveco/shared/roles";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { type IDeliveryTotals, loadDeliveryTotals } from "../lib/delivery-totals";
import { badRequest, conflict, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { noteSchema } from "../lib/person-input";
import { assertActivityOpen } from "../lib/project-guards";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

export const ACTIVITY_ROUTES = {
  ACTIVITIES: "/activities",
  ACTIVITY: "/activities/:id",
  ITEMS: "/activities/:id/items",
  ITEM: "/activities/:id/items/:itemId",
  PAYMENTS: "/activities/:id/items/:itemId/payments",
  PAYMENT: "/activities/:id/items/:itemId/payments/:paymentId",
  ITEM_CHANGE: "/activities/:id/items/:itemId/change",
  SUMMARY: "/activities/:id/summary",
} as const;

const ACTIVITY_NOT_FOUND = "No encontramos esa actividad.";
const ITEM_NOT_FOUND = "No encontramos esa venta.";
const BUYER_NOT_FOUND = "No encontramos a quien lo compró.";
const SELLER_NOT_FOUND = "El vendedor tiene que ser un administrador.";
export const COLLECTOR_NOT_FOUND = "Quien cobró tiene que ser un administrador.";
const NO_CHANGES_MESSAGE = "No hay cambios para guardar.";
const PAYMENT_NOT_FOUND = "No encontramos ese pago.";

const serialSchema = z
  .string(ACTIVITY_ITEM_SERIAL_REQUIRED_MESSAGE)
  .trim()
  .min(1, ACTIVITY_ITEM_SERIAL_REQUIRED_MESSAGE)
  .max(ACTIVITY_ITEM_SERIAL_MAX_LENGTH, ACTIVITY_ITEM_SERIAL_LENGTH_MESSAGE)
  /* «101» se guarda «0101»: lo decide el server, no depende del front. */
  .transform(padItemSerial);

/* Soles positivos con dos decimales: precios, pagos, costos y gastos. */
export const priceSchema = z
  .number(INVALID_SOLES_MESSAGE)
  .positive(INVALID_SOLES_MESSAGE)
  .refine(hasAtMostTwoDecimals, INVALID_SOLES_MESSAGE)
  .transform(roundSoles);

const buyerIdSchema = z
  .string(ACTIVITY_ITEM_BUYER_REQUIRED_MESSAGE)
  .min(1, ACTIVITY_ITEM_BUYER_REQUIRED_MESSAGE);

const sellerIdSchema = z
  .string(ACTIVITY_ITEM_SELLER_REQUIRED_MESSAGE)
  .min(1, ACTIVITY_ITEM_SELLER_REQUIRED_MESSAGE);

/* Sin precio, el ítem toma el precio por defecto de la actividad. */
const createItemSchema = z.object({
  serial: serialSchema,
  buyerId: buyerIdSchema,
  sellerId: sellerIdSchema.optional(),
  price: priceSchema.optional(),
  note: noteSchema.optional(),
});

const updateItemSchema = createItemSchema
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: NO_CHANGES_MESSAGE,
  });

const changeItemSchema = z.object({ serial: serialSchema });

/* El mismo pago para cartillas e inscripciones de equipos. */
export const createPaymentSchema = z.object({
  amount: priceSchema,
  method: z.enum(PAYMENT_METHODS, PAYMENT_METHOD_REQUIRED_MESSAGE),
  collectorId: z
    .string(PAYMENT_COLLECTOR_REQUIRED_MESSAGE)
    .min(1, PAYMENT_COLLECTOR_REQUIRED_MESSAGE)
    .optional(),
});

export type TDb = ReturnType<typeof createDb>;
type TActivityRow = typeof activities.$inferSelect;
type TUserRow = typeof users.$inferSelect;

/* `users` dos veces en la misma consulta: quien compró y quien vendió. */
const buyers = alias(users, "buyers");
const sellers = alias(users, "sellers");

/* Lo pagado de cada ítem, sumado en la misma consulta: la deuda no se guarda. */
const paidAmountSql = sql<number>`coalesce((select sum(${activityItemPayments.amount}) from ${activityItemPayments} where ${activityItemPayments.itemId} = ${activityItems.id}), 0)`.mapWith(Number);

/** Lo que falta cobrar, sin decimales de más por la suma de `real`. */
export const pendingOf = (price: number, paidAmount: number): number => Math.max(roundSoles(price - paidAmount), 0);

export const toActivityResource = (row: TActivityRow): IActivityResource => ({
  id: row.id,
  projectId: row.projectId,
  name: row.name,
  type: row.type,
  eventDate: row.eventDate,
  defaultPrice: row.defaultPrice,
});

interface IItemRow {
  item: typeof activityItems.$inferSelect;
  buyer: TUserRow;
  seller: TUserRow;
  paidAmount: number;
}

const toItemResource = ({ item, buyer, seller, paidAmount }: IItemRow): IActivityItemResource => ({
  id: item.id,
  activityId: item.activityId,
  serial: item.serial,
  price: item.price,
  paidAmount: roundSoles(paidAmount),
  buyer: {
    id: buyer.id,
    firstName: buyer.firstName,
    paternalLastName: buyer.paternalLastName,
    maternalLastName: buyer.maternalLastName,
    neighborhood: neighborhoodOf(buyer.neighborhoodId),
  },
  seller: {
    id: seller.id,
    firstName: seller.firstName,
    paternalLastName: seller.paternalLastName,
    maternalLastName: seller.maternalLastName,
  },
  note: item.note,
  voidedAt: item.voidedAt?.toISOString() ?? null,
  replacesId: item.replacesId,
  createdAt: item.createdAt.toISOString(),
});

/* Una anulada queda como estaba: ni se edita, ni se cobra, ni se elimina. */
const assertNotVoided = (row: IItemRow) => {
  if (row.item.voidedAt) {
    throw conflict(ACTIVITY_ITEM_VOIDED_MESSAGE);
  }
};

/* Las anuladas no cuentan para ningún total. */
const isActiveItem = isNull(activityItems.voidedAt);

const selectItems = (db: TDb) =>
  db
    .select({ item: activityItems, buyer: buyers, seller: sellers, paidAmount: paidAmountSql })
    .from(activityItems)
    .innerJoin(buyers, eq(buyers.id, activityItems.buyerId))
    .innerJoin(sellers, eq(sellers.id, activityItems.sellerId));

export const findActivity = async (db: TDb, id: string) => {
  const row = await db.select().from(activities).where(eq(activities.id, id)).get();
  if (!row) {
    throw notFound(ACTIVITY_NOT_FOUND);
  }
  return row;
};

const findItem = async (db: TDb, activityId: string, itemId: string) => {
  const row = await selectItems(db)
    .where(and(eq(activityItems.id, itemId), eq(activityItems.activityId, activityId)))
    .get();
  if (!row) {
    throw notFound(ITEM_NOT_FOUND);
  }
  return row;
};

interface IPaymentRow {
  payment: typeof activityItemPayments.$inferSelect;
  collector: TUserRow;
}

const toPaymentResource = ({ payment, collector }: IPaymentRow): IActivityItemPaymentResource => ({
  id: payment.id,
  itemId: payment.itemId,
  amount: payment.amount,
  method: payment.method,
  collector: {
    id: collector.id,
    firstName: collector.firstName,
    paternalLastName: collector.paternalLastName,
    maternalLastName: collector.maternalLastName,
  },
  createdAt: payment.createdAt.toISOString(),
});

const selectPayments = (db: TDb) =>
  db
    .select({ payment: activityItemPayments, collector: users })
    .from(activityItemPayments)
    .innerJoin(users, eq(users.id, activityItemPayments.collectorId));

const findPayment = async (db: TDb, itemId: string, paymentId: string) => {
  const row = await selectPayments(db)
    .where(and(eq(activityItemPayments.id, paymentId), eq(activityItemPayments.itemId, itemId)))
    .get();
  if (!row) {
    throw notFound(PAYMENT_NOT_FOUND);
  }
  return row;
};

/** Los números de los KPIs, a partir de lo vendido y sus pagos. */
const buildSummary = (
  items: IItemRow[],
  collectedByMethod: IActivitySummary["collectedByMethod"],
): IActivitySummary => {
  const totals = items.reduce(
    (acc, { item, paidAmount }) => {
      const pending = pendingOf(item.price, paidAmount);
      return {
        expected: acc.expected + item.price,
        collected: acc.collected + paidAmount,
        pending: acc.pending + pending,
        paidCount: acc.paidCount + (pending === 0 ? 1 : 0),
        partialCount: acc.partialCount + (pending > 0 && paidAmount > 0 ? 1 : 0),
        unpaidCount: acc.unpaidCount + (pending > 0 && paidAmount === 0 ? 1 : 0),
      };
    },
    { expected: 0, collected: 0, pending: 0, paidCount: 0, partialCount: 0, unpaidCount: 0 },
  );

  return {
    itemCount: items.length,
    expected: roundSoles(totals.expected),
    collected: roundSoles(totals.collected),
    collectedByMethod,
    pending: roundSoles(totals.pending),
    paidCount: totals.paidCount,
    partialCount: totals.partialCount,
    unpaidCount: totals.unpaidCount,
    isFromDeliveries: false,
  };
};

/*
  Con entregas del equipo, los indicadores salen solo de ellas (Thony, 2026-12-08): vendido =
  cantidad × precio (o lo entregado, si no se anotó la cantidad), cobrado = lo entregado. No hay
  pagadas ni parciales: no se sabe quién pagó.
*/
const buildDeliverySummary = (deliveries: IDeliveryTotals): IActivitySummary => {
  const expected = deliveries.sold;
  return {
    itemCount: deliveries.itemCount,
    expected,
    collected: deliveries.delivered,
    collectedByMethod: { [EPaymentMethod.YAPE]: deliveries.yape, [EPaymentMethod.CASH]: deliveries.cash },
    pending: roundSoles(Math.max(expected - deliveries.delivered, 0)),
    paidCount: 0,
    partialCount: 0,
    unpaidCount: 0,
    isFromDeliveries: true,
  };
};

const assertBuyerExists = async (db: TDb, buyerId: string) => {
  const buyer = await db.select({ id: users.id }).from(users).where(eq(users.id, buyerId)).get();
  if (!buyer) {
    throw badRequest(BUYER_NOT_FOUND);
  }
};

/*
  Vende y cobra un administrador o el superadmin (Thony, 2026-11-07): una persona común no
  maneja plata. `message` dice cuál de los dos falló.
*/
export const assertIsAdmin = async (db: TDb, userId: string, message: string) => {
  const person = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).get();
  if (!person || (person.role !== EUserRole.ADMIN && person.role !== EUserRole.SUPERADMIN)) {
    throw badRequest(message);
  }
};

/**
 * Actividades y lo que se vende en ellas (en un bingo, las cartillas). Cualquier administrador
 * vende, edita y elimina. El vendedor es quien tiene la sesión, salvo que se elija otro
 * administrador, al crear o después. Una serie repetida no
 * se frena: el front avisa.
 */
export const activityRoutes = new Hono<TAppEnv>()
  .get(ACTIVITY_ROUTES.ACTIVITIES, requireAdmin, async (context) => {
    const rows = await createDb().select().from(activities).orderBy(desc(activities.eventDate));
    return ok(context, rows.map(toActivityResource));
  })

  .get(ACTIVITY_ROUTES.ACTIVITY, requireAdmin, async (context) => {
    const row = await findActivity(createDb(), context.req.param("id"));
    return ok(context, toActivityResource(row));
  })

  .get(ACTIVITY_ROUTES.ITEMS, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    const rows = await selectItems(db).where(eq(activityItems.activityId, activity.id));
    return ok(context, rows.map(toItemResource));
  })

  .post(ACTIVITY_ROUTES.ITEMS, requireAdmin, validateJson(createItemSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();

    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);
    await assertBuyerExists(db, body.buyerId);
    if (body.sellerId !== undefined) {
      await assertIsAdmin(db, body.sellerId, SELLER_NOT_FOUND);
    }

    const id = newId();
    await db.insert(activityItems).values({
      id,
      activityId: activity.id,
      serial: body.serial,
      buyerId: body.buyerId,
      sellerId: body.sellerId ?? context.var.user.id,
      price: body.price ?? activity.defaultPrice,
      note: body.note ?? null,
    });

    const created = await findItem(db, activity.id, id);
    return ok(context, toItemResource(created), 201);
  })

  .patch(ACTIVITY_ROUTES.ITEM, requireAdmin, validateJson(updateItemSchema), async (context) => {
    const body = context.req.valid("json");
    const activityId = context.req.param("id");
    const itemId = context.req.param("itemId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    const current = await findItem(db, activityId, itemId);
    assertNotVoided(current);
    if (body.price !== undefined && body.price < roundSoles(current.paidAmount)) {
      throw badRequest(
        `El precio no puede ser menor que lo que ya pagó: ${formatSoles(current.paidAmount)}.`,
      );
    }
    if (body.buyerId !== undefined) {
      await assertBuyerExists(db, body.buyerId);
    }
    if (body.sellerId !== undefined) {
      await assertIsAdmin(db, body.sellerId, SELLER_NOT_FOUND);
    }

    await db
      .update(activityItems)
      .set({
        ...(body.serial !== undefined && { serial: body.serial }),
        ...(body.buyerId !== undefined && { buyerId: body.buyerId }),
        ...(body.sellerId !== undefined && { sellerId: body.sellerId }),
        ...(body.price !== undefined && { price: body.price }),
        ...(body.note !== undefined && { note: body.note }),
      })
      .where(eq(activityItems.id, itemId));

    const updated = await findItem(db, activityId, itemId);
    return ok(context, toItemResource(updated));
  })

  .delete(ACTIVITY_ROUTES.ITEM, requireAdmin, async (context) => {
    const activityId = context.req.param("id");
    const itemId = context.req.param("itemId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    const current = await findItem(db, activityId, itemId);
    /* Una anulada se guarda: es la prueba de que esa serie ya no vale el día del evento. */
    assertNotVoided(current);
    /* Borrar el ítem se llevaría plata ya cobrada: primero se eliminan sus pagos. */
    if (current.paidAmount > 0) {
      throw conflict(`La serie «${current.item.serial}» tiene pagos: primero elimínalos desde su detalle.`);
    }
    await db.delete(activityItems).where(eq(activityItems.id, itemId));

    return ok(context, { id: itemId });
  })

  /*
    Cambio de cartilla (Thony, 2026-11-11): el comprador perdió la suya. Se anula y se crea
    otra con la serie nueva, mismo comprador, vendedor y precio, que se lleva sus pagos. Es
    gratis. Todo en un `batch`: D1 lo aplica entero o nada.
  */
  .post(ACTIVITY_ROUTES.ITEM_CHANGE, requireAdmin, validateJson(changeItemSchema), async (context) => {
    const { serial } = context.req.valid("json");
    const activityId = context.req.param("id");
    const itemId = context.req.param("itemId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    const current = await findItem(db, activityId, itemId);
    assertNotVoided(current);

    const replacementId = newId();
    await db.batch([
      db.insert(activityItems).values({
        id: replacementId,
        activityId,
        serial,
        buyerId: current.item.buyerId,
        sellerId: current.item.sellerId,
        price: current.item.price,
        note: current.item.note,
        replacesId: current.item.id,
      }),
      db
        .update(activityItemPayments)
        .set({ itemId: replacementId })
        .where(eq(activityItemPayments.itemId, current.item.id)),
      db.update(activityItems).set({ voidedAt: new Date() }).where(eq(activityItems.id, current.item.id)),
    ]);

    const [voided, replacement] = await Promise.all([
      findItem(db, activityId, itemId),
      findItem(db, activityId, replacementId),
    ]);
    return ok(context, { voided: toItemResource(voided), replacement: toItemResource(replacement) }, 201);
  })

  .get(ACTIVITY_ROUTES.PAYMENTS, requireAdmin, async (context) => {
    const db = createDb();
    const { item } = await findItem(db, context.req.param("id"), context.req.param("itemId"));
    const rows = await selectPayments(db)
      .where(eq(activityItemPayments.itemId, item.id))
      .orderBy(asc(activityItemPayments.createdAt));
    return ok(context, rows.map(toPaymentResource));
  })

  /*
    Cobra el administrador de la sesión, salvo que se elija otro (gestión de fondos, documento 1).
    Nunca más de lo que falta cobrar. Un pago mal puesto se elimina y se registra de nuevo.
  */
  .post(ACTIVITY_ROUTES.PAYMENTS, requireAdmin, validateJson(createPaymentSchema), async (context) => {
    const body = context.req.valid("json");
    const activityId = context.req.param("id");
    const itemId = context.req.param("itemId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    if (body.collectorId !== undefined) {
      await assertIsAdmin(db, body.collectorId, COLLECTOR_NOT_FOUND);
    }
    const current = await findItem(db, activityId, itemId);
    assertNotVoided(current);
    const pending = pendingOf(current.item.price, current.paidAmount);
    if (pending === 0) {
      throw badRequest(PAYMENT_ALREADY_PAID_MESSAGE);
    }
    if (body.amount > pending) {
      throw badRequest(paymentOverPendingMessage(formatSoles(pending)));
    }

    const id = newId();
    await db.insert(activityItemPayments).values({
      id,
      itemId,
      amount: body.amount,
      method: body.method,
      collectorId: body.collectorId ?? context.var.user.id,
    });

    const [payment, item] = await Promise.all([findPayment(db, itemId, id), findItem(db, activityId, itemId)]);
    return ok(context, { payment: toPaymentResource(payment), item: toItemResource(item) }, 201);
  })

  .delete(ACTIVITY_ROUTES.PAYMENT, requireAdmin, async (context) => {
    const activityId = context.req.param("id");
    const itemId = context.req.param("itemId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    assertNotVoided(await findItem(db, activityId, itemId));
    const payment = await findPayment(db, itemId, context.req.param("paymentId"));
    await db.delete(activityItemPayments).where(eq(activityItemPayments.id, payment.payment.id));

    const item = await findItem(db, activityId, itemId);
    return ok(context, { payment: toPaymentResource(payment), item: toItemResource(item) });
  })

  .get(ACTIVITY_ROUTES.SUMMARY, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));

    const [items, byMethod, deliveries] = await Promise.all([
      selectItems(db).where(and(eq(activityItems.activityId, activity.id), isActiveItem)),
      db
        .select({
          method: activityItemPayments.method,
          total: sql<number>`sum(${activityItemPayments.amount})`.mapWith(Number),
        })
        .from(activityItemPayments)
        .innerJoin(activityItems, eq(activityItems.id, activityItemPayments.itemId))
        .where(eq(activityItems.activityId, activity.id))
        .groupBy(activityItemPayments.method),
      loadDeliveryTotals(db, activity.id, activity.defaultPrice),
    ]);

    if (deliveries.deliveryCount > 0) {
      return ok(context, buildDeliverySummary(deliveries));
    }

    const collectedByMethod = { [EPaymentMethod.YAPE]: 0, [EPaymentMethod.CASH]: 0 };
    for (const { method, total } of byMethod) {
      collectedByMethod[method] = roundSoles(total);
    }

    return ok(context, buildSummary(items, collectedByMethod));
  });
