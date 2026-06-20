-- 1. Cabecera de la solicitud
CREATE TABLE IF NOT EXISTS quote_requests (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    solicitud_nro TEXT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_validez DATE,
    status TEXT NOT NULL DEFAULT 'Borrador', -- 'Borrador', 'Enviado', 'Evaluacion', 'Adjudicado', 'Cancelado'
    notes TEXT,
    user_id_solicitante INTEGER REFERENCES users(id)
);

-- 2. Items solicitados
CREATE TABLE IF NOT EXISTS quote_details (
    id SERIAL PRIMARY KEY,
    request_id INTEGER REFERENCES quote_requests(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES variants(id),
    input_id INTEGER REFERENCES inputs(id),
    description TEXT,
    quantity DECIMAL(15,2) NOT NULL
);

-- 3. Ofertas de proveedores
CREATE TABLE IF NOT EXISTS quote_offers (
    id SERIAL PRIMARY KEY,
    request_id INTEGER REFERENCES quote_requests(id) ON DELETE CASCADE,
    provider_id INTEGER REFERENCES providers(id),
    price_unit DECIMAL(15,2) NOT NULL,
    delivery_days INTEGER,
    is_selected BOOLEAN DEFAULT FALSE
);
