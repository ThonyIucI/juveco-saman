import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type {
  EDwellingStatus,
  EFloorMaterial,
  ERoofMaterial,
  EWallMaterial,
  EWaterSource,
} from "@juveco/shared/dwellings";

import { timestamps } from "./columns";
import { neighborhoods } from "./neighborhoods";
import { users } from "./users";

/**
 * Viviendas del empadronamiento: la casa física, con datos actuales y sin historial. El código
 * visible («SR-0001») no se guarda: sale del prefijo del barrio (constante) y `local_sequence`,
 * el correlativo por barrio. El medidor es un dato aparte y puede repetirse.
 * En SQLite `text` no aplica largo: los máximos viven en la validación.
 */
export const dwellings = sqliteTable(
  "dwellings",
  {
    id: text("id").primaryKey(),
    neighborhoodId: text("neighborhood_id")
      .notNull()
      .references(() => neighborhoods.id),
    /* Máx. 20 en la validación. Nulable y repetible. */
    meterNumber: text("meter_number"),
    /* «No tiene luz propia» = `false`, y entonces sin medidor. Las de antes quedan con luz. */
    hasElectricity: integer("has_electricity", { mode: "boolean" }).default(true).notNull(),
    /* De dónde sacan el agua; `null` = no se sabe. */
    waterSource: text("water_source").$type<EWaterSource>(),
    /* Solo con OTHER; máx. 120. */
    waterSourceOther: text("water_source_other"),
    /* Dirección o referencia escrita; máx. 160 en la validación. */
    address: text("address"),
    /* Correlativo dentro del barrio, desde 1. */
    localSequence: integer("local_sequence").notNull(),
    latitude: real("latitude"),
    longitude: real("longitude"),
    status: text("status").$type<EDwellingStatus>().default("NONE" as EDwellingStatus).notNull(),
    wallMaterial: text("wall_material").$type<EWallMaterial>(),
    /* Solo con material OTHER: qué material es; máx. 120 en la validación. */
    wallMaterialOther: text("wall_material_other"),
    roofMaterial: text("roof_material").$type<ERoofMaterial>(),
    /* Solo con material OTHER; máx. 120. */
    roofMaterialOther: text("roof_material_other"),
    floorMaterial: text("floor_material").$type<EFloorMaterial>(),
    /* Solo con material OTHER; máx. 120. */
    floorMaterialOther: text("floor_material_other"),
    /* Vivienda propia; `null` = no se sabe. */
    isOwned: integer("is_owned", { mode: "boolean" }),
    /* Máx. 500. */
    note: text("note"),
    /* Carpeta de Drive con las fotos («SR-0001 - Familia Pérez»). Se crea con la primera foto. */
    photosFolderId: text("photos_folder_id"),
    /* Cuántas fotos tiene: se actualiza al subir o borrar, para filtrar «sin fotos» sin preguntar a Drive. */
    photoCount: integer("photo_count").default(0).notNull(),
    /*
      Quién se responsabiliza (Thony, 2026-12-13): quien la registró en el panel o, si vino del
      formulario público, quien aprobó la solicitud. Las antiguas del panel quedan en `null`.
    */
    registeredBy: text("registered_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("dwellings_neighborhoodId_localSequence_uidx").on(table.neighborhoodId, table.localSequence),
    index("dwellings_meterNumber_idx").on(table.meterNumber),
    index("dwellings_status_idx").on(table.status),
  ],
);
