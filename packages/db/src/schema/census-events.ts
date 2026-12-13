import type { ECensusEventType } from "@juveco/shared/census-events";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { censusSubmissions } from "./census-submissions";
import { timestamps } from "./columns";
import { dwellings } from "./dwellings";
import { users } from "./users";

/**
 * Registro de movimientos del censo (Thony, 2026-12-13): una fila por cada cambio de estado de una
 * solicitud o de una vivienda, con quién y cuándo (`created_at`). Nunca se edita: se agrega.
 * La aprobación lleva las dos llaves y une la historia de la solicitud con la de su vivienda.
 */
export const censusEvents = sqliteTable(
  "census_events",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id").references(() => censusSubmissions.id, { onDelete: "cascade" }),
    /* Si se borra la vivienda, la aprobación sigue en la historia de su solicitud. */
    dwellingId: text("dwelling_id").references(() => dwellings.id, { onDelete: "set null" }),
    type: text("type").$type<ECensusEventType>().notNull(),
    /* La persona con sesión que lo hizo; `null` si vino de afuera o no se sabe. */
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    /* El motivo de un rechazo; máx. 500 en la validación. */
    note: text("note"),
    ...timestamps(),
  },
  (table) => [
    index("census_events_submissionId_idx").on(table.submissionId),
    index("census_events_dwellingId_idx").on(table.dwellingId),
  ],
);
