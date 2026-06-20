-- Migracion: Zonas logisticas + columnas historiales
-- Ejecutar en VPS:
--   psql -h localhost -p 5433 -U lsplacona -d tallecolor -f migrate_zones.sql
-- (te pedira la password de la DB)

BEGIN;

-- 1. Tabla de zonas
CREATE TABLE IF NOT EXISTS logistics_zones (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
    name VARCHAR(100) NOT NULL,
    color VARCHAR(7) DEFAULT '#3b82f6',
    polygon_geojson TEXT,
    vehicle_id INTEGER REFERENCES logistics_vehicles(id) ON DELETE SET NULL,
    driver_id INTEGER REFERENCES logistics_drivers(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Zone reference on routes
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES logistics_zones(id) ON DELETE SET NULL;

-- 3. Zone reference on route items
ALTER TABLE logistics_route_items ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES logistics_zones(id) ON DELETE SET NULL;

-- 4. Historical / KPI columns on routes
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_distance_km NUMERIC DEFAULT 0;
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_duration_min NUMERIC DEFAULT 0;
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_distance_km NUMERIC;
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_duration_min NUMERIC;
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS stop_count INTEGER DEFAULT 0;

COMMIT;
