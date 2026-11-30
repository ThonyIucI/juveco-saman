-- Centros poblados sin barrios conocidos (2026-11-30): cada uno entra como una zona única con su
-- nombre, para que sus viviendas, solicitudes y personas tengan dónde quedar. Los mismos IDs que
-- `NEIGHBORHOOD_IDS` en `@juveco/shared/neighborhoods`.
INSERT INTO `neighborhoods` (`id`, `name`) VALUES
  ('01a2f0c1-3a10-7c21-8a41-5d2e7b9c1f01', 'Samán Chico'),
  ('01a2f0c1-3a45-7d32-9b52-6e3f8cad2f02', 'La Noria'),
  ('01a2f0c1-3a7a-7e43-ac63-7f4a9dbe3f03', 'Monterón'),
  ('01a2f0c1-3aaf-7f54-bd74-805baecf4f04', 'Golondrinas'),
  ('01a2f0c1-3ae4-7065-8e85-916cbfd05f05', 'Mallares');
