-- Quién se responsabiliza de las viviendas que salieron de una solicitud aprobada (Thony, 2026-12-13):
-- quien la envió con sesión o, si vino de afuera, quien la aprobó. Las registradas desde el panel
-- antes de este cambio no guardaron quién las hizo y quedan sin dato.
-- `reviewed_by` guarda el id de la persona; por si alguna antigua guardó el id del login, se busca también ahí.
UPDATE dwellings
SET registered_by = (
  SELECT COALESCE(
    (SELECT u.id FROM users u WHERE u.id = cs.submitted_by),
    (SELECT u.id FROM users u WHERE u.id = cs.reviewed_by),
    (SELECT au.user_id FROM auth_users au WHERE au.id = cs.reviewed_by)
  )
  FROM census_submissions cs
  WHERE cs.dwelling_id = dwellings.id AND cs.status = 'APPROVED'
  ORDER BY cs.reviewed_at DESC
  LIMIT 1
)
WHERE registered_by IS NULL;
