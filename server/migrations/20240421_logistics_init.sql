-- MÓDULO LOGÍSTICA E INVENTARIO INTELIGENTE

-- 1. WMS: Ubicaciones Binarias
CREATE TABLE IF NOT EXISTS warehouse_locations (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
    code VARCHAR(50) NOT NULL, -- Ej: P1-E04-N2
    name VARCHAR(100),
    x_coord INTEGER DEFAULT 0, -- Para el mapa interactivo
    y_coord INTEGER DEFAULT 0,
    z_coord INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active', -- active, full, maintenance
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_by_location (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    location_id INTEGER NOT NULL REFERENCES warehouse_locations(id),
    variant_id INTEGER REFERENCES variants(id),
    input_id INTEGER REFERENCES inputs(id),
    quantity NUMERIC NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(location_id, variant_id, input_id)
);

-- 2. TMS: Maestros de Transporte
CREATE TABLE IF NOT EXISTS logistics_vehicles (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    plate VARCHAR(20) NOT NULL, -- Patente
    model VARCHAR(100),
    brand VARCHAR(100),
    max_weight_kg NUMERIC,
    max_volume_m3 NUMERIC,
    status VARCHAR(20) DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS logistics_drivers (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    user_id INTEGER REFERENCES users(id), -- Opcional link a usuario del sistema
    name VARCHAR(100) NOT NULL,
    license_number VARCHAR(50),
    phone VARCHAR(50),
    status VARCHAR(20) DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. TMS: Gestión de Rutas e Inteligencia
CREATE TABLE IF NOT EXISTS logistics_routes (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    vehicle_id INTEGER REFERENCES logistics_vehicles(id),
    driver_id INTEGER REFERENCES logistics_drivers(id),
    status VARCHAR(20) DEFAULT 'draft', -- draft, optimized, in_transit, completed, cancelled
    departure_date TIMESTAMP,
    estimated_arrival_date TIMESTAMP,
    total_distance_km NUMERIC,
    optimized_path TEXT, -- Geometría o JSON de la ruta
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Ítems de la ruta (Remitos o Traslados)
CREATE TABLE IF NOT EXISTS logistics_route_items (
    id SERIAL PRIMARY KEY,
    route_id INTEGER NOT NULL REFERENCES logistics_routes(id) ON DELETE CASCADE,
    sale_id INTEGER REFERENCES sales(id), -- Venta POS/Mostrador (si aplica transporte)
    sale_order_id INTEGER REFERENCES sale_orders(id), -- Pedido de Depósito
    manual_remito_id INTEGER REFERENCES manualremitos(id), -- Traslado Desacoplado
    sequence_order INTEGER, -- Orden en la ruta (Inteligencia)
    status VARCHAR(20) DEFAULT 'pending', -- pending, delivered, failed
    failed_reason TEXT,
    delivery_photo_url TEXT,
    delivery_signature TEXT,
    cot_number VARCHAR(100), -- COT de ARBA
    afip_remito_number VARCHAR(100), -- Remito Electrónico AFIP
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Ampliación de Tablas Existentes
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS has_bins BOOLEAN DEFAULT false;
ALTER TABLE manualremitos ADD COLUMN IF NOT EXISTS total_weight_kg NUMERIC DEFAULT 0;
ALTER TABLE manualremitos ADD COLUMN IF NOT EXISTS total_packages INTEGER DEFAULT 0;
