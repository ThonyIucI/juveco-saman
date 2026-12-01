-- «Muy afectada» se quitó para alinearse con la ficha de empadronamiento (Thony, 2026-12-01):
-- esas viviendas pasan a «Afectada».
UPDATE `dwellings` SET `status` = 'AFFECTED' WHERE `status` = 'SEVERELY_AFFECTED';
--> statement-breakpoint
-- Lo mismo en las solicitudes guardadas: al aprobarlas, la vivienda nace con el estado de la solicitud.
UPDATE `census_submissions`
SET `payload` = json_set(`payload`, '$.dwelling.status', 'AFFECTED')
WHERE json_extract(`payload`, '$.dwelling.status') = 'SEVERELY_AFFECTED';
