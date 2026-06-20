-- Agregar empresa_id a users
ALTER TABLE users ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'USER_EMPRESA';

-- Actualizar usuarios existentes
UPDATE users SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE users SET role = 'SUPERADMIN' WHERE username = 'admin';

-- Verificar
SELECT id, username, empresa_id, role FROM users;
