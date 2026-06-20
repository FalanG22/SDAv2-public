-- Vista para análisis exhaustivo de stock en WMS por tipo de artículo
CREATE OR REPLACE VIEW v_wms_stock_analysis AS
SELECT 
    sw.empresa_id,
    sw.warehouse_id,
    w.name as warehouse_name,
    w.type as warehouse_type,
    sw.variant_id,
    sw.input_id,
    CASE 
        WHEN sw.variant_id IS NOT NULL THEN 'VARIANT'
        WHEN sw.input_id IS NOT NULL THEN 'INPUT'
    END as item_type,
    -- Determinar tipo de artículo basado en warehouse o tabla
    CASE 
        WHEN i.type = 'MP' THEN 'MP'
        WHEN i.type = 'SE' THEN 'SE' 
        WHEN i.type = 'PT' THEN 'PT'
        WHEN a.product_type = 'MP' THEN 'MP'
        WHEN a.product_type = 'SE' THEN 'SE'
        WHEN a.product_type = 'PT' THEN 'PT'
        ELSE 'UNKNOWN'
    END as article_type,
    -- SKU/Identificador
    COALESCE(v.barcode, i.sku, 'N/A') as sku,
    COALESCE(a.name || ' - ' || c.name || ' (' || s.code || ')', i.name) as product_name,
    sw.quantity as stock_in_warehouse,
    -- Ubicaciones físicas
    COUNT(sl.id) as locations_count,
    COALESCE(SUM(sl.quantity), 0) as stock_in_locations,
    -- Dispersión
    CASE 
        WHEN COUNT(sl.id) > 1 THEN 'DISPERSED'
        WHEN COUNT(sl.id) = 1 THEN 'CONCENTRATED'
        ELSE 'NO_LOCATION'
    END as dispersion_status
FROM stock_by_warehouse sw
LEFT JOIN warehouses w ON sw.warehouse_id = w.id
LEFT JOIN variants v ON sw.variant_id = v.id
LEFT JOIN articles a ON v.articleid = a.id
LEFT JOIN colors c ON v.colorid = c.id
LEFT JOIN sizes s ON v.sizeid = s.id
LEFT JOIN inputs i ON sw.input_id = i.id
LEFT JOIN stock_by_location sl ON (sl.variant_id = sw.variant_id OR sl.input_id = sw.input_id)
GROUP BY sw.empresa_id, sw.warehouse_id, w.name, w.type, sw.variant_id, sw.input_id, 
         i.type, a.product_type, v.barcode, i.sku, a.name, c.name, s.code, i.name, sw.quantity
ORDER BY w.type, article_type, sku;

-- Función para obtener stock por tipo de artículo en WMS
CREATE OR REPLACE FUNCTION get_wms_stock_by_type(
    p_empresa_id INTEGER,
    p_article_type VARCHAR(2) DEFAULT NULL, -- 'MP', 'SE', 'PT'
    p_warehouse_type VARCHAR(50) DEFAULT NULL -- 'Ventas', 'Producción', 'Insumos'
)
RETURNS TABLE (
    warehouse_id INTEGER,
    warehouse_name VARCHAR,
    warehouse_type VARCHAR,
    article_type VARCHAR,
    sku VARCHAR,
    product_name VARCHAR,
    total_stock NUMERIC,
    locations_count BIGINT,
    dispersion_status VARCHAR,
    stock_in_locations NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        v.wms.warehouse_id,
        v.wms.warehouse_name,
        v.wms.warehouse_type,
        v.wms.article_type,
        v.wms.sku,
        v.wms.product_name,
        v.wms.stock_in_warehouse as total_stock,
        v.wms.locations_count,
        v.wms.dispersion_status,
        v.wms.stock_in_locations
    FROM v_wms_stock_analysis v.wms
    WHERE v.wms.empresa_id = p_empresa_id
        AND (p_article_type IS NULL OR v.wms.article_type = p_article_type)
        AND (p_warehouse_type IS NULL OR v.wms.warehouse_type = p_warehouse_type)
    ORDER BY v.wms.warehouse_type, v.wms.article_type, v.wms.sku;
END;
$$ LANGUAGE plpgsql;
