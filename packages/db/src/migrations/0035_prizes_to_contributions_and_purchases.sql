-- Premios ligados a Aportes y Compras (acordado 2026-12-09).
-- Cada premio donado pasa a un aporte de su actividad, con su donante y una línea del artículo
-- (1 unidad). Cada premio comprado pasa a una compra de su actividad con una línea al costo.
-- Quien recibió o compró es el primer superadmin y la fecha es la de creación del premio (hora de Lima).
-- Los ids se arman desde el del premio: así la migración se puede leer y revisar.

-- 1. Un artículo por nombre de premio que todavía no esté en el catálogo («Otros», por unidad).
INSERT INTO articles (id, name, category, unit, created_at, updated_at)
SELECT 'prize-article-' || MIN(p.id), MIN(p.name), 'OTHER', 'UNIT', MIN(p.created_at), MIN(p.created_at)
FROM activity_prizes p
WHERE NOT EXISTS (SELECT 1 FROM articles a WHERE lower(a.name) = lower(p.name))
GROUP BY lower(p.name);

-- 2. Premios donados → aportes sin oficio, ya recibidos.
INSERT INTO contributions (id, project_id, activity_id, user_id, organization_id, has_letter, status, follower_id, note, created_at, updated_at)
SELECT 'prize-contribution-' || p.id, act.project_id, p.activity_id, p.donor_id, NULL, 0, 'RECEIVED', NULL, NULL, p.created_at, p.created_at
FROM activity_prizes p
JOIN activities act ON act.id = p.activity_id
WHERE p.origin = 'DONATED' AND p.donor_id IS NOT NULL AND act.project_id IS NOT NULL;

INSERT INTO contribution_lines (id, contribution_id, article_id, quantity, method, received_on, received_by_id, created_at, updated_at)
SELECT
  'prize-contribution-line-' || p.id,
  'prize-contribution-' || p.id,
  (SELECT a.id FROM articles a WHERE lower(a.name) = lower(p.name) ORDER BY a.created_at LIMIT 1),
  1,
  NULL,
  date(p.created_at / 1000, 'unixepoch', '-5 hours'),
  (SELECT u.id FROM users u WHERE u.role = 'SUPERADMIN' ORDER BY u.created_at LIMIT 1),
  p.created_at,
  p.created_at
FROM activity_prizes p
JOIN activities act ON act.id = p.activity_id
WHERE p.origin = 'DONATED' AND p.donor_id IS NOT NULL AND act.project_id IS NOT NULL;

UPDATE activity_prizes
SET contribution_id = 'prize-contribution-' || id
WHERE origin = 'DONATED'
  AND EXISTS (SELECT 1 FROM contributions c WHERE c.id = 'prize-contribution-' || activity_prizes.id);

-- 3. Premios comprados → compras de la actividad.
INSERT INTO purchases (id, project_id, activity_id, purchased_on, purchased_by_id, note, created_at, updated_at)
SELECT
  'prize-purchase-' || p.id,
  act.project_id,
  p.activity_id,
  date(p.created_at / 1000, 'unixepoch', '-5 hours'),
  (SELECT u.id FROM users u WHERE u.role = 'SUPERADMIN' ORDER BY u.created_at LIMIT 1),
  NULL,
  p.created_at,
  p.created_at
FROM activity_prizes p
JOIN activities act ON act.id = p.activity_id
WHERE p.origin = 'PURCHASED' AND p.cost IS NOT NULL AND act.project_id IS NOT NULL;

INSERT INTO purchase_lines (id, purchase_id, article_id, quantity, unit_price, created_at, updated_at)
SELECT
  'prize-purchase-line-' || p.id,
  'prize-purchase-' || p.id,
  (SELECT a.id FROM articles a WHERE lower(a.name) = lower(p.name) ORDER BY a.created_at LIMIT 1),
  1,
  p.cost,
  p.created_at,
  p.created_at
FROM activity_prizes p
JOIN activities act ON act.id = p.activity_id
WHERE p.origin = 'PURCHASED' AND p.cost IS NOT NULL AND act.project_id IS NOT NULL;

UPDATE activity_prizes
SET purchase_id = 'prize-purchase-' || id
WHERE origin = 'PURCHASED'
  AND EXISTS (SELECT 1 FROM purchases pu WHERE pu.id = 'prize-purchase-' || activity_prizes.id);
