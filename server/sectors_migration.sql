-- Migration: Add Cost Centers / Sectors functionality
-- Created: 2026-03-28

-- 1. Add sector_id to quote_requests
ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS sector_id INTEGER REFERENCES production_sectors(id);

-- 2. Extend production_sectors with new fields
ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS expense_type TEXT;
ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS default_approver_id INTEGER REFERENCES users(id);
ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS accounting_account VARCHAR(50);

-- 3. Add default sector to users
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_sector_id INTEGER REFERENCES production_sectors(id);

-- 4. Add sample data (optional - for testing)
-- INSERT INTO production_sectors (empresa_id, name, code, expense_type) VALUES 
-- (1, 'Administración', 'ADM', 'Indirecto'),
-- (1, 'Planta de Producción', 'PROD', 'Directo'),
-- (1, 'Sistemas', 'SIST', 'Indirecto');
