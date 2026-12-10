import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { articles } from "@juveco/db/schema/articles";
import { contributionLines, contributions } from "@juveco/db/schema/contributions";
import { purchaseLines, purchases } from "@juveco/db/schema/supplies";
import { EPrizeOrigin, type TPrizeOrigin } from "@juveco/shared/activity-prizes";
import { EArticleCategory, EArticleUnit } from "@juveco/shared/articles";
import { EContributionStatus } from "@juveco/shared/contributions";
import { todayInLima } from "@juveco/shared/dates";
import { and, eq, isNotNull, notExists } from "drizzle-orm";

import type { TDb } from "../routes/activities";

import { newId } from "./ids";

/*
  El origen de un premio (acordado 2026-12-09): donado es un aporte de su actividad, con su
  donante y una línea del artículo; comprado es una compra de su actividad con una línea al costo.
  Quien registra el premio queda como quien lo recibió o lo compró, con la fecha de hoy; se puede
  corregir desde Aportes.
*/

export interface IPrizeSourceBody {
  name: string;
  origin: TPrizeOrigin;
  donorId: string | null;
  cost: number | null;
}

interface IPrizeSourceContext {
  projectId: string;
  activityId: string;
  /** Quien registra el premio. */
  memberId: string;
}

export interface IPrizeSourceIds {
  contributionId: string | null;
  purchaseId: string | null;
}

/**
 * El artículo del premio en el catálogo: si ya hay uno con ese nombre (sin importar mayúsculas)
 * se usa ese; si no, se crea en «Otros», por unidad.
 */
export const findOrCreatePrizeArticle = async (db: TDb, name: string): Promise<string> => {
  const key = name.toLocaleLowerCase("es");
  const rows = await db.select({ id: articles.id, name: articles.name }).from(articles);
  const existing = rows.find((row) => row.name.toLocaleLowerCase("es") === key);
  if (existing) {
    return existing.id;
  }
  const id = newId();
  await db.insert(articles).values({ id, name, category: EArticleCategory.OTHER, unit: EArticleUnit.UNIT });
  return id;
};

/** Crea el aporte o la compra del premio y devuelve a cuál apunta. */
export const createPrizeSource = async (
  db: TDb,
  context: IPrizeSourceContext,
  body: IPrizeSourceBody,
): Promise<IPrizeSourceIds> => {
  const articleId = await findOrCreatePrizeArticle(db, body.name);
  const today = todayInLima();

  if (body.origin === EPrizeOrigin.DONATED && body.donorId) {
    const contributionId = newId();
    await db.batch([
      db.insert(contributions).values({
        id: contributionId,
        projectId: context.projectId,
        activityId: context.activityId,
        userId: body.donorId,
        organizationId: null,
        hasLetter: false,
        status: EContributionStatus.RECEIVED,
        followerId: null,
        note: null,
      }),
      db.insert(contributionLines).values({
        id: newId(),
        contributionId,
        articleId,
        quantity: 1,
        method: null,
        receivedOn: today,
        receivedById: context.memberId,
      }),
    ]);
    return { contributionId, purchaseId: null };
  }

  const purchaseId = newId();
  await db.batch([
    db.insert(purchases).values({
      id: purchaseId,
      projectId: context.projectId,
      activityId: context.activityId,
      purchasedOn: today,
      purchasedById: context.memberId,
      note: null,
    }),
    db.insert(purchaseLines).values({ id: newId(), purchaseId, articleId, quantity: 1, unitPrice: body.cost ?? 0 }),
  ]);
  return { contributionId: null, purchaseId };
};

/**
 * Borra el aporte o la compra del premio, con sus líneas. Antes suelta al premio que apunte a
 * ellos (al cambiar de origen el premio sigue existiendo y la base no deja borrar lo referido).
 */
export const removePrizeSource = async (db: TDb, ids: IPrizeSourceIds): Promise<void> => {
  if (ids.contributionId) {
    await db.batch([
      db.update(activityPrizes).set({ contributionId: null }).where(eq(activityPrizes.contributionId, ids.contributionId)),
      db.delete(contributionLines).where(eq(contributionLines.contributionId, ids.contributionId)),
      db.delete(contributions).where(eq(contributions.id, ids.contributionId)),
    ]);
  }
  if (ids.purchaseId) {
    await db.batch([
      db.update(activityPrizes).set({ purchaseId: null }).where(eq(activityPrizes.purchaseId, ids.purchaseId)),
      db.delete(purchaseLines).where(eq(purchaseLines.purchaseId, ids.purchaseId)),
      db.delete(purchases).where(eq(purchases.id, ids.purchaseId)),
    ]);
  }
};

/**
 * Al editar el premio. Si sigue siendo del mismo origen, se corrige en su lugar (el donante, el
 * artículo, el costo) y se respeta lo que se haya corregido desde Aportes, como quién lo recibió.
 * Si cambió de donado a comprado o al revés, se borra el anterior y se crea el nuevo.
 */
export const updatePrizeSource = async (
  db: TDb,
  context: IPrizeSourceContext,
  current: IPrizeSourceIds,
  body: IPrizeSourceBody,
): Promise<IPrizeSourceIds> => {
  const isSameDonated = body.origin === EPrizeOrigin.DONATED && current.contributionId !== null && body.donorId;
  const isSamePurchased = body.origin === EPrizeOrigin.PURCHASED && current.purchaseId !== null;
  if (!isSameDonated && !isSamePurchased) {
    await removePrizeSource(db, current);
    return createPrizeSource(db, context, body);
  }

  const articleId = await findOrCreatePrizeArticle(db, body.name);
  if (isSameDonated && current.contributionId && body.donorId) {
    const contribution = await db
      .select({ userId: contributions.userId })
      .from(contributions)
      .where(eq(contributions.id, current.contributionId))
      .get();
    /* El negocio que se haya elegido en Aportes es de su donante: si cambia el donante, se quita. */
    const donor = contribution?.userId === body.donorId ? {} : { userId: body.donorId, organizationId: null };
    await db.batch([
      db.update(contributions).set({ ...donor, updatedAt: new Date() }).where(eq(contributions.id, current.contributionId)),
      db
        .update(contributionLines)
        .set({ articleId })
        .where(and(eq(contributionLines.contributionId, current.contributionId), isNotNull(contributionLines.articleId))),
    ]);
    return current;
  }
  if (current.purchaseId) {
    await db
      .update(purchaseLines)
      .set({ articleId, quantity: 1, unitPrice: body.cost ?? 0 })
      .where(eq(purchaseLines.purchaseId, current.purchaseId));
  }
  return current;
};

/*
  Si un aporte es de un premio: entonces se borra desde Premios, y no se lista en Aportes (el
  premio ya muestra a su donante). Las compras de premios ni se listan ni se editan en Compras
  (ver `isNotPrizePurchase`).
*/
export const isNotPrizeContribution = (db: TDb) =>
  notExists(
    db.select({ id: activityPrizes.id }).from(activityPrizes).where(eq(activityPrizes.contributionId, contributions.id)),
  );

export const isPrizeContribution = async (db: TDb, contributionId: string): Promise<boolean> =>
  Boolean(
    await db.select({ id: activityPrizes.id }).from(activityPrizes).where(eq(activityPrizes.contributionId, contributionId)).get(),
  );
