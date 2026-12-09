import { contributionLines, contributions } from "@juveco/db/schema/contributions";
import { roundSoles } from "@juveco/shared/money";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { TDb } from "../routes/activities";

/*
  El dinero de los aportes (acordado 2026-12-09): las líneas sin artículo. Lo de una actividad
  suma a su balance; lo del proyecto, solo al del proyecto. Así nada se cuenta dos veces.
*/
const moneyTotal = sql<number>`coalesce(sum(${contributionLines.quantity}), 0)`.mapWith(Number);

/** Lo recibido en dinero para una actividad. */
export const loadActivityContributionMoney = async (db: TDb, activityId: string): Promise<number> => {
  const row = await db
    .select({ total: moneyTotal })
    .from(contributionLines)
    .innerJoin(contributions, eq(contributions.id, contributionLines.contributionId))
    .where(and(eq(contributions.activityId, activityId), isNull(contributionLines.articleId)))
    .get();
  return roundSoles(row?.total ?? 0);
};

/** Lo recibido en dinero para el proyecto en sí, sin las de sus actividades. */
export const loadProjectContributionMoney = async (db: TDb, projectId: string): Promise<number> => {
  const row = await db
    .select({ total: moneyTotal })
    .from(contributionLines)
    .innerJoin(contributions, eq(contributions.id, contributionLines.contributionId))
    .where(
      and(
        eq(contributions.projectId, projectId),
        isNull(contributions.activityId),
        isNull(contributionLines.articleId),
      ),
    )
    .get();
  return roundSoles(row?.total ?? 0);
};
