const { query } = require('./server/dist/db');

async function migrateExternalWarehouse() {
  try {
    console.log('Iniciando migración de Almacén Externo...');
    
    // 1. Crear Almacén Externo para cada empresa si no existe
    const warehousesResult = await query(`
      INSERT INTO warehouses (empresa_id, name, type, is_default, uses_wms)
      SELECT e.id, 'Almacén Externo (Sin WMS)' as name, 'PT' as type, false as is_default, false as uses_wms
      FROM empresas e
      WHERE NOT EXISTS (
        SELECT 1 FROM warehouses w 
        WHERE w.empresa_id = e.id AND w.name = 'Almacén Externo (Sin WMS)'
      )
      RETURNING id, empresa_id;
    `);
    console.log(`Almacenes Externos creados: ${JSON.stringify(warehousesResult.rows)}`);
    
    // 2. Migrar stock huérfano (variants.stockquantity > 0 sin stock_by_warehouse)
    const variantsResult = await query(`
      INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variant_id, quantity)
      SELECT 
        v.empresa_id,
        (SELECT id FROM warehouses w WHERE w.empresa_id = v.empresa_id AND w.name = 'Almacén Externo (Sin WMS)' LIMIT 1) as warehouse_id,
        v.id as variant_id,
        v.stockquantity as quantity
      FROM variants v
      WHERE v.stockquantity > 0
        AND NOT EXISTS (
          SELECT 1 FROM stock_by_warehouse sbw 
          WHERE sbw.variant_id = v.id 
            AND sbw.empresa_id = v.empresa_id
        )
      ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id) 
      DO UPDATE SET quantity = EXCLUDED.quantity
      RETURNING *;
    `);
    console.log(`Variantes migradas a Almacén Externo: ${variantsResult.rowCount || 0}`);
    
    // 3. Migrar stock huérfano de insumos
    const inputsResult = await query(`
      INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, input_id, quantity)
      SELECT 
        i.empresa_id,
        (SELECT id FROM warehouses w WHERE w.empresa_id = i.empresa_id AND w.name = 'Almacén Externo (Sin WMS)' LIMIT 1) as warehouse_id,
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
      DO UPDATE SET quantity = EXCLUDED.quantity
      RETURNING *;
    `);
    console.log(`Insumos migrados a Almacén Externo: ${inputsResult.rowCount || 0}`);
    
    // 4. Verificar结果
    const checkResult = await query(`
      SELECT 
        w.name as warehouse_name,
        COUNT(sbw.id) as items_count,
        SUM(sbw.quantity) as total_quantity
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      WHERE w.name = 'Almacén Externo (Sin WMS)'
      GROUP BY w.name;
    `);
    console.log('Verificación:', checkResult.rows);
    
    console.log('Migración completada exitosamente!');
  } catch (err) {
    console.error('Error en migración:', err.message);
  } finally {
    process.exit(0);
  }
}

migrateExternalWarehouse();
