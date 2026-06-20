-- =====================================================
-- FIX: Proliferación de depósitos PT duplicados
-- Ejecutar en el servidor: psql -U lsplacona -d sendasoft -f fix_warehouses.sql
-- =====================================================

-- 1. Actualizar función get_warehouse_for_product para reconocer tipos PT, MP, SE
CREATE OR REPLACE FUNCTION public.get_warehouse_for_product(p_empresa_id integer, p_product_type text) RETURNS integer
    LANGUAGE plpgsql
    AS $$
                DECLARE
                    v_warehouse_id INTEGER;
                BEGIN
                    -- PT (Producto Terminado)
                    IF p_product_type IN ('PT', 'Producto Terminado', 'Textil', 'Indumentaria', 'Ropa', 'Servicio') THEN
                        SELECT id INTO v_warehouse_id
                        FROM warehouses
                        WHERE empresa_id = p_empresa_id AND type IN ('PT', 'Ventas') AND is_default = true
                        ORDER BY id ASC LIMIT 1;
                    -- MP (Materia Prima)
                    ELSIF p_product_type IN ('MP', 'Materia Prima', 'Insumo', 'Insumos', 'MATERIA_PRIMA') THEN
                        SELECT id INTO v_warehouse_id
                        FROM warehouses
                        WHERE empresa_id = p_empresa_id AND type = 'MP' AND is_default = true
                        ORDER BY id ASC LIMIT 1;
                    -- SE (Semielaborado)
                    ELSIF p_product_type IN ('SE', 'Semielaborado', 'SEMIELABORADO') THEN
                        SELECT id INTO v_warehouse_id
                        FROM warehouses
                        WHERE empresa_id = p_empresa_id AND type = 'SE' AND is_default = true
                        ORDER BY id ASC LIMIT 1;
                    END IF;
                    
                    -- Fallback: any warehouse of matching type
                    IF v_warehouse_id IS NULL THEN
                        IF p_product_type IN ('PT', 'Producto Terminado', 'Textil', 'Indumentaria', 'Ropa', 'Servicio') THEN
                            SELECT id INTO v_warehouse_id FROM warehouses WHERE empresa_id = p_empresa_id AND type IN ('PT', 'Ventas') ORDER BY is_default DESC, id ASC LIMIT 1;
                        ELSIF p_product_type IN ('MP', 'Materia Prima', 'Insumo', 'Insumos', 'MATERIA_PRIMA') THEN
                            SELECT id INTO v_warehouse_id FROM warehouses WHERE empresa_id = p_empresa_id AND type = 'MP' ORDER BY is_default DESC, id ASC LIMIT 1;
                        ELSIF p_product_type IN ('SE', 'Semielaborado', 'SEMIELABORADO') THEN
                            SELECT id INTO v_warehouse_id FROM warehouses WHERE empresa_id = p_empresa_id AND type = 'SE' ORDER BY is_default DESC, id ASC LIMIT 1;
                        END IF;
                    END IF;
                    
                    -- Final fallback
                    IF v_warehouse_id IS NULL THEN
                        SELECT id INTO v_warehouse_id FROM warehouses WHERE empresa_id = p_empresa_id ORDER BY is_default DESC, id ASC LIMIT 1;
                    END IF;
                    
                    RETURN v_warehouse_id;
                END;
                $$;

-- 2. Desactivar is_default en depósitos PT duplicados (mantener solo el de menor ID)
WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY empresa_id, type ORDER BY id ASC) as rn
    FROM warehouses
    WHERE type IN ('PT', 'Ventas') AND is_default = true
)
UPDATE warehouses w SET is_default = false
FROM ranked r
WHERE w.id = r.id AND r.rn > 1;

-- 3. Desactivar is_default en depósitos MP duplicados
WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY empresa_id, type ORDER BY id ASC) as rn
    FROM warehouses
    WHERE type = 'MP' AND is_default = true
)
UPDATE warehouses w SET is_default = false
FROM ranked r
WHERE w.id = r.id AND r.rn > 1;

-- 4. Ver resultado
SELECT type, COUNT(*) as total, COUNT(CASE WHEN is_default THEN 1 END) as defaults
FROM warehouses
GROUP BY type
ORDER BY type;
