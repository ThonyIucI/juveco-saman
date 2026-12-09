import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { timestamps } from "./columns";
import { activities } from "./activities";
import { users } from "./users";

/**
 * Ingresos de una actividad que no son una venta con comprador (inscripciones del campeonato,
 * una venta del día…). Suman al balance de la actividad y, por ella, al de su proyecto.
 *
 * Entrega del equipo (Thony, 2026-12-08): lo que un integrante vendió de cartillas sin pasar la
 * relación de compradores. Es un ingreso con `delivered_by_id`: quién entregó, cuántas vendió y
 * cuánto fue por Yape y en efectivo. `amount` es la suma de los dos. Cuenta como venta, no como
 * «otro ingreso».
 */
export const activityIncomes = sqliteTable(
  "activity_incomes",
  {
    id: text("id").primaryKey(),
    activityId: text("activity_id")
      .notNull()
      .references(() => activities.id),
    concept: text("concept").notNull(),
    /* Soles con dos decimales. En una entrega, Yape + efectivo. */
    amount: real("amount").notNull(),
    note: text("note"),
    /* Solo en una entrega del equipo: quién la hizo. `null` = ingreso común. */
    deliveredById: text("delivered_by_id").references(() => users.id),
    /* Solo en una entrega: cuántas cartillas vendió. */
    itemCount: integer("item_count"),
    /* Solo en una entrega: cuánto entregó por Yape y en efectivo. */
    yapeAmount: real("yape_amount"),
    cashAmount: real("cash_amount"),
    ...timestamps(),
  },
  (table) => [index("activity_incomes_activityId_idx").on(table.activityId)],
);
