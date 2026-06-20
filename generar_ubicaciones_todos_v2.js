const { query } = require('./server/dist/db');

async function generarUbicaciones() {
  try {
    console.log('=== GENERANDO UBICACIONES EN TODOS LOS ALMACENES ===\n');
    
    // 1. Get all WMS warehouses
    const warehouses = await query(`
      SELECT id, name, type FROM warehouses
      WHERE uses_wms = TRUE
      ORDER BY name
    `);
    
    console.log(`Almacenes con WMS: ${warehouses.rows.length}\n`);
    
    let totalCreadas = 0;
    
    for (const wh of warehouses.rows) {
      console.log(`Procesando: ${wh.name} (${wh.type})...`);
      
      // Get existing locations count
      const existing = await query(`
        SELECT COUNT(*) as count FROM warehouse_locations
        WHERE warehouse_id = $1
      `, [wh.id]);
      
      const existingCount = parseInt(existing.rows[0].count);
      console.log(`  Ubicaciones existentes: ${existingCount}`);
      
      // Generate 10 new locations per warehouse
      let creadas = 0;
      for (let i = 0; i < 10; i++) {
        const x = existingCount + Math.floor(i / 5);
        const y = i % 5; // 0-4 for A-E
        const z = Math.floor((i % 5) / 2); // 0-1 for levels
        
        const code = `P${String.fromCharCode(65 + y)}-C${x + 1}-L${z + 1}`;
        
        try {
          await query(
            'INSERT INTO warehouse_locations (warehouse_id, x_coord, y_coord, z_coord, code) VALUES ($1, $2, $3, $4, $5)',
            [wh.id, x, y, z, code]
          );
          creadas++;
        } catch (err) {
          // Skip duplicates
        }
      }
      
      console.log(`  ✓ ${creadas} nuevas ubicaciones creadas`);
      totalCreadas += creadas;
    }
    
    console.log(`\n✅ Total ubicaciones creadas: ${totalCreadas}`);
    console.log('\nEjecutando asignación de stock...\n');
    
    // Now assign stock
    const { exec } = require('child_process');
    exec('node asignar_stock_simple.js', (error, stdout, stderr) => {
      if (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
      }
      console.log(stdout);
      if (stderr) console.error(stderr);
      console.log('\n✅ PROCESO COMPLETADO');
      process.exit(0);
    });
    
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

generarUbicaciones();
