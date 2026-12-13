-- Llena el registro de movimientos del censo con lo que ya existe (Thony, 2026-12-13).
-- Solo se sabe lo último de cada solicitud: quién la envió y su revisión final. El paso a
-- «En revisión» no guardaba quién ni cuándo, así que no entra.

-- Cada solicitud enviada: con sesión, quién; desde afuera, sin persona (el nombre está en la solicitud).
INSERT INTO census_events (id, submission_id, dwelling_id, type, user_id, note, created_at, updated_at)
SELECT
  lower(hex(randomblob(16))),
  cs.id,
  NULL,
  'SUBMITTED',
  (SELECT u.id FROM users u WHERE u.id = cs.submitted_by),
  NULL,
  cs.created_at,
  cs.created_at
FROM census_submissions cs;

-- La revisión final: aprobada (con su vivienda) o rechazada (con su motivo).
-- `reviewed_by` guarda el id de la persona; por si alguna antigua guardó el del login, se busca también ahí.
INSERT INTO census_events (id, submission_id, dwelling_id, type, user_id, note, created_at, updated_at)
SELECT
  lower(hex(randomblob(16))),
  cs.id,
  CASE WHEN cs.status = 'APPROVED' THEN cs.dwelling_id END,
  cs.status,
  COALESCE(
    (SELECT u.id FROM users u WHERE u.id = cs.reviewed_by),
    (SELECT au.user_id FROM auth_users au WHERE au.id = cs.reviewed_by)
  ),
  CASE WHEN cs.status = 'REJECTED' THEN cs.reject_reason END,
  COALESCE(cs.reviewed_at, cs.updated_at),
  COALESCE(cs.reviewed_at, cs.updated_at)
FROM census_submissions cs
WHERE cs.status IN ('APPROVED', 'REJECTED');

-- Las viviendas registradas directo en el panel (sin solicitud). Las antiguas quedan sin persona.
INSERT INTO census_events (id, submission_id, dwelling_id, type, user_id, note, created_at, updated_at)
SELECT
  lower(hex(randomblob(16))),
  NULL,
  d.id,
  'REGISTERED',
  d.registered_by,
  NULL,
  d.created_at,
  d.created_at
FROM dwellings d
WHERE NOT EXISTS (SELECT 1 FROM census_submissions cs WHERE cs.dwelling_id = d.id);
