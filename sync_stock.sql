-- Script para sincronizar stock antiguo a stock_by_warehouse
-- Ejecutar en la base de datos PostgreSQL

-- 1. Sincronizar variantes (Productos Terminados)
INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variant_id, quantity)
SELECT 
    v.empresa_id,
    get_warehouse_for_product(v.empresa_id, a.type) as warehouse_id,
    v.id as variant_id,
    v.stockquantity as quantity
FROM variants v
JOIN articles a ON v.articleid = a.id
WHERE v.stockquantity > 0
  AND NOT EXISTS (
    SELECT 1 FROM stock_by_warehouse sbw 
    WHERE sbw.variant_id = v.id 
      AND sbw.empresa_id = v.empresa_id
  )
ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id) 
DO UPDATE SET quantity = EXCLUDED.quantity;

-- 2. Sincronizar insumos (Materia Prima)
INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, input_id, quantity)
SELECT 
    i.empresa_id,
    get_warehouse_for_product(i.empresa_id, i.type) as warehouse_id,
    i.id as input_id,
    i.stockquantity as quantity
FROM inputs i
WHERE i.stockquantity > 0
  AND NOT EXISTS (
    SELECT 1 FROM stock_by_warehouse sbw 
    WHERE sbw.input_id = i.id 
      AND sbw.empresa_id = i.empresa_id
  )
ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id) 
DO UPDATE SET quantity = EXCLUDED.quantity;

-- Verificar resultados
SELECT 
    w.name as warehouse_name,
    COUNT(*) as items_synced,
    SUM(sbw.quantity) as total_quantity
FROM stock_by_warehouse sbw
JOIN warehouses w ON sbw.warehouse_id = w.id
GROUP BY w.name
ORDER BY w.name;
