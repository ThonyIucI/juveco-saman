import { createDb } from "@juveco/db";
import { articles } from "@juveco/db/schema/articles";
import { contributionLines } from "@juveco/db/schema/contributions";
import { projectSupplies, purchaseLines } from "@juveco/db/schema/supplies";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_CATEGORY_REQUIRED_MESSAGE,
  ARTICLE_NAME_LENGTH_MESSAGE,
  ARTICLE_NAME_MAX_LENGTH,
  ARTICLE_NAME_REQUIRED_MESSAGE,
  ARTICLE_NAME_TAKEN_MESSAGE,
  ARTICLE_UNITS,
  ARTICLE_UNIT_REQUIRED_MESSAGE,
  type IArticleResource,
} from "@juveco/shared/articles";
import { asc, eq, isNotNull, sql } from "drizzle-orm";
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

export const ARTICLE_ROUTES = {
  ARTICLES: "/articles",
  ARTICLE: "/articles/:id",
} as const;

const ARTICLE_NOT_FOUND = "No encontramos ese artículo.";

const articleSchema = z.object({
  name: requiredText(ARTICLE_NAME_MAX_LENGTH, ARTICLE_NAME_REQUIRED_MESSAGE, ARTICLE_NAME_LENGTH_MESSAGE),
  category: z.enum(ARTICLE_CATEGORIES, ARTICLE_CATEGORY_REQUIRED_MESSAGE),
  unit: z.enum(ARTICLE_UNITS, ARTICLE_UNIT_REQUIRED_MESSAGE),
});

const countSql = sql<number>`count(*)`.mapWith(Number);

/* Cuántos registros usan cada artículo: líneas de aportes y de compras, e insumos. */
const loadUsage = async (db: TDb): Promise<Map<string, number>> => {
  const [contributed, purchased, supplied] = await Promise.all([
    db
      .select({ articleId: contributionLines.articleId, count: countSql })
      .from(contributionLines)
      .where(isNotNull(contributionLines.articleId))
      .groupBy(contributionLines.articleId),
    db
      .select({ articleId: purchaseLines.articleId, count: countSql })
      .from(purchaseLines)
      .groupBy(purchaseLines.articleId),
    db
      .select({ articleId: projectSupplies.articleId, count: countSql })
      .from(projectSupplies)
      .groupBy(projectSupplies.articleId),
  ]);
  const usage = new Map<string, number>();
  for (const row of [...contributed, ...purchased, ...supplied]) {
    const key = row.articleId ?? "";
    usage.set(key, (usage.get(key) ?? 0) + row.count);
  }
  return usage;
};

const toArticleResource = (row: typeof articles.$inferSelect, usageCount: number): IArticleResource => ({
  id: row.id,
  name: row.name,
  category: row.category,
  unit: row.unit,
  usageCount,
});

const findArticle = async (db: TDb, id: string) => {
  const row = await db.select().from(articles).where(eq(articles.id, id)).get();
  if (!row) {
    throw notFound(ARTICLE_NOT_FOUND);
  }
  return row;
};

/* `lower` de SQLite no baja tildes: «AZÚCAR» y «azúcar» se comparan acá para dar el aviso. */
const assertNameAvailable = async (db: TDb, name: string, exceptId?: string) => {
  const key = name.toLocaleLowerCase("es");
  const rows = await db.select({ id: articles.id, name: articles.name }).from(articles);
  if (rows.some((row) => row.id !== exceptId && row.name.toLocaleLowerCase("es") === key)) {
    throw conflict(ARTICLE_NAME_TAKEN_MESSAGE);
  }
};

/**
 * Catálogo de artículos (acordado 2026-12-09). Se crean al escribirlos en una línea; la unidad se
 * puede corregir y la pantalla avisa si ya hay líneas que se leerán en la nueva.
 */
export const articleRoutes = new Hono<TAppEnv>()
  .get(ARTICLE_ROUTES.ARTICLES, requireAdmin, async (context) => {
    const db = createDb();
    const [rows, usage] = await Promise.all([db.select().from(articles).orderBy(asc(articles.name)), loadUsage(db)]);
    return ok(
      context,
      rows.map((row) => toArticleResource(row, usage.get(row.id) ?? 0)),
    );
  })

  .post(ARTICLE_ROUTES.ARTICLES, requireAdmin, validateJson(articleSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    await assertNameAvailable(db, body.name);

    const id = newId();
    await db.insert(articles).values({ id, ...body });
    return ok(context, toArticleResource(await findArticle(db, id), 0), 201);
  })

  .patch(ARTICLE_ROUTES.ARTICLE, requireAdmin, validateJson(articleSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const current = await findArticle(db, context.req.param("id"));
    await assertNameAvailable(db, body.name, current.id);

    await db.update(articles).set(body).where(eq(articles.id, current.id));
    const usage = await loadUsage(db);
    return ok(context, toArticleResource(await findArticle(db, current.id), usage.get(current.id) ?? 0));
  });
