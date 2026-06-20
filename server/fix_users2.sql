-- Ver los valores permitidos para role
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conname = 'users_role_check';

-- Actualizar usuario admin
UPDATE users SET empresa_id = 1 WHERE empresa_id IS NULL;
