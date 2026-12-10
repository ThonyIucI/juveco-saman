import { index, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { TPrizeOrigin } from "@juveco/shared/activity-prizes";

import { timestamps } from "./columns";
import { activities } from "./activities";
import { activityItems } from "./activity-items";
import { contributions } from "./contributions";
import { purchases } from "./supplies";
import { users } from "./users";

/**
 * Premios de una actividad. Desde 2026-12-09 el premio guarda solo lo suyo (nombre, nota,
 * cartilla ganadora) y apunta a su origen: donado, al aporte de quien lo donó; comprado, a la
 * compra. Así Aportes es el único registro de quién dio qué y el artículo entra al catálogo.
 * Apunta al aporte o a la compra entera, no a una línea: al editarlos, sus líneas se reemplazan.
 */
export const activityPrizes = sqliteTable(
  "activity_prizes",
  {
    id: text("id").primaryKey(),
    activityId: text("activity_id")
      .notNull()
      .references(() => activities.id),
    name: text("name").notNull(),
    origin: text("origin").$type<TPrizeOrigin>().notNull(),
    /* Solo si es donado. */
    contributionId: text("contribution_id").references(() => contributions.id),
    /* Solo si es comprado. */
    purchaseId: text("purchase_id").references(() => purchases.id),
    /*
      Ya no se usan (2026-12-09): el donante vive en el aporte y el costo en la compra. Se quedan
      hasta confirmar la migración de datos; se borran en un cambio aparte.
    */
    donorId: text("donor_id").references(() => users.id),
    cost: real("cost"),
    note: text("note"),
    /* La cartilla ganadora; el ganador es su comprador. Vacío hasta que se sortea. */
    winningItemId: text("winning_item_id").references(() => activityItems.id),
    ...timestamps(),
  },
  (table) => [
    index("activity_prizes_activityId_idx").on(table.activityId),
    index("activity_prizes_donorId_idx").on(table.donorId),
    index("activity_prizes_contributionId_idx").on(table.contributionId),
    index("activity_prizes_purchaseId_idx").on(table.purchaseId),
  ],
);
