import { createDb } from "@juveco/db";
import { activityExpenses } from "@juveco/db/schema/activity-expenses";
import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { activityItemPayments } from "@juveco/db/schema/activity-item-payments";
import { activityItems } from "@juveco/db/schema/activity-items";
import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { contributions } from "@juveco/db/schema/contributions";
import { organizations } from "@juveco/db/schema/organizations";
import { purchaseLines } from "@juveco/db/schema/supplies";
import { users } from "@juveco/db/schema/users";
import {
  EXPENSE_CONCEPT_LENGTH_MESSAGE,
  EXPENSE_CONCEPT_MAX_LENGTH,
  EXPENSE_CONCEPT_REQUIRED_MESSAGE,
  type IActivityBalance,
  type IActivityExpenseResource,
} from "@juveco/shared/activity-expenses";
import {
  EPrizeOrigin,
  type IActivityPrizeResource,
  PRIZE_COST_REQUIRED_MESSAGE,
  PRIZE_DONOR_REQUIRED_MESSAGE,
  PRIZE_NAME_LENGTH_MESSAGE,
  PRIZE_NAME_MAX_LENGTH,
  PRIZE_NAME_REQUIRED_MESSAGE,
  PRIZE_ORIGINS,
  PRIZE_ACTIVITY_PROJECT_MESSAGE,
  PRIZE_ORIGIN_REQUIRED_MESSAGE,
  PRIZE_WINNER_ITEM_NOT_FOUND_MESSAGE,
} from "@juveco/shared/activity-prizes";
import { roundSoles } from "@juveco/shared/money";
import { type AnyColumn, and, asc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { loadActivityContributionMoney } from "../lib/contribution-money";
import { createPrizeSource, removePrizeSource, updatePrizeSource } from "../lib/prize-sources";
import { loadActivityPurchaseMoney, purchaseTotal } from "../lib/purchase-money";
import { loadDeliveryTotals } from "../lib/delivery-totals";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { noteSchema } from "../lib/person-input";
import { assertActivityOpen } from "../lib/project-guards";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

import { type TDb, findActivity, priceSchema } from "./activities";

export const ACTIVITY_FINANCE_ROUTES = {
  PRIZES: "/activities/:id/prizes",
  PRIZE: "/activities/:id/prizes/:prizeId",
  PRIZE_WINNER: "/activities/:id/prizes/:prizeId/winner",
  EXPENSES: "/activities/:id/expenses",
  EXPENSE: "/activities/:id/expenses/:expenseId",
  BALANCE: "/activities/:id/balance",
} as const;

const PRIZE_NOT_FOUND = "No encontramos ese premio.";
const EXPENSE_NOT_FOUND = "No encontramos ese gasto.";
const DONOR_NOT_FOUND = "No encontramos a quien lo donó.";
const DONOR_ORGANIZATION_NOT_FOUND = "No encontramos el negocio que lo donó.";
/* Los ids son UUID: de sobra. */
const ID_MAX_LENGTH = 64;

const collapseSpaces = (value: string) => value.replace(/\s+/g, " ");

export const requiredText = (maxLength: number, requiredMessage: string, lengthMessage: string) =>
  z.string(requiredMessage).trim().min(1, requiredMessage).max(maxLength, lengthMessage).transform(collapseSpaces);

/*
  Donado lleva quién lo donó y no lleva costo; comprado, al revés. Lo que no corresponde se
  descarta, así cambiar de donado a comprado no deja un donante colgado.
*/
const prizeSchema = z
  .object({
    name: requiredText(PRIZE_NAME_MAX_LENGTH, PRIZE_NAME_REQUIRED_MESSAGE, PRIZE_NAME_LENGTH_MESSAGE),
    origin: z.enum(PRIZE_ORIGINS, PRIZE_ORIGIN_REQUIRED_MESSAGE),
    donorId: z.string().min(1).max(ID_MAX_LENGTH).nullable().optional(),
    organizationId: z.string().min(1).max(ID_MAX_LENGTH).nullable().optional(),
    cost: priceSchema.nullable().optional(),
    note: noteSchema.optional(),
  })
  .superRefine((body, context) => {
    if (body.origin === EPrizeOrigin.DONATED && !body.donorId && !body.organizationId) {
      context.addIssue({ code: "custom", path: ["donorId"], message: PRIZE_DONOR_REQUIRED_MESSAGE });
    }
    if (body.origin === EPrizeOrigin.PURCHASED && (body.cost === null || body.cost === undefined)) {
      context.addIssue({ code: "custom", path: ["cost"], message: PRIZE_COST_REQUIRED_MESSAGE });
    }
  })
  .transform((body) => {
    const isDonated = body.origin === EPrizeOrigin.DONATED;
    /* Con negocio se guarda el negocio: la persona sale de él (su encargada), como en Aportes. */
    const organizationId = isDonated ? (body.organizationId ?? null) : null;
    return {
      name: body.name,
      origin: body.origin,
      donorId: isDonated && !organizationId ? (body.donorId ?? null) : null,
      organizationId,
      cost: body.origin === EPrizeOrigin.PURCHASED ? (body.cost ?? null) : null,
      note: body.note ?? null,
    };
  });

const expenseSchema = z.object({
  concept: requiredText(EXPENSE_CONCEPT_MAX_LENGTH, EXPENSE_CONCEPT_REQUIRED_MESSAGE, EXPENSE_CONCEPT_LENGTH_MESSAGE),
  amount: priceSchema,
  note: noteSchema.optional(),
});

/** Ganador del premio (acordado 2026-11-25): la cartilla; `null` lo quita. */
const winnerSchema = z.object({ itemId: z.string().min(1).nullable() });

/* El comprador de la cartilla ganadora: otra vez `users`, por eso va con alias. */
const winningItems = alias(activityItems, "winning_items");
const winners = alias(users, "winners");

interface IPrizeRow {
  prize: typeof activityPrizes.$inferSelect;
  donor: typeof users.$inferSelect | null;
  organization: typeof organizations.$inferSelect | null;
  cost: number | null;
  winningItem: typeof activityItems.$inferSelect | null;
  winner: typeof users.$inferSelect | null;
}

const toPersonName = (person: {
  id: string;
  firstName: string;
  paternalLastName: string | null;
  maternalLastName: string | null;
}) => ({
  id: person.id,
  firstName: person.firstName,
  paternalLastName: person.paternalLastName,
  maternalLastName: person.maternalLastName,
});

export const toPrizeResource = ({
  prize,
  donor,
  organization,
  cost,
  winningItem,
  winner,
}: IPrizeRow): IActivityPrizeResource => ({
  id: prize.id,
  activityId: prize.activityId,
  name: prize.name,
  origin: prize.origin,
  donor: prize.origin === EPrizeOrigin.DONATED && donor ? toPersonName(donor) : null,
  organization:
    prize.origin === EPrizeOrigin.DONATED && organization
      ? { id: organization.id, type: organization.type, name: organization.name }
      : null,
  cost: prize.origin === EPrizeOrigin.PURCHASED && cost !== null ? Number(cost) : null,
  note: prize.note,
  winner:
    winningItem && winner
      ? {
          itemId: winningItem.id,
          serial: winningItem.serial,
          buyer: toPersonName(winner),
        }
      : null,
  createdAt: prize.createdAt.toISOString(),
});

/** Un gasto o un ingreso: tienen las mismas columnas. */
export const toMovementResource = (row: typeof activityExpenses.$inferSelect): IActivityExpenseResource => ({
  id: row.id,
  activityId: row.activityId,
  concept: row.concept,
  amount: row.amount,
  note: row.note,
  createdAt: row.createdAt.toISOString(),
});

/* El costo del premio comprado es el total de su compra, redondeado por línea como en la boleta. */
const prizeCost = sql<number | null>`(
  select round(sum(round(${purchaseLines.quantity} * ${purchaseLines.unitPrice}, 2)), 2)
  from ${purchaseLines}
  where ${purchaseLines.purchaseId} = ${activityPrizes.purchaseId}
)`;

/*
  El donante es la persona del aporte y, si lo dio un negocio, también el negocio; el costo, el
  total de la compra (acordado 2026-12-09).
*/
export const selectPrizes = (db: TDb) =>
  db
    .select({
      prize: activityPrizes,
      donor: users,
      organization: organizations,
      cost: prizeCost,
      winningItem: winningItems,
      winner: winners,
    })
    .from(activityPrizes)
    .leftJoin(contributions, eq(contributions.id, activityPrizes.contributionId))
    .leftJoin(users, eq(users.id, contributions.userId))
    .leftJoin(organizations, eq(organizations.id, contributions.organizationId))
    .leftJoin(winningItems, eq(winningItems.id, activityPrizes.winningItemId))
    .leftJoin(winners, eq(winners.id, winningItems.buyerId));

const findPrize = async (db: TDb, activityId: string, prizeId: string) => {
  const row = await selectPrizes(db)
    .where(and(eq(activityPrizes.id, prizeId), eq(activityPrizes.activityId, activityId)))
    .get();
  if (!row) {
    throw notFound(PRIZE_NOT_FOUND);
  }
  return row;
};

const sourceIdsOf = (prize: typeof activityPrizes.$inferSelect) => ({
  contributionId: prize.contributionId,
  purchaseId: prize.purchaseId,
});

/* Aportes y compras piden proyecto: un premio solo se anota en actividades de un proyecto. */
const prizeContextOf = (activity: { id: string; projectId: string | null }, memberId: string) => {
  if (!activity.projectId) {
    throw badRequest(PRIZE_ACTIVITY_PROJECT_MESSAGE);
  }
  return { projectId: activity.projectId, activityId: activity.id, memberId };
};

const findExpense = async (db: TDb, activityId: string, expenseId: string) => {
  const row = await db
    .select()
    .from(activityExpenses)
    .where(and(eq(activityExpenses.id, expenseId), eq(activityExpenses.activityId, activityId)))
    .get();
  if (!row) {
    throw notFound(EXPENSE_NOT_FOUND);
  }
  return row;
};

/*
  Quién lo donó, ya comprobado: la persona elegida o, si se eligió un negocio, su encargada con
  el negocio (como en Aportes). Comprado no tiene donante.
*/
const resolvePrizeDonor = async (
  db: TDb,
  body: { donorId: string | null; organizationId: string | null },
): Promise<{ donorId: string | null; organizationId: string | null }> => {
  if (body.organizationId) {
    const organization = await db
      .select({ ownerUserId: organizations.ownerUserId })
      .from(organizations)
      .where(eq(organizations.id, body.organizationId))
      .get();
    if (!organization) {
      throw badRequest(DONOR_ORGANIZATION_NOT_FOUND);
    }
    return { donorId: organization.ownerUserId, organizationId: body.organizationId };
  }
  if (!body.donorId) {
    return { donorId: null, organizationId: null };
  }
  const donor = await db.select({ id: users.id }).from(users).where(eq(users.id, body.donorId)).get();
  if (!donor) {
    throw badRequest(DONOR_NOT_FOUND);
  }
  return { donorId: body.donorId, organizationId: null };
};

const sumOf = (column: AnyColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

/**
 * Lo que entra (cobrado y esperado) menos premios comprados y gastos. Lo que entra suma lo
 * vendido, los ingresos y el dinero de los aportes a la actividad. Los pagos de inscripción de los equipos no cuentan: lo que llega del
 * campeonato se anota como ingreso (Thony, 2026-11-25).
 *
 * Lo vendido sale de las entregas del equipo si la actividad tiene alguna (Thony, 2026-12-08):
 * cobrado = lo entregado; esperado = cantidad × precio (o lo entregado, si no se anotó la
 * cantidad). Si no, de la lista de ítems y sus pagos.
 */
export const buildBalance = async (db: TDb, activityId: string): Promise<IActivityBalance> => {
  const [
    expectedRow,
    collectedRow,
    purchasedRow,
    donatedRow,
    expensesRow,
    incomesRow,
    deliveries,
    contributions,
    purchases,
  ] = await Promise.all([
    db
      .select({ total: sumOf(activityItems.price) })
      .from(activityItems)
      /* Las anuladas por un cambio no se cobran: su reemplazo ya suma su precio. */
      .where(and(eq(activityItems.activityId, activityId), isNull(activityItems.voidedAt)))
      .get(),
    db
      .select({ total: sumOf(activityItemPayments.amount) })
      .from(activityItemPayments)
      .innerJoin(activityItems, eq(activityItems.id, activityItemPayments.itemId))
      .where(eq(activityItems.activityId, activityId))
      .get(),
    /* Lo comprado para premios: sus compras no van en las compras de la actividad. */
    db
      .select({ total: purchaseTotal })
      .from(activityPrizes)
      .innerJoin(purchaseLines, eq(purchaseLines.purchaseId, activityPrizes.purchaseId))
      .where(eq(activityPrizes.activityId, activityId))
      .get(),
    db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(activityPrizes)
      .where(and(eq(activityPrizes.activityId, activityId), eq(activityPrizes.origin, EPrizeOrigin.DONATED)))
      .get(),
    db
      .select({ total: sumOf(activityExpenses.amount) })
      .from(activityExpenses)
      .where(eq(activityExpenses.activityId, activityId))
      .get(),
    db
      .select({ total: sumOf(activityIncomes.amount) })
      .from(activityIncomes)
      .where(and(eq(activityIncomes.activityId, activityId), isNull(activityIncomes.deliveredById)))
      .get(),
    findActivity(db, activityId).then((found) => loadDeliveryTotals(db, activityId, found.defaultPrice)),
    loadActivityContributionMoney(db, activityId),
    loadActivityPurchaseMoney(db, activityId),
  ]);

  const incomes = roundSoles((incomesRow?.total ?? 0) + contributions);
  const isFromDeliveries = deliveries.deliveryCount > 0;
  const salesExpected = isFromDeliveries ? deliveries.sold : (expectedRow?.total ?? 0);
  const salesCollected = isFromDeliveries ? deliveries.delivered : (collectedRow?.total ?? 0);
  const expected = roundSoles(salesExpected + incomes);
  const collected = roundSoles(salesCollected + incomes);
  const purchasedPrizes = roundSoles(purchasedRow?.total ?? 0);
  /* Las compras de la actividad van dentro de sus gastos: todo lo que resta gastos las incluye. */
  const expenses = roundSoles((expensesRow?.total ?? 0) + purchases);

  return {
    collected,
    expected,
    incomes,
    contributions,
    purchasedPrizes,
    expenses,
    purchases,
    currentProfit: roundSoles(collected - purchasedPrizes - expenses),
    expectedProfit: roundSoles(expected - purchasedPrizes - expenses),
    donatedPrizeCount: donatedRow?.count ?? 0,
    isFromDeliveries,
  };
};

/**
 * Premios, gastos y balance de una actividad (acordado 2026-11-07). Cualquier administrador
 * agrega, edita y elimina, igual que las cartillas.
 */
export const activityFinanceRoutes = new Hono<TAppEnv>()
  .get(ACTIVITY_FINANCE_ROUTES.PRIZES, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    const rows = await selectPrizes(db)
      .where(eq(activityPrizes.activityId, activity.id))
      .orderBy(asc(activityPrizes.createdAt));
    return ok(context, rows.map(toPrizeResource));
  })

  .post(ACTIVITY_FINANCE_ROUTES.PRIZES, requireAdmin, validateJson(prizeSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);
    const sourceContext = prizeContextOf(activity, context.get("user").id);
    const donor = await resolvePrizeDonor(db, body);

    const source = await createPrizeSource(db, sourceContext, { ...body, ...donor });
    const id = newId();
    await db
      .insert(activityPrizes)
      .values({ id, activityId: activity.id, name: body.name, origin: body.origin, note: body.note, ...source });

    return ok(context, toPrizeResource(await findPrize(db, activity.id, id)), 201);
  })

  /* Se manda el premio completo: así donado/comprado se valida siempre junto con lo suyo. */
  .patch(ACTIVITY_FINANCE_ROUTES.PRIZE, requireAdmin, validateJson(prizeSchema), async (context) => {
    const body = context.req.valid("json");
    const activityId = context.req.param("id");
    const prizeId = context.req.param("prizeId");
    const db = createDb();

    const activity = await findActivity(db, activityId);
    await assertActivityOpen(db, activity);
    const sourceContext = prizeContextOf(activity, context.get("user").id);
    const { prize } = await findPrize(db, activityId, prizeId);
    const donor = await resolvePrizeDonor(db, body);

    const source = await updatePrizeSource(db, sourceContext, sourceIdsOf(prize), { ...body, ...donor });
    await db
      .update(activityPrizes)
      .set({ name: body.name, origin: body.origin, note: body.note, ...source })
      .where(eq(activityPrizes.id, prizeId));

    return ok(context, toPrizeResource(await findPrize(db, activityId, prizeId)));
  })

  /* Se va con su aporte o su compra: sin premio no tienen razón de estar. */
  .delete(ACTIVITY_FINANCE_ROUTES.PRIZE, requireAdmin, async (context) => {
    const activityId = context.req.param("id");
    const prizeId = context.req.param("prizeId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    const { prize } = await findPrize(db, activityId, prizeId);
    await db.delete(activityPrizes).where(eq(activityPrizes.id, prizeId));
    await removePrizeSource(db, sourceIdsOf(prize));

    return ok(context, { id: prizeId });
  })

  /*
    El ganador se marca aparte del premio: se hace en vivo durante el sorteo y no toca el
    resto de sus datos. Cualquier cartilla de la actividad, aun anulada: ese día alguien
    podría cantar con la que perdió.
  */
  .put(ACTIVITY_FINANCE_ROUTES.PRIZE_WINNER, requireAdmin, validateJson(winnerSchema), async (context) => {
    const { itemId } = context.req.valid("json");
    const activityId = context.req.param("id");
    const prizeId = context.req.param("prizeId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    await findPrize(db, activityId, prizeId);
    if (itemId) {
      const item = await db
        .select({ id: activityItems.id })
        .from(activityItems)
        .where(and(eq(activityItems.id, itemId), eq(activityItems.activityId, activityId)))
        .get();
      if (!item) {
        throw badRequest(PRIZE_WINNER_ITEM_NOT_FOUND_MESSAGE);
      }
    }
    await db.update(activityPrizes).set({ winningItemId: itemId }).where(eq(activityPrizes.id, prizeId));

    return ok(context, toPrizeResource(await findPrize(db, activityId, prizeId)));
  })

  .get(ACTIVITY_FINANCE_ROUTES.EXPENSES, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    const rows = await db
      .select()
      .from(activityExpenses)
      .where(eq(activityExpenses.activityId, activity.id))
      .orderBy(asc(activityExpenses.createdAt));
    return ok(context, rows.map(toMovementResource));
  })

  .post(ACTIVITY_FINANCE_ROUTES.EXPENSES, requireAdmin, validateJson(expenseSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);

    const id = newId();
    await db.insert(activityExpenses).values({
      id,
      activityId: activity.id,
      concept: body.concept,
      amount: body.amount,
      note: body.note ?? null,
    });

    return ok(context, toMovementResource(await findExpense(db, activity.id, id)), 201);
  })

  .patch(ACTIVITY_FINANCE_ROUTES.EXPENSE, requireAdmin, validateJson(expenseSchema), async (context) => {
    const body = context.req.valid("json");
    const activityId = context.req.param("id");
    const expenseId = context.req.param("expenseId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    await findExpense(db, activityId, expenseId);
    await db
      .update(activityExpenses)
      .set({ concept: body.concept, amount: body.amount, note: body.note ?? null })
      .where(eq(activityExpenses.id, expenseId));

    return ok(context, toMovementResource(await findExpense(db, activityId, expenseId)));
  })

  .delete(ACTIVITY_FINANCE_ROUTES.EXPENSE, requireAdmin, async (context) => {
    const activityId = context.req.param("id");
    const expenseId = context.req.param("expenseId");
    const db = createDb();

    await assertActivityOpen(db, await findActivity(db, activityId));
    await findExpense(db, activityId, expenseId);
    await db.delete(activityExpenses).where(eq(activityExpenses.id, expenseId));

    return ok(context, { id: expenseId });
  })

  .get(ACTIVITY_FINANCE_ROUTES.BALANCE, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    return ok(context, await buildBalance(db, activity.id));
  });
