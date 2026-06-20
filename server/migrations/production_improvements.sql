-- production_improvements.sql
ALTER TABLE production_order_items ADD COLUMN IF NOT EXISTS labor_snapshot jsonb;
ALTER TABLE production_order_items ADD COLUMN IF NOT EXISTS qty_rejected numeric(12,2) DEFAULT 0;

-- Fix the PostgreSQL duplicate NULL unique constraint bug for warehouse stock tracking
CREATE OR REPLACE FUNCTION public.move_stock(p_empresa_id integer, p_variant_id integer, p_input_id integer, p_qty numeric, p_source_wh integer, p_target_wh integer, p_user_id integer, p_reason character varying, p_document character varying)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Si hay source, restar
    IF p_source_wh IS NOT NULL THEN
        UPDATE stock_by_warehouse 
        SET quantity = quantity - p_qty, updated_at = NOW()
        WHERE empresa_id = p_empresa_id AND warehouse_id = p_source_wh 
          AND (variant_id = p_variant_id OR (variant_id IS NULL AND p_variant_id IS NULL))
          AND (input_id = p_input_id OR (input_id IS NULL AND p_input_id IS NULL));
    END IF;

    -- Si hay target, sumar (con Upsert seguro para nulos)
    IF p_target_wh IS NOT NULL THEN
        UPDATE stock_by_warehouse 
        SET quantity = quantity + p_qty, updated_at = NOW()
        WHERE empresa_id = p_empresa_id AND warehouse_id = p_target_wh 
          AND (variant_id = p_variant_id OR (variant_id IS NULL AND p_variant_id IS NULL))
          AND (input_id = p_input_id OR (input_id IS NULL AND p_input_id IS NULL));

        IF NOT FOUND THEN
            INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variant_id, input_id, quantity)
            VALUES (p_empresa_id, p_target_wh, p_variant_id, p_input_id, p_qty);
        END IF;
    END IF;
END;
$function$;
