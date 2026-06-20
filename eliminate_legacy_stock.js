const { query } = require('./server/dist/db');

async function eliminateLegacyStock() {
  try {
    console.log('=== ELIMINANDO STOCK LEGACY DEL SISTEMA ===\n');
    
    // 1. Check current state
    console.log('1. Verificando stock actual en variants.stockquantity...');
    const variantsStock = await query(`
      SELECT COUNT(*) as total_variants, 
             SUM(CASE WHEN stockquantity > 0 THEN 1 ELSE 0 END) as with_stock,
             SUM(stockquantity) as total_legacy_stock
      FROM variants
    `);
    console.log(`Variantes con stock legacy: ${JSON.stringify(variantsStock.rows[0])}\n`);
    
    console.log('2. Verificando stock actual en inputs.stockquantity...');
    const inputsStock = await query(`
      SELECT COUNT(*) as total_inputs, 
             SUM(CASE WHEN stockquantity > 0 THEN 1 ELSE 0 END) as with_stock,
             SUM(stockquantity) as total_legacy_stock
      FROM inputs
    `);
    console.log(`Insumos con stock legacy: ${JSON.stringify(inputsStock.rows[0])}\n`);
    
    console.log('3. Verificando stock en stock_by_warehouse...');
    const warehouseStock = await query(`
      SELECT COUNT(*) as total_records,
             SUM(quantity) as total_quantity
      FROM stock_by_warehouse
    `);
    console.log(`Stock por almacén: ${JSON.stringify(warehouseStock.rows[0])}\n`);
    
    // 2. Sync any remaining legacy stock to warehouse tables (just in case)
    console.log('4. Sincronizando stock faltante de variants a stock_by_warehouse...');
    await query(`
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
      DO UPDATE SET quantity = stock_by_warehouse.quantity + EXCLUDED.quantity
    `);
    
    console.log('5. Sincronizando stock faltante de inputs a stock_by_warehouse...');
    await query(`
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
      DO UPDATE SET quantity = stock_by_warehouse.quantity + EXCLUDED.quantity
    `);
    
    // 3. Clear legacy stock fields
    console.log('\n6. ELIMINANDO stockquantity de variants...');
    await query(`UPDATE variants SET stockquantity = 0`);
    console.log('   ✓ variants.stockquantity = 0');
    
    console.log('7. ELIMINANDO stockquantity de inputs...');
    await query(`UPDATE inputs SET stockquantity = 0`);
    console.log('   ✓ inputs.stockquantity = 0');
    
    // 4. Verify final state
    console.log('\n=== VERIFICACIÓN FINAL ===');
    const finalVariants = await query(`SELECT SUM(stockquantity) as total FROM variants`);
    console.log(`Stock legacy en variants: ${finalVariants.rows[0].total}`);
    
    const finalInputs = await query(`SELECT SUM(stockquantity) as total FROM inputs`);
    console.log(`Stock legacy en inputs: ${finalInputs.rows[0].total}`);
    
    const finalWarehouse = await query(`
      SELECT 
        w.name as warehouse_name,
        SUM(sbw.quantity) as total_quantity
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      GROUP BY w.name
      ORDER BY w.name
    `);
    console.log('\nStock en warehouse (única fuente de verdad):');
    finalWarehouse.rows.forEach(row => {
      console.log(`  ${row.warehouse_name}: ${row.total_quantity}`);
    });
    
    // 5. Update get_warehouse_for_pos function to NOT use legacy stock
    console.log('\n8. Actualizando funciones para ignorar stock legacy...');
    
    await query(`
      CREATE OR REPLACE FUNCTION get_warehouse_for_pos(p_empresa_id INTEGER, p_variant_id INTEGER)
      RETURNS INTEGER AS $$
      DECLARE
        v_warehouse_id INTEGER;
      BEGIN
        -- Only check stock_by_warehouse, NOT variants.stockquantity
        SELECT sbw.warehouse_id INTO v_warehouse_id
        FROM stock_by_warehouse sbw
        WHERE sbw.variant_id = p_variant_id 
          AND sbw.empresa_id = p_empresa_id
          AND sbw.quantity > 0
        LIMIT 1;
        
        IF v_warehouse_id IS NOT NULL THEN
          RETURN v_warehouse_id;
        END IF;
        
        -- Fallback: get default warehouse by product type
        SELECT get_warehouse_for_product(p_empresa_id, a.type) INTO v_warehouse_id
        FROM variants v
        JOIN articles a ON v.articleid = a.id
        WHERE v.id = p_variant_id AND v.empresa_id = p_empresa_id;
        
        RETURN COALESCE(v_warehouse_id, 1);
      END;
      $$ LANGUAGE plpgsql;
    `);
    console.log('   ✓ get_warehouse_for_pos actualizada');
    
    console.log('\n✅ MIGRACIÓN COMPLETADA');
    console.log('El sistema ahora usa EXCLUSIVAMENTE stock_by_warehouse y stock_by_location');
    console.log('Los campos legacy variants.stockquantity y inputs.stockquantity están en 0');
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

eliminateLegacyStock();
