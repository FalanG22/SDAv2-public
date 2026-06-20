const { query } = require('./server/dist/db');

async function crearUbicaciones() {
  try {
    console.log('=== CREANDO UBICACIONES FÍSICAS ===\n');
    
    // 1. Get WMS warehouses that need more locations
    const warehouses = await query(`
      SELECT id, name, type
      FROM warehouses
      WHERE uses_wms = TRUE
      ORDER BY name
    `);
    
    console.log('Almacenes con WMS:');
    warehouses.rows.forEach(w => console.log(`  - ${w.name} (${w.type})`));
    console.log('');
    
    let totalCreadas = 0;
    
    for (const wh of warehouses.rows) {
      console.log(`Creando ubicaciones en: ${wh.name}...`);
      
      // Get existing max coordinates
      const maxCoords = await query(`
        SELECT 
          COALESCE(MAX(x_coord), -1) as max_x,
          COALESCE(MAX(y_coord), -1) as max_y,
          COALESCE(MAX(z_coord), -1) as max_z
        FROM warehouse_locations
        WHERE warehouse_id = $1
      `, [wh.id]);
      
      const maxX = maxCoords.rows[0].max_x;
      const maxY = maxCoords.rows[0].max_y;
      const maxZ = maxCoords.rows[0].max_z;
      
      // Create 5 new locations per warehouse
      let creadas = 0;
      for (let i = 0; i < 5; i++) {
        const x = maxX + 1 + Math.floor(i / 5);
        const y = (maxY + 1 + i) % 26; // Wrap around A-Z
        const z = (maxZ + 1 + Math.floor(i / 5)) % 5;
        
        const code = `P${String.fromCharCode(65 + y)}-C${x + 1}-L${z + 1}`;
        
        try {
          await query(`
            INSERT INTO warehouse_locations (warehouse_id, x_coord, y_coord, z_coord, code, is_empty)
            VALUES ($1, $2, $3, $4, $5, TRUE)
          `, [wh.id, x, y, z, code]);
          creadas++;
        } catch (err) {
          // Skip duplicates
        }
      }
      
      console.log(`  ✓ ${creadas} ubicaciones creadas`);
      totalCreadas += creadas;
    }
    
    console.log(`\n✅ Total ubicaciones creadas: ${totalCreadas}`);
    console.log('Ahora puedes asignar stock con: node asignar_stock_simple.js\n');
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

crearUbicaciones();
