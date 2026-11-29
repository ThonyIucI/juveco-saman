import type { ECensusSubmissionStatus, ICensusSubmissionInput } from "@juveco/shared/census-submissions";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { timestamps } from "./columns";
import { dwellings } from "./dwellings";
import { neighborhoods } from "./neighborhoods";
import { users } from "./users";

/**
 * Solicitudes del formulario público de empadronamiento. Lo enviado queda tal cual en `payload`
 * (JSON validado) y no toca usuarios ni viviendas: al aprobar se crean la vivienda (con su código
 * recién ahí), las personas y la familia. Barrio, jefe y quien envía van aparte para listar.
 */
export const censusSubmissions = sqliteTable(
  "census_submissions",
  {
    id: text("id").primaryKey(),
    status: text("status").$type<ECensusSubmissionStatus>().default("PENDING" as ECensusSubmissionStatus).notNull(),
    neighborhoodId: text("neighborhood_id")
      .notNull()
      .references(() => neighborhoods.id),
    payload: text("payload", { mode: "json" }).$type<Omit<ICensusSubmissionInput, "captchaToken">>().notNull(),
    /* Para la lista, sin abrir el JSON. */
    headName: text("head_name").notNull(),
    memberCount: integer("member_count").notNull(),
    /* Máx. 120 en la validación. Con sesión, el nombre de la persona que entró. */
    submitterName: text("submitter_name").notNull(),
    /* Celular de quien llena: para autocompletar su nombre la próxima vez que lo escriba. */
    submitterCountryPrefix: text("submitter_country_prefix"),
    submitterPhone: text("submitter_phone"),
    /* La persona con sesión que lo envió (un admin en campo). */
    submittedBy: text("submitted_by").references(() => users.id, { onDelete: "set null" }),
    /* SHA-256 de la IP: solo para el límite de envíos, nunca la IP en claro. */
    ipHash: text("ip_hash"),
    /* Id (better-auth) de quien revisó. */
    reviewedBy: text("reviewed_by"),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    /* Máx. 500 en la validación. */
    rejectReason: text("reject_reason"),
    dwellingId: text("dwelling_id").references(() => dwellings.id, { onDelete: "set null" }),
    /* Carpeta de Drive con las fotos (`Pendientes/<id>`); al aprobar pasa a la vivienda. */
    photosFolderId: text("photos_folder_id"),
    ...timestamps(),
  },
  (table) => [
    index("census_submissions_status_idx").on(table.status),
    index("census_submissions_ipHash_createdAt_idx").on(table.ipHash, table.createdAt),
    index("census_submissions_submitter_phone_idx").on(table.submitterCountryPrefix, table.submitterPhone),
  ],
);
