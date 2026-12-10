import { createDb } from "@juveco/db";
import { articles } from "@juveco/db/schema/articles";
import { contributionLines, contributions } from "@juveco/db/schema/contributions";
import { projectSupplies, purchaseLines, purchases } from "@juveco/db/schema/supplies";
import { users } from "@juveco/db/schema/users";
import type { IContributionArticle } from "@juveco/shared/contributions";
import { isIsoDate } from "@juveco/shared/dates";
import { roundSoles } from "@juveco/shared/money";
import {
  type IProjectSupplies,
  type IPurchaseLineResource,
  type IPurchaseResource,
  type ISupplyRow,
  type ISupplyTotals,
  PURCHASE_ACTIVITY_PROJECT_MESSAGE,
  PURCHASE_ARTICLE_NOT_FOUND_MESSAGE,
  PURCHASE_BUYER_MESSAGE,
  PURCHASE_DATE_MESSAGE,
  PURCHASE_LINES_LENGTH_MESSAGE,
  PURCHASE_LINES_REQUIRED_MESSAGE,
  PURCHASE_MAX_LINES,
  PURCHASE_NOTE_LENGTH_MESSAGE,
  PURCHASE_NOTE_MAX_LENGTH,
  PURCHASE_QUANTITY_MESSAGE,
  SUPPLY_ARTICLE_REQUIRED_MESSAGE,
  SUPPLY_INITIAL_MESSAGE,
  SUPPLY_NEEDED_MESSAGE,
  SUPPLY_TAKEN_MESSAGE,
  estimateOf,
  missingOf,
} from "@juveco/shared/supplies";
import { type SQL, and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { badRequest, conflict, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { assertActivityOpen, assertProjectOpen } from "../lib/project-guards";
import { isNotPrizePurchase } from "../lib/purchase-money";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

import { type TDb, assertIsAdmin, findActivity, priceSchema } from "./activities";
import { optionalLongText } from "./organizations";
import { findProject } from "./projects";

export const SUPPLY_ROUTES = {
  PROJECT_SUPPLIES: "/projects/:id/supplies",
  SUPPLY: "/supplies/:id",
  PROJECT_PURCHASES: "/projects/:id/purchases",
  PURCHASE: "/purchases/:id",
  ACTIVITY_PURCHASES: "/activities/:id/purchases",
  ACTIVITY_PURCHASE: "/activities/:id/purchases/:purchaseId",
} as const;

const SUPPLY_NOT_FOUND = "No encontramos esa fila del presupuesto.";
const PURCHASE_NOT_FOUND = "No encontramos esa compra.";

const quantitySchema = (message: string) => z.number(message).positive(message);

const supplySchema = z.object({
  articleId: z.string(SUPPLY_ARTICLE_REQUIRED_MESSAGE).min(1, SUPPLY_ARTICLE_REQUIRED_MESSAGE),
  neededQuantity: quantitySchema(SUPPLY_NEEDED_MESSAGE),
  initialQuantity: z.number(SUPPLY_INITIAL_MESSAGE).min(0, SUPPLY_INITIAL_MESSAGE),
  estimatedUnitPrice: priceSchema
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

const purchaseLineSchema = z.object({
  articleId: z.string(PURCHASE_ARTICLE_NOT_FOUND_MESSAGE).min(1, PURCHASE_ARTICLE_NOT_FOUND_MESSAGE),
  quantity: quantitySchema(PURCHASE_QUANTITY_MESSAGE),
  unitPrice: priceSchema,
});

const purchaseSchema = z.object({
  purchasedOn: z.string(PURCHASE_DATE_MESSAGE).refine(isIsoDate, PURCHASE_DATE_MESSAGE),
  purchasedById: z.string(PURCHASE_BUYER_MESSAGE).min(1, PURCHASE_BUYER_MESSAGE),
  note: optionalLongText(PURCHASE_NOTE_MAX_LENGTH, PURCHASE_NOTE_LENGTH_MESSAGE),
  lines: z
    .array(purchaseLineSchema)
    .min(1, PURCHASE_LINES_REQUIRED_MESSAGE)
    .max(PURCHASE_MAX_LINES, PURCHASE_LINES_LENGTH_MESSAGE),
});

type TSupplyBody = z.output<typeof supplySchema>;
type TPurchaseBody = z.output<typeof purchaseSchema>;
type TArticleRow = typeof articles.$inferSelect;

const toArticle = (article: TArticleRow): IContributionArticle => ({
  id: article.id,
  name: article.name,
  category: article.category,
  unit: article.unit,
});

const lineAmount = (quantity: number, unitPrice: number) => roundSoles(quantity * unitPrice);

const sumSoles = (amounts: (number | null)[]) => roundSoles(amounts.reduce<number>((total, amount) => total + (amount ?? 0), 0));

/*
  Lo del evento: sin actividad. Lo de una actividad: solo esa y sin las de sus premios, que se
  ven y se editan desde Premios.
*/
const eventPurchases = (projectId: string) => and(eq(purchases.projectId, projectId), isNull(purchases.activityId)) as SQL;
const activityPurchases = (db: TDb, activityId: string) =>
  and(eq(purchases.activityId, activityId), isNotPrizePurchase(db)) as SQL;

/* Las compras con sus líneas, de la más reciente a la más antigua. */
const loadPurchases = async (db: TDb, where: SQL): Promise<IPurchaseResource[]> => {
  const rows = await db
    .select({ purchase: purchases, buyer: users })
    .from(purchases)
    .innerJoin(users, eq(users.id, purchases.purchasedById))
    .where(where)
    .orderBy(desc(purchases.purchasedOn), desc(purchases.createdAt));
  if (rows.length === 0) {
    return [];
  }

  const lineRows = await db
    .select({ line: purchaseLines, article: articles })
    .from(purchaseLines)
    .innerJoin(articles, eq(articles.id, purchaseLines.articleId))
    .where(
      inArray(
        purchaseLines.purchaseId,
        rows.map((row) => row.purchase.id),
      ),
    )
    .orderBy(asc(purchaseLines.createdAt));

  const linesByPurchase = new Map<string, IPurchaseLineResource[]>();
  for (const { line, article } of lineRows) {
    const resource: IPurchaseLineResource = {
      id: line.id,
      article: toArticle(article),
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      amount: lineAmount(line.quantity, line.unitPrice),
    };
    linesByPurchase.set(line.purchaseId, [...(linesByPurchase.get(line.purchaseId) ?? []), resource]);
  }

  return rows.map(({ purchase, buyer }) => {
    const lines = linesByPurchase.get(purchase.id) ?? [];
    return {
      id: purchase.id,
      projectId: purchase.projectId,
      purchasedOn: purchase.purchasedOn,
      purchasedBy: {
        id: buyer.id,
        firstName: buyer.firstName,
        paternalLastName: buyer.paternalLastName,
        maternalLastName: buyer.maternalLastName,
      },
      note: purchase.note,
      lines,
      total: sumSoles(lines.map((line) => line.amount)),
    };
  });
};

const sumQuantity = sql<number>`coalesce(sum(${contributionLines.quantity}), 0)`.mapWith(Number);
const sumPurchasedQuantity = sql<number>`coalesce(sum(${purchaseLines.quantity}), 0)`.mapWith(Number);
const sumPurchasedAmount = sql<number>`coalesce(sum(round(${purchaseLines.quantity} * ${purchaseLines.unitPrice}, 2)), 0)`.mapWith(
  Number,
);

/**
 * Una fila por artículo o servicio: los de la lista y los que llegaron donados o comprados para el
 * evento sin estar en ella. Lo donado o comprado para una actividad no entra: queda en ella.
 */
const buildSupplyRows = async (db: TDb, projectId: string): Promise<ISupplyRow[]> => {
  const [supplies, donated, purchased] = await Promise.all([
    db.select().from(projectSupplies).where(eq(projectSupplies.projectId, projectId)),
    db
      .select({ articleId: contributionLines.articleId, quantity: sumQuantity })
      .from(contributionLines)
      .innerJoin(contributions, eq(contributions.id, contributionLines.contributionId))
      .where(
        and(
          eq(contributions.projectId, projectId),
          isNull(contributions.activityId),
          isNotNull(contributionLines.articleId),
        ),
      )
      .groupBy(contributionLines.articleId),
    db
      .select({ articleId: purchaseLines.articleId, quantity: sumPurchasedQuantity, amount: sumPurchasedAmount })
      .from(purchaseLines)
      .innerJoin(purchases, eq(purchases.id, purchaseLines.purchaseId))
      .where(eventPurchases(projectId))
      .groupBy(purchaseLines.articleId),
  ]);

  const supplyByArticle = new Map(supplies.map((supply) => [supply.articleId, supply]));
  const donatedByArticle = new Map(donated.map((row) => [row.articleId ?? "", row.quantity]));
  const purchasedByArticle = new Map(purchased.map((row) => [row.articleId, row]));
  const articleIds = [...new Set([...supplyByArticle.keys(), ...donatedByArticle.keys(), ...purchasedByArticle.keys()])];
  if (articleIds.length === 0) {
    return [];
  }

  const articleRows = await db.select().from(articles).where(inArray(articles.id, articleIds)).orderBy(asc(articles.name));

  return articleRows.map((article): ISupplyRow => {
    const supply = supplyByArticle.get(article.id);
    const donatedQuantity = donatedByArticle.get(article.id) ?? 0;
    const purchasedRow = purchasedByArticle.get(article.id);
    const purchasedQuantity = purchasedRow?.quantity ?? 0;
    const initialQuantity = supply?.initialQuantity ?? 0;
    const estimatedUnitPrice = supply?.estimatedUnitPrice ?? null;
    const missingQuantity = supply
      ? missingOf(supply.neededQuantity, initialQuantity, donatedQuantity, purchasedQuantity)
      : null;
    return {
      article: toArticle(article),
      supplyId: supply?.id ?? null,
      neededQuantity: supply?.neededQuantity ?? null,
      initialQuantity,
      estimatedUnitPrice,
      donatedQuantity,
      purchasedQuantity,
      purchasedAmount: roundSoles(purchasedRow?.amount ?? 0),
      missingQuantity,
      remainingAmount: estimateOf(missingQuantity, estimatedUnitPrice),
    };
  });
};

const buildTotals = (rows: ISupplyRow[], eventPurchaseList: IPurchaseResource[]): ISupplyTotals => ({
  estimated: sumSoles(rows.map((row) => estimateOf(row.neededQuantity, row.estimatedUnitPrice))),
  spent: sumSoles(eventPurchaseList.map((purchase) => purchase.total)),
  remaining: sumSoles(rows.map((row) => row.remainingAmount)),
});

const buildProjectSupplies = async (db: TDb, projectId: string): Promise<IProjectSupplies> => {
  const [rows, projectPurchases] = await Promise.all([
    buildSupplyRows(db, projectId),
    loadPurchases(db, eventPurchases(projectId)),
  ]);
  return { rows, totals: buildTotals(rows, projectPurchases), purchases: projectPurchases };
};

const assertArticleExists = async (db: TDb, articleId: string) => {
  const article = await db.select({ id: articles.id }).from(articles).where(eq(articles.id, articleId)).get();
  if (!article) {
    throw badRequest(PURCHASE_ARTICLE_NOT_FOUND_MESSAGE);
  }
};

const assertSupplyAvailable = async (db: TDb, projectId: string, body: TSupplyBody, exceptId?: string) => {
  const existing = await db
    .select({ id: projectSupplies.id })
    .from(projectSupplies)
    .where(and(eq(projectSupplies.projectId, projectId), eq(projectSupplies.articleId, body.articleId)))
    .get();
  if (existing && existing.id !== exceptId) {
    throw conflict(SUPPLY_TAKEN_MESSAGE);
  }
};

/** Que quien compró sea de la directiva y que los artículos existan. */
const assertPurchaseReferences = async (db: TDb, body: TPurchaseBody) => {
  await assertIsAdmin(db, body.purchasedById, PURCHASE_BUYER_MESSAGE);

  const articleIds = [...new Set(body.lines.map((line) => line.articleId))];
  const found = await db.select({ id: articles.id }).from(articles).where(inArray(articles.id, articleIds));
  if (found.length !== articleIds.length) {
    throw badRequest(PURCHASE_ARTICLE_NOT_FOUND_MESSAGE);
  }
};

const toPurchaseValues = (body: TPurchaseBody) => ({
  purchasedOn: body.purchasedOn,
  purchasedById: body.purchasedById,
  note: body.note,
});

const toLineValues = (purchaseId: string, body: TPurchaseBody) =>
  body.lines.map((line) => ({
    id: newId(),
    purchaseId,
    articleId: line.articleId,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
  }));

const insertPurchase = (db: TDb, values: { projectId: string; activityId: string | null }, body: TPurchaseBody) => {
  const id = newId();
  return db.batch([
    db.insert(purchases).values({ id, ...values, ...toPurchaseValues(body) }),
    ...toLineValues(id, body).map((line) => db.insert(purchaseLines).values(line)),
  ]);
};

const replacePurchase = (db: TDb, id: string, body: TPurchaseBody) =>
  db.batch([
    db.update(purchases).set(toPurchaseValues(body)).where(eq(purchases.id, id)),
    db.delete(purchaseLines).where(eq(purchaseLines.purchaseId, id)),
    ...toLineValues(id, body).map((line) => db.insert(purchaseLines).values(line)),
  ]);

const removePurchase = (db: TDb, id: string) =>
  db.batch([db.delete(purchaseLines).where(eq(purchaseLines.purchaseId, id)), db.delete(purchases).where(eq(purchases.id, id))]);

const findSupplyProjectId = async (db: TDb, id: string): Promise<string> => {
  const row = await db.select({ projectId: projectSupplies.projectId }).from(projectSupplies).where(eq(projectSupplies.id, id)).get();
  if (!row) {
    throw notFound(SUPPLY_NOT_FOUND);
  }
  return row.projectId;
};

/* Una compra del evento: la de una actividad se edita desde la actividad. */
const findEventPurchaseProjectId = async (db: TDb, id: string): Promise<string> => {
  const row = await db
    .select({ projectId: purchases.projectId })
    .from(purchases)
    .where(and(eq(purchases.id, id), isNull(purchases.activityId)))
    .get();
  if (!row) {
    throw notFound(PURCHASE_NOT_FOUND);
  }
  return row.projectId;
};

const assertActivityPurchase = async (db: TDb, activityId: string, purchaseId: string) => {
  const row = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(and(eq(purchases.id, purchaseId), activityPurchases(db, activityId)))
    .get();
  if (!row) {
    throw notFound(PURCHASE_NOT_FOUND);
  }
};

/**
 * Presupuesto del evento y compras (acordado 2026-12-09). Cualquier administrador anota mientras el
 * proyecto esté abierto. En el presupuesto cada cambio devuelve la pestaña entera: lo que falta
 * depende de todo lo demás. En una actividad, cada cambio devuelve sus compras.
 */
export const supplyRoutes = new Hono<TAppEnv>()
  .get(SUPPLY_ROUTES.PROJECT_SUPPLIES, requireAdmin, async (context) => {
    const db = createDb();
    const { project } = await findProject(db, context.req.param("id"));
    return ok(context, await buildProjectSupplies(db, project.id));
  })

  .post(SUPPLY_ROUTES.PROJECT_SUPPLIES, requireAdmin, validateJson(supplySchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const { project } = await findProject(db, context.req.param("id"));
    await assertProjectOpen(db, project.id);
    await assertArticleExists(db, body.articleId);
    await assertSupplyAvailable(db, project.id, body);

    await db.insert(projectSupplies).values({ id: newId(), projectId: project.id, ...body });
    return ok(context, await buildProjectSupplies(db, project.id), 201);
  })

  .patch(SUPPLY_ROUTES.SUPPLY, requireAdmin, validateJson(supplySchema), async (context) => {
    const body = context.req.valid("json");
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findSupplyProjectId(db, id);
    await assertProjectOpen(db, projectId);
    await assertArticleExists(db, body.articleId);
    await assertSupplyAvailable(db, projectId, body, id);

    await db.update(projectSupplies).set(body).where(eq(projectSupplies.id, id));
    return ok(context, await buildProjectSupplies(db, projectId));
  })

  .delete(SUPPLY_ROUTES.SUPPLY, requireAdmin, async (context) => {
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findSupplyProjectId(db, id);
    await assertProjectOpen(db, projectId);

    await db.delete(projectSupplies).where(eq(projectSupplies.id, id));
    return ok(context, await buildProjectSupplies(db, projectId));
  })

  .post(SUPPLY_ROUTES.PROJECT_PURCHASES, requireAdmin, validateJson(purchaseSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const { project } = await findProject(db, context.req.param("id"));
    await assertProjectOpen(db, project.id);
    await assertPurchaseReferences(db, body);

    await insertPurchase(db, { projectId: project.id, activityId: null }, body);
    return ok(context, await buildProjectSupplies(db, project.id), 201);
  })

  .patch(SUPPLY_ROUTES.PURCHASE, requireAdmin, validateJson(purchaseSchema), async (context) => {
    const body = context.req.valid("json");
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findEventPurchaseProjectId(db, id);
    await assertProjectOpen(db, projectId);
    await assertPurchaseReferences(db, body);

    await replacePurchase(db, id, body);
    return ok(context, await buildProjectSupplies(db, projectId));
  })

  .delete(SUPPLY_ROUTES.PURCHASE, requireAdmin, async (context) => {
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findEventPurchaseProjectId(db, id);
    await assertProjectOpen(db, projectId);

    await removePurchase(db, id);
    return ok(context, await buildProjectSupplies(db, projectId));
  })

  /* Las compras de una actividad (Thony, 2026-12-09): se anotan en su resumen y restan de su balance. */
  .get(SUPPLY_ROUTES.ACTIVITY_PURCHASES, requireAdmin, async (context) => {
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    return ok(context, await loadPurchases(db, activityPurchases(db, activity.id)));
  })

  .post(SUPPLY_ROUTES.ACTIVITY_PURCHASES, requireAdmin, validateJson(purchaseSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    /* Una compra siempre es de un proyecto: una actividad suelta no lleva compras. */
    if (!activity.projectId) {
      throw badRequest(PURCHASE_ACTIVITY_PROJECT_MESSAGE);
    }
    await assertActivityOpen(db, activity);
    await assertPurchaseReferences(db, body);

    await insertPurchase(db, { projectId: activity.projectId, activityId: activity.id }, body);
    return ok(context, await loadPurchases(db, activityPurchases(db, activity.id)), 201);
  })

  .patch(SUPPLY_ROUTES.ACTIVITY_PURCHASE, requireAdmin, validateJson(purchaseSchema), async (context) => {
    const body = context.req.valid("json");
    const purchaseId = context.req.param("purchaseId");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);
    await assertActivityPurchase(db, activity.id, purchaseId);
    await assertPurchaseReferences(db, body);

    await replacePurchase(db, purchaseId, body);
    return ok(context, await loadPurchases(db, activityPurchases(db, activity.id)));
  })

  .delete(SUPPLY_ROUTES.ACTIVITY_PURCHASE, requireAdmin, async (context) => {
    const purchaseId = context.req.param("purchaseId");
    const db = createDb();
    const activity = await findActivity(db, context.req.param("id"));
    await assertActivityOpen(db, activity);
    await assertActivityPurchase(db, activity.id, purchaseId);

    await removePurchase(db, purchaseId);
    return ok(context, await loadPurchases(db, activityPurchases(db, activity.id)));
  });
