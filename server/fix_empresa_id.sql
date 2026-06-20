-- Agregar empresa_id a todas las tablas necesarias
ALTER TABLE articles ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE variants ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE providers ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE afip_config ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE prices ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Paletas_Colores ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Colors ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Curvas_Talles ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Sizes ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Taxonomies ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- Actualizar registros existentes a empresa_id = 1
UPDATE articles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE variants SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE providers SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE sales SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE afip_config SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE prices SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Paletas_Colores SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Colors SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Curvas_Talles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Sizes SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Taxonomies SET empresa_id = 1 WHERE empresa_id IS NULL;

-- Verificar usuarios
SELECT id, username, empresa_id, role FROM users;
