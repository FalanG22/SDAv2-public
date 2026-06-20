const { query } = require('./server/dist/db');

async function crearUbicaciones() {
  try {
    console.log('=== CREANDO UBICACIONES FÍSICAS ===\n');
    
    const warehouses = await query(`
      SELECT id, name, type FROM warehouses
      WHERE uses_wms = TRUE
      ORDER BY name
    `);
    
    let totalCreadas = 0;
    
    for (const wh of warehouses.rows) {
      console.log(`Almacén: ${wh.name} (${wh.type})`);
      
      // Get current max x_coord
      const maxRes = await query(`
        SELECT COALESCE(MAX(x_coord), -1) as max_x
        FROM warehouse_locations
        WHERE warehouse_id = $1
      `, [wh.id]);
      
      let startX = maxRes.rows[0].max_x + 1;
      
      // Create 10 locations: 5 columns x 2 levels
      let creadas = 0;
      for (let col = 0; col < 5; col++) {
        for (let lvl = 0; lvl < 2; lvl++) {
          const code = `P${String.fromCharCode(65)}-C${startX + col + 1}-L${lvl + 1}`;
          
          try {
            await query(
              'INSERT INTO warehouse_locations (warehouse_id, x_coord, y_coord, z_coord, code) VALUES ($1, $2, $3, $4, $5)',
              [wh.id, startX + col, 0, lvl, code]
            );
            creadas++;
          } catch (err) {
            // skip duplicates
          }
        }
      }
      
      console.log(`  ✓ ${creadas} ubicaciones creadas`);
      totalCreadas += creadas;
    }
    
    console.log(`\n✅ Total creadas: ${totalCreadas}`);
    console.log('Ejecutando asignación de stock...\n');
    
    // Run assignment
    const { execSync } = require('child_process');
    try {
      const output = execSync('node asignar_stock_simple.js', { encoding: 'utf8' });
      console.log(output);
    } catch (e) {
      console.log(e.stdout);
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

crearUbicaciones();
