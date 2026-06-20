const { query } = require('./server/dist/db');

async function asignarStock() {
  try {
    console.log('=== ASIGNACIÓN DE STOCK A UBICACIONES ===\n');
    
    // 1. Buscar items sin ubicar
    const items = await query(`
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
      LIMIT 10
    `);
    
    if (items.rows.length === 0) {
      console.log('✓ Todos los items tienen ubicación física');
      process.exit(0);
    }
    
    console.log(`Encontrados ${items.rows.length} items sin ubicar\n`);
    
    // 2. Asignar cada item
    for (const item of items.rows) {
      console.log(`Procesando: ${item.item_name} (${item.quantity}u en ${item.warehouse_name})`);
      
      // Buscar ubicación vacía en el mismo almacén
      const ubicacion = await query(`
        SELECT wl.id, wl.code, wl.x_coord, wl.y_coord, wl.z_coord
        FROM warehouse_locations wl
        WHERE wl.warehouse_id = $1
          AND NOT EXISTS (
            SELECT 1 FROM stock_by_location sbl WHERE sbl.location_id = wl.id
          )
        LIMIT 1
      `, [item.warehouse_id]);
      
      if (ubicacion.rows.length === 0) {
        console.log('  ⚠️  No hay ubicaciones vacías en este almacén\n');
        continue;
      }
      
      const loc = ubicacion.rows[0];
      const pasillo = String.fromCharCode(65 + loc.y_coord);
      const columna = loc.x_coord + 1;
      
      try {
        if (item.variant_id) {
          await query(
            'INSERT INTO stock_by_location (empresa_id, location_id, variant_id, quantity) VALUES ($1, $2, $3, $4)',
            [1, loc.id, item.variant_id, item.quantity]
          );
        } else {
          await query(
            'INSERT INTO stock_by_location (empresa_id, location_id, input_id, quantity) VALUES ($1, $2, $3, $4)',
            [1, loc.id, item.input_id, item.quantity]
          );
        }
        console.log(`  ✓ Asignado a ${loc.code} (Pasillo ${pasillo}, Col ${columna}, Nivel ${loc.z_coord})\n`);
      } catch (err) {
        console.log(`  ✗ Error: ${err.message}\n`);
      }
    }
    
    console.log('✅ Proceso completado');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

asignarStock();
