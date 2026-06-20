const { query } = require('./server/dist/db');

async function buscarSinUbicacion() {
  try {
    console.log('=== BUSCANDO STOCK SIN UBICACIÓN (SIN UBICACIÓN) ===\n');
    
    // 1. Variants con stock en warehouse pero SIN ubicación física
    console.log('1. VARIANTES SIN UBICACIÓN FÍSICA:');
    const variants = await query(`
      SELECT 
        sbw.variant_id,
        v.barcode as sku,
        a.name as articulo,
        sbw.warehouse_id,
        w.name as almacen,
        sbw.quantity as stock_en_warehouse,
        w.uses_wms
      FROM stock_by_warehouse sbw
      JOIN variants v ON sbw.variant_id = v.id
      JOIN articles a ON v.articleid = a.id
      JOIN warehouses w ON sbw.warehouse_id = w.id
      WHERE sbw.variant_id IS NOT NULL
        AND sbw.quantity > 0
        AND w.uses_wms = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM stock_by_location sbl
          JOIN warehouse_locations wl ON sbl.location_id = wl.id
          WHERE sbl.variant_id = sbw.variant_id
            AND wl.warehouse_id = sbw.warehouse_id
            AND sbl.empresa_id = sbw.empresa_id
        )
      ORDER BY w.name, sbw.quantity DESC
    `);
    
    if (variants.rows.length === 0) {
      console.log('   ✓ Todas las variantes tienen ubicación física\n');
    } else {
      console.log(`   Encontradas: ${variants.rows.length} variantes sin ubicar`);
      variants.rows.forEach(row => {
        console.log(`   - SKU: ${row.sku} | ${row.articulo}`);
        console.log(`     Almacén: ${row.almacen} | Stock: ${row.stock_en_warehouse}`);
        console.log(``);
      });
    }
    
    // 2. Inputs con stock en warehouse pero SIN ubicación física
    console.log('2. INSUMOS SIN UBICACIÓN FÍSICA:');
    const inputs = await query(`
      SELECT 
        sbw.input_id,
        i.name as insumo,
        sbw.warehouse_id,
        w.name as almacen,
        sbw.quantity as stock_en_warehouse,
        w.uses_wms
      FROM stock_by_warehouse sbw
      JOIN inputs i ON sbw.input_id = i.id
      JOIN warehouses w ON sbw.warehouse_id = w.id
      WHERE sbw.input_id IS NOT NULL
        AND sbw.quantity > 0
        AND w.uses_wms = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM stock_by_location sbl
          JOIN warehouse_locations wl ON sbl.location_id = wl.id
          WHERE sbl.input_id = sbw.input_id
            AND wl.warehouse_id = sbw.warehouse_id
            AND sbl.empresa_id = sbw.empresa_id
        )
      ORDER BY w.name, sbw.quantity DESC
    `);
    
    if (inputs.rows.length === 0) {
      console.log('   ✓ Todos los insumos tienen ubicación física\n');
    } else {
      console.log(`   Encontrados: ${inputs.rows.length} insumos sin ubicar`);
      inputs.rows.forEach(row => {
        console.log(`   - Insumo: ${row.insumo}`);
        console.log(`     Almacén: ${row.almacen} | Stock: ${row.stock_en_warehouse}`);
        console.log(``);
      });
    }
    
    // 3. Resumen total
    console.log('=== RESUMEN ===');
    const totalSinUbicar = variants.rows.length + inputs.rows.length;
    console.log(`Total items sin ubicación física: ${totalSinUbicar}`);
    
    if (totalSinUbicar > 0) {
      console.log('\n⚠️  ESTOS ITEMS MOSTRARÁN "SIN UBICACIÓN" EN PICKING');
      console.log('   Usar flujo de rescate (guia.md sección 4):');
      console.log('   1. Botón "REGISTRAR STOCK EN WMS"');
      console.log('   2. Escanear estante vacío en WMS Interactivo');
      console.log('   3. Guardar ubicación');
      console.log('   4. Refrescar ubicaciones en Picking\n');
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

buscarSinUbicacion();
