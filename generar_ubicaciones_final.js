const { query } = require('./server/dist/db');

async function generar() {
  try {
    console.log('=== GENERANDO UBICACIONES ===\n');
    
    const warehouses = await query(`SELECT id, name FROM warehouses WHERE uses_wms = TRUE`);
    
    for (const wh of warehouses.rows) {
      console.log(`Almacén: ${wh.name}`);
      
      // Get max x_coord
      const maxRes = await query(`SELECT COALESCE(MAX(x_coord), -1) as mx FROM warehouse_locations WHERE warehouse_id = $1`, [wh.id]);
      let startX = maxRes.rows[0].mx + 1;
      let creadas = 0;
      
      // Create 10 locations (5 columns x 2 levels)
      for (let col = 0; col < 5; col++) {
        for (let lvl = 0; lvl < 2; lvl++) {
          const code = `P${String.fromCharCode(65)}-C${startX + col + 1}-L${lvl + 1}`;
          
          try {
            await query(
              'INSERT INTO warehouse_locations (empresa_id, warehouse_id, x_coord, y_coord, z_coord, code, status) VALUES (1, $1, $2, 0, $3, $4, $5)',
              [wh.id, startX + col, lvl, code, 'active']
            );
            creadas++;
          } catch (e) {
            // skip duplicate
          }
        }
      }
      
      console.log(`  ✓ ${creadas} ubicaciones creadas`);
    }
    
    console.log('\n✅ Listo. Ejecutando asignación...\n');
    
    const { execSync } = require('child_process');
    const out = execSync('node asignar_stock_simple.js', { encoding: 'utf8' });
    console.log(out);
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

generar();
