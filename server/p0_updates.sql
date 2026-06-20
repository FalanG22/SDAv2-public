-- Updates for P0
ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS sector_id INTEGER;
ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS tipo_destino TEXT DEFAULT 'Reposicion';
ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS prioridad TEXT DEFAULT 'Media';

ALTER TABLE quote_details ADD COLUMN IF NOT EXISTS is_stock BOOLEAN DEFAULT TRUE;
ALTER TABLE quote_details ADD COLUMN IF NOT EXISTS category_id INTEGER;
ALTER TABLE quote_details ADD COLUMN IF NOT EXISTS provider_id INTEGER REFERENCES providers(id);
ALTER TABLE quote_details ADD COLUMN IF NOT EXISTS price_unit DECIMAL(15,2);
