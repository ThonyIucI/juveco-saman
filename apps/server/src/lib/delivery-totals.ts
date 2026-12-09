import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { itemsFromAmount } from "@juveco/shared/activity-deliveries";
import { roundSoles } from "@juveco/shared/money";
import { type AnyColumn, and, eq, isNotNull, sql } from "drizzle-orm";

import type { TDb } from "../routes/activities";

export interface IDeliveryTotals {
  /** Cuántas entregas hay: con una sola, lo vendido sale de ellas. */
  deliveryCount: number;
  /** Las que se llevaron; sin el dato, lo que equivale al dinero entregado. */
  itemCount: number;
  /** Cantidad × precio; sin la cantidad, lo entregado (no hay faltante que medir). */
  sold: number;
  yape: number;
  cash: number;
  /** Yape + efectivo. */
  delivered: number;
}

const sumOf = (column: AnyColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

/**
 * Los totales de las entregas del equipo de una actividad (Thony, 2026-12-08). Los usan el
 * balance y los indicadores: si hay entregas, lo vendido sale de acá y no de la lista de ítems.
 * Lo que suma es el dinero; la cantidad es opcional y solo sirve para ver lo que no se cobró.
 */
export const loadDeliveryTotals = async (db: TDb, activityId: string, price: number): Promise<IDeliveryTotals> => {
  const row = await db
    .select({
      deliveryCount: sql<number>`count(*)`.mapWith(Number),
      countedItems: sumOf(activityIncomes.itemCount),
      uncountedAmount: sql<number>`coalesce(sum(case when ${activityIncomes.itemCount} is null then ${activityIncomes.amount} else 0 end), 0)`.mapWith(Number),
      yape: sumOf(activityIncomes.yapeAmount),
      cash: sumOf(activityIncomes.cashAmount),
    })
    .from(activityIncomes)
    .where(and(eq(activityIncomes.activityId, activityId), isNotNull(activityIncomes.deliveredById)))
    .get();

  const countedItems = row?.countedItems ?? 0;
  const uncountedAmount = roundSoles(row?.uncountedAmount ?? 0);
  const yape = roundSoles(row?.yape ?? 0);
  const cash = roundSoles(row?.cash ?? 0);
  return {
    deliveryCount: row?.deliveryCount ?? 0,
    itemCount: countedItems + itemsFromAmount(uncountedAmount, price),
    sold: roundSoles(countedItems * price + uncountedAmount),
    yape,
    cash,
    delivered: roundSoles(yape + cash),
  };
};
