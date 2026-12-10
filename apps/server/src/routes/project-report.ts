import { createDb } from "@juveco/db";
import { activities } from "@juveco/db/schema/activities";
import { activityExpenses } from "@juveco/db/schema/activity-expenses";
import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { purchaseLines } from "@juveco/db/schema/supplies";
import { users } from "@juveco/db/schema/users";
import { itemsFromAmount } from "@juveco/shared/activity-deliveries";
import type { IActivityBalance } from "@juveco/shared/activity-expenses";
import { fullName } from "@juveco/shared/people";
import type { IProjectReport, IReportActivity, IReportLine } from "@juveco/shared/project-report";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";

import type { TAppEnv } from "../lib/app-env";
import { purchaseTotal } from "../lib/purchase-money";
import { loadReportContributions } from "../lib/report-contributions";
import { ok } from "../lib/response";
import { requireAdmin } from "../middleware/require-role";

import type { TDb } from "./activities";
import { buildBalance } from "./activity-finances";
import { findProject, loadProjectOwnMoney, sumBalances, toProjectResource } from "./projects";
import { buildAccounts } from "./public";

export const PROJECT_REPORT_ROUTES = {
  REPORT: "/projects/:id/report",
} as const;

const CONTRIBUTIONS_LABEL = "Aportes en dinero";
const PURCHASES_LABEL = "Compras de insumos y materiales";

interface IActivityRow {
  activityId: string;
  concept: string;
  amount: number;
  note?: string | null;
}

const byActivity = <TRow extends { activityId: string }>(rows: TRow[], activityId: string): TRow[] =>
  rows.filter((row) => row.activityId === activityId);

const toLines = (rows: IActivityRow[]): IReportLine[] =>
  rows.map(({ concept, amount, note }) => ({ label: concept, amount, note: note?.trim() || null }));

/* El dinero de los aportes a la actividad va en un renglón propio de sus ingresos. */
const withContributions = (lines: IReportLine[], contributions: number): IReportLine[] =>
  contributions > 0 ? [...lines, { label: CONTRIBUTIONS_LABEL, amount: contributions }] : lines;

/* Lo comprado para la actividad va en un renglón propio de sus gastos: ya está en su total. */
const withPurchases = (lines: IReportLine[], purchases: number): IReportLine[] =>
  purchases > 0 ? [...lines, { label: PURCHASES_LABEL, amount: purchases }] : lines;

/* Cada premio comprado es un egreso propio, «Premio: Licuadora» (Thony, 2026-12-09), no una compra. */
const PRIZE_PREFIX = "Premio: ";

const loadRows = async (db: TDb, ids: string[]) => {
  if (ids.length === 0) {
    return { incomes: [], expenses: [], deliveries: [], prizes: [] };
  }
  const [incomes, expenses, deliveries, prizes] = await Promise.all([
    db
      .select({
        activityId: activityIncomes.activityId,
        concept: activityIncomes.concept,
        amount: activityIncomes.amount,
        note: activityIncomes.note,
      })
      .from(activityIncomes)
      .where(and(inArray(activityIncomes.activityId, ids), isNull(activityIncomes.deliveredById)))
      .orderBy(asc(activityIncomes.createdAt)),
    db
      .select({ activityId: activityExpenses.activityId, concept: activityExpenses.concept, amount: activityExpenses.amount })
      .from(activityExpenses)
      .where(inArray(activityExpenses.activityId, ids))
      .orderBy(asc(activityExpenses.createdAt)),
    db
      .select({ activityId: activityIncomes.activityId, amount: activityIncomes.amount, note: activityIncomes.note, person: users })
      .from(activityIncomes)
      .innerJoin(users, eq(users.id, activityIncomes.deliveredById))
      .where(and(inArray(activityIncomes.activityId, ids), isNotNull(activityIncomes.deliveredById))),
    db
      .select({ activityId: activityPrizes.activityId, name: activityPrizes.name, amount: purchaseTotal })
      .from(activityPrizes)
      .innerJoin(purchaseLines, eq(purchaseLines.purchaseId, activityPrizes.purchaseId))
      .where(inArray(activityPrizes.activityId, ids))
      .groupBy(activityPrizes.id)
      .orderBy(asc(activityPrizes.createdAt)),
  ]);
  return {
    incomes,
    expenses,
    deliveries,
    prizes: prizes.map(({ activityId, name, amount }) => ({ activityId, concept: `${PRIZE_PREFIX}${name}`, amount })),
  };
};

/**
 * El balance de un evento o proyecto para imprimir (Thony, 2026-12-09): el resumen, las cuentas
 * claras de la portada (versión pública) y, por actividad, sus ingresos, gastos y entregas del
 * equipo (versión directiva). Las cifras salen de `buildBalance`, como en el panel y la portada.
 */
export const projectReportRoutes = new Hono<TAppEnv>().get(PROJECT_REPORT_ROUTES.REPORT, requireAdmin, async (context) => {
  const db = createDb();
  const { project, activityCount } = await findProject(db, context.req.param("id"));
  const rows = await db
    .select()
    .from(activities)
    .where(eq(activities.projectId, project.id))
    .orderBy(asc(activities.eventDate), asc(activities.createdAt));

  const [balances, loaded, own, contributions] = await Promise.all([
    Promise.all(rows.map((row) => buildBalance(db, row.id))),
    loadRows(
      db,
      rows.map((row) => row.id),
    ),
    loadProjectOwnMoney(db, project.id),
    loadReportContributions(db, project.id),
  ]);
  const projectContributions = own.contributions;

  const reportActivities = rows.map((row, index): IReportActivity => ({
    id: row.id,
    name: row.name,
    type: row.type,
    eventDate: row.eventDate,
    balance: balances[index] as IActivityBalance,
    incomes: withContributions(
      toLines(byActivity(loaded.incomes, row.id)),
      (balances[index] as IActivityBalance).contributions,
    ),
    expenses: withPurchases(
      toLines([...byActivity(loaded.prizes, row.id), ...byActivity(loaded.expenses, row.id)]),
      (balances[index] as IActivityBalance).purchases,
    ),
    deliveries: byActivity(loaded.deliveries, row.id)
      .map(({ amount, note, person }) => ({
        name: fullName(person),
        amount,
        note: note?.trim() || null,
        itemCount: itemsFromAmount(amount, row.defaultPrice),
      }))
      .sort((first, second) => second.amount - first.amount),
  }));

  const report: IProjectReport = {
    project: toProjectResource(project, activityCount),
    progress: sumBalances(balances, projectContributions, own.purchases),
    projectContributions,
    accounts: buildAccounts(
      loaded.incomes,
      loaded.expenses,
      rows.map((row, index) => ({ type: row.type, balance: balances[index] as IActivityBalance })),
      projectContributions,
      own.purchases,
    ),
    activities: reportActivities,
    contributions,
  };
  return ok(context, report);
});
