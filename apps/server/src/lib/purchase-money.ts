import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { purchaseLines, purchases } from "@juveco/db/schema/supplies";
import { roundSoles } from "@juveco/shared/money";
import { and, eq, isNull, notExists, sql } from "drizzle-orm";

import type { TDb } from "../routes/activities";

/*
  Lo gastado en compras (acordado 2026-12-09). Cada línea se redondea a céntimo antes de sumar,
  igual que en la boleta que ve la pantalla. Lo de una actividad se resta de su balance; lo del
  proyecto, solo del proyecto. Así nada se cuenta dos veces.
*/
export const purchaseTotal = sql<number>`coalesce(sum(round(${purchaseLines.quantity} * ${purchaseLines.unitPrice}, 2)), 0)`.mapWith(
  Number,
);

/** Las compras que no son de un premio: las de un premio van en «Premio: …», aparte. */
export const isNotPrizePurchase = (db: TDb) =>
  notExists(db.select({ id: activityPrizes.id }).from(activityPrizes).where(eq(activityPrizes.purchaseId, purchases.id)));

/** Lo comprado para una actividad, sin sus premios. */
export const loadActivityPurchaseMoney = async (db: TDb, activityId: string): Promise<number> => {
  const row = await db
    .select({ total: purchaseTotal })
    .from(purchaseLines)
    .innerJoin(purchases, eq(purchases.id, purchaseLines.purchaseId))
    .where(and(eq(purchases.activityId, activityId), isNotPrizePurchase(db)))
    .get();
  return roundSoles(row?.total ?? 0);
};

/** Lo comprado para el proyecto en sí, sin lo de sus actividades. */
export const loadProjectPurchaseMoney = async (db: TDb, projectId: string): Promise<number> => {
  const row = await db
    .select({ total: purchaseTotal })
    .from(purchaseLines)
    .innerJoin(purchases, eq(purchases.id, purchaseLines.purchaseId))
    .where(and(eq(purchases.projectId, projectId), isNull(purchases.activityId)))
    .get();
  return roundSoles(row?.total ?? 0);
};
