const { query } = require('./server/dist/db');

async function generarUbicaciones() {
  try {
    console.log('=== GENERANDO UBICACIONES CORRECTAMENTE ===\n');
    
    const warehouses = await query(`
      SELECT id, name FROM warehouses
      WHERE uses_wms = TRUE
      ORDER BY name
    `);
    
    let totalCreadas = 0;
    
    for (const wh of warehouses.rows) {
      console.log(`Almacén: ${wh.name}...`);
      
      // Get max x_coord
      const maxRes = await query(`
        SELECT COALESCE(MAX(x_coord), -1) as max_x
        FROM warehouse_locations
        WHERE warehouse_id = $1
      `, [wh.id]);
      
      let startX = maxRes.rows[0].max_x + 1;
      let creadas = 0;
      
      // Create 10 locations: 5 columns x 2 levels
      for (let col = 0; col < 5; col++) {
        for (let lvl = 0; lvl < 2; lvl++) {
          const code = `P${String.fromCharCode(65)}-C${startX + col + 1}-L${lvl + 1}`;
          
          try {
            await query(
              'INSERT INTO warehouse_locations (empresa_id, warehouse_id, x_coord, y_coord, z_coord, code, status) VALUES ($1, $2, $3, $4, $5, $6, $7)',
              [1, wh.id, startX + col, 0, lvl, code, 'active']
            );
            creadas++;
          } catch (err) {
            // skip
          }
        }
      }
      
      console.log(`  ✓ ${creadas} ubicaciones creadas`);
      totalCreadas += creadas;
    }
    
    console.log(`\n✅ Total: ${totalCreadas} ubicaciones creadas\n`);
    
    // Now assign stock
    console.log('Asignando stock...\n');
    const { execSync } = require('child_process');
    try {
      const output = execSync('node asignar_stock_simple.js', { encoding: 'utf8' });
      console.log(output);
    } catch (e) {
      if (e.stdout) console.log(e.stdout);
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

generarUbicaciones();
