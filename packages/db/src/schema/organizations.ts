import { sql } from "drizzle-orm";
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { TOrganizationType } from "@juveco/shared/organizations";

import { timestamps } from "./columns";
import { users } from "./users";

/**
 * Negocios e instituciones (acordado 2026-12-09), a cargo de una persona: se agregan desde su
 * ficha. Un aporte guarda a la persona y al negocio, así que si el negocio cambia de encargada,
 * lo anterior queda con quien estaba.
 */
export const organizations = sqliteTable(
  "organizations",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id),
    type: text("type").$type<TOrganizationType>().notNull(),
    /* Máx. 120 en la validación. */
    name: text("name").notNull(),
    note: text("note"),
    ...timestamps(),
  },
  (table) => [
    index("organizations_ownerUserId_idx").on(table.ownerUserId),
    /* La misma persona no tiene dos «Bodega Rosita». */
    uniqueIndex("organizations_ownerUserId_name_uidx").on(table.ownerUserId, sql`lower(${table.name})`),
  ],
);
