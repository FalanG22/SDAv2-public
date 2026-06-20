CREATE TABLE IF NOT EXISTS afip_config (
    id SERIAL PRIMARY KEY,
    cuit VARCHAR(20) NOT NULL,
    cert TEXT NOT NULL,
    key TEXT NOT NULL,
    environment VARCHAR(20) DEFAULT 'development', -- development (homologation) or production
    pto_vta INT DEFAULT 1,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
