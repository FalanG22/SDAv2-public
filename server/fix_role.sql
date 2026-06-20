-- Eliminar constraint anterior
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Agregar nuevo constraint con más roles
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
    role IN ('Admin', 'Manager', 'Sales', 'SUPERADMIN', 'USER_EMPRESA')
);

-- Verificar
SELECT id, username, empresa_id, role FROM users;
