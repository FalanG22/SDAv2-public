-- Migración: Agregar campos de stock_reserved
-- Agregar stock_reserved a variants (productos terminados)
ALTER TABLE variants ADD COLUMN IF NOT EXISTS stock_reserved DECIMAL(18,3) DEFAULT 0;

-- Agregar stock_reserved a inputs (materias primas)
ALTER TABLE inputs ADD COLUMN IF NOT EXISTS stock_reserved DECIMAL(18,3) DEFAULT 0;

-- Crear tabla de reservas de stock (para pedidos de clientes)
CREATE TABLE IF NOT EXISTS stock_reservations (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES variants(id) ON DELETE CASCADE,
    input_id INTEGER REFERENCES inputs(id) ON DELETE CASCADE,
    order_type VARCHAR(30) NOT NULL, -- 'production_order', 'sale_order'
    order_id INTEGER NOT NULL,
    quantity DECIMAL(18,3) NOT NULL,
    status VARCHAR(20) DEFAULT 'active', -- 'active', 'consumed', 'cancelled'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_reservation_target CHECK (
        (variant_id IS NOT NULL AND input_id IS NULL) OR 
        (variant_id IS NULL AND input_id IS NOT NULL)
    )
);

-- Crear índice para consultas de reservas
CREATE INDEX IF NOT EXISTS idx_stock_reservations_empresa 
ON stock_reservations(empresa_id, status);

CREATE INDEX IF NOT EXISTS idx_stock_reservations_order 
ON stock_reservations(order_type, order_id);

-- Tabla de pedidos de clientes (sales orders)
CREATE TABLE IF NOT EXISTS sale_orders (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    customer_id INTEGER REFERENCES customers(id),
    salesperson_id INTEGER,
    status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'confirmed', 'shipped', 'completed', 'cancelled'
    total DECIMAL(18,2) DEFAULT 0,
    notes TEXT,
    created_by INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP,
    completed_at TIMESTAMP
);

-- Items del pedido de venta
CREATE TABLE IF NOT EXISTS sale_order_items (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    order_id INTEGER NOT NULL REFERENCES sale_orders(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES variants(id),
    quantity DECIMAL(18,3) NOT NULL,
    unit_price DECIMAL(18,2) DEFAULT 0,
    subtotal DECIMAL(18,2) DEFAULT 0
);

-- Índices para pedidos de venta
CREATE INDEX IF NOT EXISTS idx_sale_orders_empresa ON sale_orders(empresa_id, status);
CREATE INDEX IF NOT EXISTS idx_sale_order_items_order ON sale_order_items(order_id);
