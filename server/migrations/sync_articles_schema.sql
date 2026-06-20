-- ================================================
-- SYNC articles SCHEMA - 2026-05-13
-- ================================================

-- 1. Agregar default_warehouse_id si no existe
ALTER TABLE articles ADD COLUMN IF NOT EXISTS default_warehouse_id INTEGER REFERENCES warehouses(id);

-- 2. Agregar is_active si no existe (artículo activo/visible)
ALTER TABLE articles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- 3. Verificar que exista empresa_id
ALTER TABLE articles ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 4. Agregar columnas que usa el frontend/backend
ALTER TABLE articles ADD COLUMN IF NOT EXISTS imagen_url TEXT;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS image_url TEXT; -- alias común

-- 5. Agregar columnas legacy que pueden existir en algunos tenants
ALTER TABLE articles ADD COLUMN IF NOT EXISTS stockquantity DECIMAL(12,2) DEFAULT 0;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS minstock DECIMAL(12,2) DEFAULT 0;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS maxstock DECIMAL(12,2) DEFAULT 0;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS stock_reserved DECIMAL(12,2) DEFAULT 0;

-- ================================================
-- SYNC variants SCHEMA
-- ================================================

-- 1. Agregar columnas que usa el backend
ALTER TABLE variants ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 2. Agregar stock_reserved si no existe
ALTER TABLE variants ADD COLUMN IF NOT EXISTS stock_reserved DECIMAL(12,2) DEFAULT 0;

-- 3. Agregar costo de reposición
ALTER TABLE variants ADD COLUMN IF NOT EXISTS costo_reposicion DECIMAL(12,2) DEFAULT 0;

-- 4. Agregar production_cost si no existe en variants (algunos tenants lo tienen en articles)
ALTER TABLE variants ADD COLUMN IF NOT EXISTS production_cost DECIMAL(12,2) DEFAULT 0;

-- 5. Agregar manual_price con alias
ALTER TABLE variants ADD COLUMN IF NOT EXISTS manual_price DECIMAL(12,2) DEFAULT 0;
ALTER TABLE variants ADD COLUMN IF NOT EXISTS price DECIMAL(12,2) DEFAULT 0;

-- 6. Agregar default_warehouse_id a variants
ALTER TABLE variants ADD COLUMN IF NOT EXISTS default_warehouse_id INTEGER REFERENCES warehouses(id);

-- ================================================
-- SYNC STOCK TABLES
-- ================================================

-- Crear stock_by_warehouse si no existe
CREATE TABLE IF NOT EXISTS stock_by_warehouse (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER REFERENCES empresas(id) NOT NULL,
    warehouse_id INTEGER REFERENCES warehouses(id) NOT NULL,
    variant_id INTEGER REFERENCES variants(id),
    input_id INTEGER REFERENCES inputs(id),
    quantity DECIMAL(12,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(empresa_id, warehouse_id, variant_id, input_id)
);

-- Crear stock_by_location (WMS) si no existe
CREATE TABLE IF NOT EXISTS stock_by_location (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER REFERENCES empresas(id) NOT NULL,
    warehouse_id INTEGER REFERENCES warehouses(id) NOT NULL,
    location_id INTEGER REFERENCES warehouse_locations(id) NOT NULL,
    variant_id INTEGER REFERENCES variants(id),
    input_id INTEGER REFERENCES inputs(id),
    quantity DECIMAL(12,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(empresa_id, warehouse_id, location_id, variant_id, input_id)
);

-- ================================================
-- SYNC COLORS / SIZES
-- ================================================

-- Agregar code a colors si no existe (para SKU COLORCODE)
ALTER TABLE colors ADD COLUMN IF NOT EXISTS code VARCHAR(20);

-- Asegurar que sizes tenga sortorder
ALTER TABLE sizes ADD COLUMN IF NOT EXISTS sortorder INTEGER DEFAULT 0;

-- ================================================
-- VERIFICAR
-- ================================================

-- Verificar articles
SELECT column_name FROM information_schema.columns WHERE table_name = 'articles' ORDER BY ordinal_position;

-- Verificar variants
SELECT column_name FROM information_schema.columns WHERE table_name = 'variants' ORDER BY ordinal_position;

-- Verificar stock_by_warehouse existe
SELECT COUNT(*) as total_stock_entries FROM stock_by_warehouse;