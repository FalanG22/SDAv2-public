const { query } = require('./server/src/db');

async function syncStockToWarehouse() {
  try {
    console.log('Iniciando sincronización de stock a depósitos...');
    
    // 1. Sync variants stock to stock_by_warehouse
    const variantsResult = await query(`
      INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, variant_id, quantity)
      SELECT 
        v.empresa_id,
        get_warehouse_for_product(v.empresa_id, a.product_type) as warehouse_id,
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
      DO UPDATE SET quantity = EXCLUDED.quantity
      RETURNING *;
    `);
    
    console.log(`Variantes sincronizadas: ${variantsResult.rowCount || 0}`);
    
    // 2. Sync inputs stock to stock_by_warehouse  
    const inputsResult = await query(`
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
      DO UPDATE SET quantity = EXCLUDED.quantity
      RETURNING *;
    `);
    
    console.log(`Insumos sincronizados: ${inputsResult.rowCount || 0}`);
    console.log('Sincronización completada exitosamente!');
    
  } catch (err) {
    console.error('Error en sincronización:', err.message);
  } finally {
    process.exit(0);
  }
}

syncStockToWarehouse();
