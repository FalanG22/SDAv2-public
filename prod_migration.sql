-- =====================================================
-- TALLECOLOR PRODUCTION MIGRATION SCRIPT
-- Consolidated SQL for VPS Deployment
-- Generated: 2026-05-05
-- =====================================================

-- 1. Add uses_wms column to warehouses table
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS uses_wms BOOLEAN DEFAULT TRUE;

-- 2. Add location_id column to inventory_movements
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS location_id INTEGER REFERENCES locations(id);

-- 3. Add warehouse_id to purchases table (if not exists)
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);

-- 4. Add warehouse_id to manualremitoitems table
ALTER TABLE manualremitoitems ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);

-- 4. Add warehouse_id to purchase_order_items (if not exists)
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);

-- 5. Create get_warehouse_for_product function
CREATE OR REPLACE FUNCTION get_warehouse_for_product(p_empresa_id INTEGER, p_product_type TEXT)
RETURNS INTEGER AS $$
DECLARE
    v_warehouse_id INTEGER;
BEGIN
    -- For textile products, prefer WMS warehouse
    IF p_product_type IN ('Textil', 'Indumentaria', 'Ropa') THEN
        SELECT id INTO v_warehouse_id
        FROM warehouses
        WHERE empresa_id = p_empresa_id AND uses_wms = TRUE
        ORDER BY CASE WHEN name LIKE '%Principal%' THEN 1 ELSE 2 END
        LIMIT 1;
    -- For inputs/raw materials, prefer non-WMS or specific warehouse
    ELSIF p_product_type IN ('Insumo', 'Materia Prima', 'Insumos') THEN
        SELECT id INTO v_warehouse_id
        FROM warehouses
        WHERE empresa_id = p_empresa_id AND (uses_wms = FALSE OR name LIKE '%Insumos%' OR name LIKE '%Externo%')
        ORDER BY CASE WHEN name LIKE '%Externo%' THEN 1 ELSE 2 END
        LIMIT 1;
    END IF;
    
    -- Fallback: Get any warehouse
    IF v_warehouse_id IS NULL THEN
        SELECT id INTO v_warehouse_id
        FROM warehouses
        WHERE empresa_id = p_empresa_id
        ORDER BY uses_wms DESC, id ASC
        LIMIT 1;
    END IF;
    
    RETURN v_warehouse_id;
END;
$$ LANGUAGE plpgsql;

-- 6. Create get_warehouse_for_pos function
CREATE OR REPLACE FUNCTION get_warehouse_for_pos(p_empresa_id INTEGER, p_product_id INTEGER, p_product_type TEXT DEFAULT NULL)
RETURNS INTEGER AS $$
DECLARE
    v_warehouse_id INTEGER;
    v_type TEXT;
BEGIN
    -- Get product type if not provided
    IF p_product_type IS NULL THEN
        -- Check if it's a variant
        SELECT product_type INTO v_type FROM variants WHERE id = p_product_id AND empresa_id = p_empresa_id LIMIT 1;
        IF v_type IS NULL THEN
            -- Check if it's an input
            SELECT type INTO v_type FROM inputs WHERE id = p_product_id AND empresa_id = p_empresa_id LIMIT 1;
        END IF;
    ELSE
        v_type := p_product_type;
    END IF;
    
    -- Use the existing function
    v_warehouse_id := get_warehouse_for_product(p_empresa_id, v_type);
    
    RETURN v_warehouse_id;
END;
$$ LANGUAGE plpgsql;

-- 7. Create Almacén Externo (Sin WMS) if it doesn't exist
INSERT INTO warehouses (empresa_id, name, address, uses_wms)
SELECT 1, 'Almacén Externo (Sin WMS)', 'Depósito externo sin WMS', FALSE
WHERE NOT EXISTS (
    SELECT 1 FROM warehouses WHERE name = 'Almacén Externo (Sin WMS)' AND empresa_id = 1
);

-- 8. Create virtual location (1x1x1) for non-WMS warehouses
DO $$
DECLARE
    wh_rec RECORD;
    loc_exists BOOLEAN;
BEGIN
    FOR wh_rec IN SELECT id FROM warehouses WHERE uses_wms = FALSE LOOP
        SELECT EXISTS(SELECT 1 FROM locations WHERE warehouse_id = wh_rec.id AND aisle = '1' AND shelf = '1' AND position = '1') INTO loc_exists;
        IF NOT loc_exists THEN
            INSERT INTO locations (warehouse_id, aisle, shelf, position, capacity)
            VALUES (wh_rec.id, '1', '1', '1', 999999);
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- 9. Ensure stock_by_warehouse has proper unique constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'stock_by_warehouse_empresa_id_warehouse_id_variantid_input_id_key'
    ) THEN
        ALTER TABLE stock_by_warehouse 
        DROP CONSTRAINT IF EXISTS stock_by_warehouse_empresa_id_warehouse_id_variantid_key;
        
        ALTER TABLE stock_by_warehouse 
        ADD CONSTRAINT stock_by_warehouse_empresa_id_warehouse_id_variantid_input_id_key 
        UNIQUE (empresa_id, warehouse_id, variantid, input_id);
    END IF;
END;
$$ LANGUAGE plpgsql;

-- 10. Sync legacy stock to stock_by_warehouse (optional - run manually if needed)
/*
INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variantid, quantity)
SELECT 
    v.empresa_id,
    get_warehouse_for_product(v.empresa_id, v.product_type) as warehouse_id,
    v.id as variantid,
    v.stockquantity
FROM variants v
WHERE v.stockquantity > 0
ON CONFLICT (empresa_id, warehouse_id, variantid, input_id)
DO UPDATE SET quantity = EXCLUDED.quantity;

INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, input_id, quantity)
SELECT 
    i.empresa_id,
    get_warehouse_for_product(i.empresa_id, i.type) as warehouse_id,
    i.id as input_id,
    i.stockquantity
FROM inputs i
WHERE i.stockquantity > 0
ON CONFLICT (empresa_id, warehouse_id, variantid, input_id)
DO UPDATE SET quantity = EXCLUDED.quantity;
*/

-- =====================================================
-- VERIFICATION QUERIES (run after migration)
-- =====================================================

-- Check warehouses and WMS status
-- SELECT id, name, uses_wms FROM warehouses WHERE empresa_id = 1;

-- Check locations for non-WMS warehouses
-- SELECT w.name, l.aisle, l.shelf, l.position, l.capacity 
-- FROM warehouses w 
-- LEFT JOIN locations l ON w.id = l.warehouse_id 
-- WHERE w.uses_wms = FALSE;

-- Check stock_by_warehouse entries
-- SELECT COUNT(*) as total_stock_entries FROM stock_by_warehouse;

-- =====================================================
-- END OF MIGRATION SCRIPT
-- =====================================================
