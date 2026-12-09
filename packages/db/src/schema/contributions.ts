import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { TPaymentMethod } from "@juveco/shared/activity-item-payments";
import type { TContributionStatus } from "@juveco/shared/contributions";

import { timestamps } from "./columns";
import { activities } from "./activities";
import { articles } from "./articles";
import { organizations } from "./organizations";
import { projects } from "./projects";
import { users } from "./users";

/**
 * Aportes de un proyecto (acordado 2026-12-09), con oficio o sin él, en una sola tabla: el
 * aporte es la relación de quien apoya con el proyecto. Con oficio, el estado avanza hasta
 * «Recibido»; sin oficio, se anota cuando llega. Lo que llega va en `contribution_lines`.
 */
export const contributions = sqliteTable(
  "contributions",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id),
    /* Si el aporte es de una actividad (los trofeos del campeonato). */
    activityId: text("activity_id").references(() => activities.id),
    /* Quien apoya: siempre una persona. */
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /* Su negocio, solo si apoya a nombre de él. */
    organizationId: text("organization_id").references(() => organizations.id),
    hasLetter: integer("has_letter", { mode: "boolean" }).notNull(),
    status: text("status").$type<TContributionStatus>().notNull(),
    /* El integrante que le hace seguimiento al oficio. */
    followerId: text("follower_id").references(() => users.id),
    note: text("note"),
    ...timestamps(),
  },
  (table) => [
    index("contributions_projectId_idx").on(table.projectId),
    index("contributions_activityId_idx").on(table.activityId),
    index("contributions_userId_idx").on(table.userId),
    index("contributions_organizationId_idx").on(table.organizationId),
  ],
);

/**
 * Lo que llegó de un aporte, cada cosa con su fecha y quién la recibió. Sin artículo es dinero:
 * `quantity` son soles y `method` dice cómo llegó. Con artículo, `quantity` va en su unidad y
 * `method` queda vacío. Así cada fila deja una sola celda vacía.
 */
export const contributionLines = sqliteTable(
  "contribution_lines",
  {
    id: text("id").primaryKey(),
    contributionId: text("contribution_id")
      .notNull()
      .references(() => contributions.id),
    articleId: text("article_id").references(() => articles.id),
    quantity: real("quantity").notNull(),
    method: text("method").$type<TPaymentMethod>(),
    /* «2026-12-09», sin hora. */
    receivedOn: text("received_on").notNull(),
    receivedById: text("received_by_id")
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    index("contribution_lines_contributionId_idx").on(table.contributionId),
    index("contribution_lines_articleId_idx").on(table.articleId),
    index("contribution_lines_receivedById_idx").on(table.receivedById),
  ],
);
