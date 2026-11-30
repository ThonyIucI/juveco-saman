-- Nombres y apellidos todo en mayúscula, como se guardan desde ahora (Thony, 2026-11-30).
-- `upper()` de SQLite solo cambia letras ASCII: las vocales con tilde, la «ü» y la «ñ» se pasan antes a mano.
UPDATE users SET
  first_name = upper(replace(replace(replace(replace(replace(replace(replace(first_name, 'á', 'Á'), 'é', 'É'), 'í', 'Í'), 'ó', 'Ó'), 'ú', 'Ú'), 'ü', 'Ü'), 'ñ', 'Ñ')),
  paternal_last_name = upper(replace(replace(replace(replace(replace(replace(replace(paternal_last_name, 'á', 'Á'), 'é', 'É'), 'í', 'Í'), 'ó', 'Ó'), 'ú', 'Ú'), 'ü', 'Ü'), 'ñ', 'Ñ')),
  maternal_last_name = upper(replace(replace(replace(replace(replace(replace(replace(maternal_last_name, 'á', 'Á'), 'é', 'É'), 'í', 'Í'), 'ó', 'Ó'), 'ú', 'Ú'), 'ü', 'Ü'), 'ñ', 'Ñ'));
