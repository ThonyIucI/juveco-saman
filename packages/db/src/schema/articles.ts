import { sql } from "drizzle-orm";
import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { TArticleCategory, TArticleUnit } from "@juveco/shared/articles";

import { timestamps } from "./columns";

/**
 * Catálogo de artículos (acordado 2026-12-09), compartido por aportes y compras. La categoría y
 * la unidad son listas fijas en el código. La unidad se puede corregir: lo ya anotado se lee en
 * la nueva.
 */
export const articles = sqliteTable(
  "articles",
  {
    id: text("id").primaryKey(),
    /* Máx. 120 en la validación. */
    name: text("name").notNull(),
    category: text("category").$type<TArticleCategory>().notNull(),
    unit: text("unit").$type<TArticleUnit>().notNull(),
    ...timestamps(),
  },
  /* `lower` de SQLite solo baja ASCII: «Azúcar» y «AZÚCAR» los frena el servidor. */
  (table) => [uniqueIndex("articles_name_uidx").on(sql`lower(${table.name})`)],
);
