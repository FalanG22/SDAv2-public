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
      
      // Get current max coordinates
      const maxRes = await query(`
        SELECT 
          COALESCE(MAX(x_coord), -1) as max_x,
          COALESCE(MAX(y_coord), -1) as max_y
        FROM warehouse_locations
        WHERE warehouse_id = $1
      `, [wh.id]);
      
      let startX = maxRes.rows[0].max_x + 1;
      let startY = maxRes.rows[0].max_y + 1;
      
      // Create 10 locations: 2 levels (0,1) x 5 columns x 1 aisle
      let creadas = 0;
      for (let z = 0; z < 2; z++) { // levels
        for (let x = 0; x < 5; x++) { // columns
          const y = 0; // aisle A
          const code = `P${String.fromCharCode(65 + y)}-C${startX + x + 1}-L${z + 1}`;
          
          try {
            await query(
              'INSERT INTO warehouse_locations (warehouse_id, x_coord, y_coord, z_coord, code) VALUES ($1, $2, $3, $4, $5)',
              [wh.id, startX + x, y, z, code]
            );
            creadas++;
          } catch (err) {
            // skip duplicates
          }
        }
      }
      
      console.log(`  ✓ ${creadas} ubicaciones creadas\n`);
      totalCreadas += creadas;
    }
    
    console.log(`✅ Total creadas: ${totalCreadas}\n`);
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

crearUbicaciones();
