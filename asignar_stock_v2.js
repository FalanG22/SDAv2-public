const { query } = require('./server/dist/db');

async function asignarStock() {
  try {
    console.log('=== ASIGNACIÓN DE STOCK A UBICACIONES FÍSICAS ===\n');
    
    // 1. Buscar items sin ubicar
    console.log('1. BUSCANDO ITEMS SIN UBICAR...');
    const itemsSinUbicar = await query(`
      SELECT 
        sbw.variant_id,
        sbw.input_id,
        COALESCE(v.barcode, i.name) as item_name,
        sbw.warehouse_id,
        w.name as warehouse_name,
        sbw.quantity
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      LEFT JOIN variants v ON sbw.variant_id = v.id
      LEFT JOIN inputs i ON sbw.input_id = i.id
      WHERE sbw.quantity > 0
        AND w.uses_wms = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM stock_by_location sbl
          JOIN warehouse_locations wl ON sbl.location_id = wl.id
          WHERE (sbl.variant_id = sbw.variant_id OR sbl.input_id = sbw.input_id)
            AND wl.warehouse_id = sbw.warehouse_id
        )
      ORDER BY sbw.quantity DESC
      LIMIT 20
    `);
    
    if (itemsSinUbicar.rows.length === 0) {
      console.log('   ✓ Todos los items tienen ubicación física\n');
      process.exit(0);
    }
    
    console.log(`   Encontrados ${itemsSinUbicar.rows.length} items sin ubicar\n`);
    
    // 2. Buscar ubicaciones vacías disponibles
    console.log('2. BUSCANDO UBICACIONES VACÍAS...');
    const ubicacionesVacias = await query(`
      SELECT 
        wl.id as location_id,
        wl.code as location_code,
        wl.x_coord, wl.y_coord, wl.z_coord,
        wl.warehouse_id
      FROM warehouse_locations wl
      WHERE NOT EXISTS (
        SELECT 1 FROM stock_by_location sbl
        WHERE sbl.location_id = wl.id
      )
      ORDER BY wl.warehouse_id, wl.x_coord, wl.y_coord, wl.z_coord
      LIMIT 50
    `);
    
    if (ubicacionesVacias.rows.length === 0) {
      console.log('   ❌ No hay ubicaciones vacías disponibles');
      console.log('   Crear nuevas ubicaciones en WMS\n');
      process.exit(1);
    }
    
    console.log(`   Encontradas ${ubicacionesVacias.rows.length} ubicaciones vacías\n`);
    
    // 3. Asignar cada item a una ubicación
    console.log('3. ASIGNANDO UBICACIONES...\n');
    let asignados = 0;
    let errores = 0;
    
    for (const item of itemsSinUbicar.rows) {
      // Buscar una ubicación en el mismo almacén
      const ubicacion = ubicacionesVacias.rows.find(u => u.warehouse_id === item.warehouse_id);
      
      if (!ubicacion) {
        console.log(`   ⚠️  No hay ubicación en ${item.warehouse_name} para ${item.item_name}`);
        continue;
      }
      
      try {
        // Determinar si es variante o insumo
        if (item.variant_id) {
          await query(`
            INSERT INTO stock_by_location (empresa_id, location_id, variant_id, quantity)
            VALUES ($1, $2, $3, $4)
          `, [1, ubicacion.location_id, item.variant_id, item.quantity]);
        } else {
          await query(`
            INSERT INTO stock_by_location (empresa_id, location_id, input_id, quantity)
            VALUES ($1, $2, $3, $4)
          `, [1, ubicacion.location_id, item.input_id, item.quantity]);
        }
        
        const pasillo = String.fromCharCode(65 + ubicacion.y_coord);
        const columna = ubicacion.x_coord + 1;
        console.log(`   ✓ ${item.item_name} (${item.quantity}u)`);
        console.log(`     → ${ubicacion.location_code} (Pasillo ${pasillo}, Col ${columna}, Nivel ${ubicacion.z_coord})`);
        
        // Remover ubicación de la lista
        const idx = ubicacionesVacias.rows.indexOf(ubicacion);
        ubicacionesVacias.rows.splice(idx, 1);
        
        asignados++;
      } catch (err) {
        console.log(`   ✗ Error: ${err.message}`);
        errores++;
      }
    }
    
    console.log(`\n=== RESUMEN ===`);
    console.log(`Asignados: ${asignados}`);
    console.log(`Errores: ${errores}`);
    console.log(`Pendientes: ${itemsSinUbicar.rows.length - asignados}`);
    
    if (asignados > 0) {
      console.log('\n✅ Stock asignado exitosamente');
      console.log('   Los items ya no mostrarán "SIN UBICACIÓN" en Picking');
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

asignarStock();
