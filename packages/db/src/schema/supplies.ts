import { index, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { timestamps } from "./columns";
import { activities } from "./activities";
import { articles } from "./articles";
import { projects } from "./projects";
import { users } from "./users";

/**
 * Lo que un proyecto necesita de cada artículo (acordado 2026-12-09) y lo que había de la gestión
 * pasada. Lo donado y lo comprado no se guardan acá: se suman de aportes y compras.
 */
export const projectSupplies = sqliteTable(
  "project_supplies",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id),
    neededQuantity: real("needed_quantity").notNull(),
    /* Sobrante de la gestión pasada, en la unidad del artículo. */
    initialQuantity: real("initial_quantity").notNull().default(0),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("project_supplies_project_article_uidx").on(table.projectId, table.articleId),
    index("project_supplies_articleId_idx").on(table.articleId),
  ],
);

/**
 * Una compra como boleta (acordado 2026-12-09): fecha, quién compró y sus líneas. Su total se resta
 * del balance del proyecto o, si es de una actividad, de esa actividad.
 */
export const purchases = sqliteTable(
  "purchases",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id),
    activityId: text("activity_id").references(() => activities.id),
    /* «2026-12-09», sin hora. */
    purchasedOn: text("purchased_on").notNull(),
    /* Un integrante de la directiva. */
    purchasedById: text("purchased_by_id")
      .notNull()
      .references(() => users.id),
    /* Máx. 500 en la validación. */
    note: text("note"),
    ...timestamps(),
  },
  (table) => [
    index("purchases_projectId_idx").on(table.projectId),
    index("purchases_activityId_idx").on(table.activityId),
    index("purchases_purchasedById_idx").on(table.purchasedById),
  ],
);

/** Cada cosa de la boleta: artículo, cantidad en su unidad y precio unitario en soles. */
export const purchaseLines = sqliteTable(
  "purchase_lines",
  {
    id: text("id").primaryKey(),
    purchaseId: text("purchase_id")
      .notNull()
      .references(() => purchases.id),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id),
    quantity: real("quantity").notNull(),
    unitPrice: real("unit_price").notNull(),
    ...timestamps(),
  },
  (table) => [
    index("purchase_lines_purchaseId_idx").on(table.purchaseId),
    index("purchase_lines_articleId_idx").on(table.articleId),
  ],
);
