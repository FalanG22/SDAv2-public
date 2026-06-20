-- Agregar empresa_id a todas las tablas necesarias
ALTER TABLE users ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE variants ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE providers ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE saleitems ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE prices ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE Paletas_Colores ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE Colors ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE Curvas_Talles ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE Sizes ADD COLUMN IF NOT EXISTS empresa_id INTEGER;
ALTER TABLE Taxonomies ADD COLUMN IF NOT EXISTS empresa_id INTEGER;

-- Actualizar todos los registros a empresa_id = 1
UPDATE users SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE customers SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE articles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE variants SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE providers SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE sales SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE saleitems SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE payments SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE prices SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Paletas_Colores SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Colors SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Curvas_Talles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Sizes SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Taxonomies SET empresa_id = 1 WHERE empresa_id IS NULL;

-- Verificar
SELECT 'users' as t, COUNT(*) as total FROM users WHERE empresa_id = 1
UNION ALL SELECT 'customers', COUNT(*) FROM customers WHERE empresa_id = 1
UNION ALL SELECT 'articles', COUNT(*) FROM articles WHERE empresa_id = 1
UNION ALL SELECT 'providers', COUNT(*) FROM providers WHERE empresa_id = 1
UNION ALL SELECT 'paletas', COUNT(*) FROM Paletas_Colores WHERE empresa_id = 1
UNION ALL SELECT 'curvas', COUNT(*) FROM Curvas_Talles WHERE empresa_id = 1;
