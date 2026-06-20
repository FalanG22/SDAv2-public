const { query } = require('./server/dist/db');

async function asignarStock() {
  try {
    console.log('=== ASIGNACIÓN DE STOCK A UBICACIONES FÍSICAS ===\n');
    
    // 1. Find available locations (empty or with space)
    console.log('1. BUSCANDO UBICACIONES DISPONIBLES...');
    const availableLocations = await query(`
      SELECT 
        wl.id as location_id,
        wl.code as location_code,
        wl.x_coord, wl.y_coord, wl.z_coord,
        w.name as warehouse_name,
        w.id as warehouse_id,
        COALESCE(SUM(sbl.quantity), 0) as current_quantity
      FROM warehouse_locations wl
      JOIN warehouses w ON wl.warehouse_id = w.id
      LEFT JOIN stock_by_location sbl ON wl.id = sbl.location_id
      WHERE w.uses_wms = TRUE
      GROUP BY wl.id, wl.code, wl.x_coord, wl.y_coord, wl.z_coord, w.name, w.id
      HAVING COALESCE(SUM(sbl.quantity), 0) = 0
      ORDER BY w.name, wl.x_coord, wl.y_coord, wl.z_coord
      LIMIT 20
    `);
    
    if (availableLocations.rows.length === 0) {
      console.log('   ❌ No hay ubicaciones vacías disponibles');
      console.log('   Crear nuevas ubicaciones en WMS primero\n');
    } else {
      console.log(`   Encontradas ${availableLocations.rows.length} ubicaciones vacías:`);
      availableLocations.rows.forEach(loc => {
        const pasillo = String.fromCharCode(65 + loc.y_coord);
        const columna = loc.x_coord + 1;
        console.log(`   - ${loc.location_code} (${loc.warehouse_name}) - Pasillo ${pasillo}, Col ${columna}, Nivel ${loc.z_coord}`);
      });
      console.log('');
    }
    
    // 2. Assign variants without location to available locations
    console.log('2. ASIGNANDO VARIANTES A UBICACIONES...\n');
    
    const variantsWithoutLoc = await query(`
      SELECT 
        sbw.variant_id,
        v.barcode as sku,
        a.name as articulo,
        sbw.warehouse_id,
        sbw.quantity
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
        )
      ORDER BY sbw.quantity DESC
    `);
    
    let locationIndex = 0;
    for (const item of variantsWithoutLoc.rows) {
      if (locationIndex >= availableLocations.rows.length) {
        console.log('   ⚠️  No hay más ubicaciones disponibles para variantes');
        break;
      }
      
      const loc = availableLocations.rows[locationIndex];
      locationIndex++;
      
      // Only assign if warehouse matches
      if (loc.warehouse_id !== item.warehouse_id) {
        console.log(`   ⚠️  Saltando ${item.sku} - almacén no coincide`);
        continue;
      }
      
      try {
        await query(`
          INSERT INTO stock_by_location (empresa_id, location_id, variant_id, quantity)
          VALUES ($1, $2, $3, $4)
        `, [1, loc.location_id, item.variant_id, item.quantity]);
        
        const pasillo = String.fromCharCode(65 + loc.y_coord);
        const columna = loc.x_coord + 1;
        console.log(`   ✓ ${item.sku} (${item.quantity}u) → ${loc.location_code} (Pasillo ${pasillo}, Col ${columna}, Nivel ${loc.z_coord})`);
      } catch (err) {
        console.log(`   ✗ Error asignando ${item.sku}: ${err.message}`);
      }
    }
    
    // 3. Assign inputs without location
    console.log('\n3. ASIGNANDO INSUMOS A UBICACIONES...\n');
    
    const inputsWithoutLoc = await query(`
      SELECT 
        sbw.input_id,
        i.name as insumo,
        sbw.warehouse_id,
        sbw.quantity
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
        )
      ORDER BY sbw.quantity DESC
    `);
    
    for (const item of inputsWithoutLoc.rows) {
      if (locationIndex >= availableLocations.rows.length) {
        console.log('   ⚠️  No hay más ubicaciones disponibles para insumos');
        break;
      }
      
      const loc = availableLocations.rows[locationIndex];
      locationIndex++;
      
      if (loc.warehouse_id !== item.warehouse_id) {
        console.log(`   ⚠️  Saltando ${item.insumo} - almacén no coincide`);
        continue;
      }
      
      try {
        await query(`
          INSERT INTO stock_by_location (empresa_id, location_id, input_id, quantity)
          VALUES ($1, $2, $3, $4)
        `, [1, loc.location_id, item.input_id, item.quantity]);
        
        const pasillo = String.fromCharCode(65 + loc.y_coord);
        const columna = loc.x_coord + 1;
        console.log(`   ✓ ${item.insumo} (${item.quantity}u) → ${loc.location_code} (Pasillo ${pasillo}, Col ${columna}, Nivel ${loc.z_coord})`);
      } catch (err) {
        console.log(`   ✗ Error asignando ${item.insumo}: ${err.message}`);
      }
    }
    
    // 4. Verify final state
    console.log('\n=== VERIFICACIÓN FINAL ===');
    const remaining = await query(`
      SELECT COUNT(*) as remaining
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      WHERE w.uses_wms = TRUE
        AND sbw.quantity > 0
        AND NOT EXISTS (
          SELECT 1 FROM stock_by_location sbl
          JOIN warehouse_locations wl ON sbl.location_id = wl.id
          WHERE (sbl.variant_id = sbw.variant_id OR sbl.input_id = sbw.input_id)
            AND wl.warehouse_id = sbw.warehouse_id
        )
    `);
    
    console.log(`Items restantes sin ubicar: ${remaining.rows[0].remaining}`);
    
    if (parseInt(remaining.rows[0].remaining) === 0) {
      console.log('\n✅ TODOS LOS ITEMS TIENEN UBICACIÓN FÍSICA');
    } else {
      console.log('\n⚠️  Aún quedan items sin ubicar - crear más ubicaciones en WMS');
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

asignarStock();
