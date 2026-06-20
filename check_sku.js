const { query } = require('./server/dist/db');

async function checkSKU() {
  try {
    const sku = 'BZO01-FLU-NS';
    console.log(`Buscando SKU: ${sku}\n`);
    
    // 1. Get variant info and legacy stock
    const variantResult = await query(`
      SELECT 
        v.id as variant_id, 
        v.barcode, 
        a.name as article_name, 
        v.stockquantity as legacy_stock,
        a.type as article_type
      FROM variants v 
      JOIN articles a ON v.articleid = a.id 
      WHERE v.barcode = $1
    `, [sku]);
    
    if (variantResult.rows.length === 0) {
      console.log('SKU no encontrado');
      process.exit(0);
    }
    
    const variant = variantResult.rows[0];
    console.log('=== INFORMACIÓN DEL PRODUCTO ===');
    console.log(`ID Variante: ${variant.variant_id}`);
    console.log(`SKU: ${variant.sku}`);
    console.log(`Artículo: ${variant.article_name}`);
    console.log(`Tipo: ${variant.article_type}`);
    console.log(`Stock Legacy (variants.stockquantity): ${variant.legacy_stock}\n`);
    
    // 2. Get warehouse stock (stock_by_warehouse)
    const warehouseStock = await query(`
      SELECT 
        sbw.quantity,
        w.name as warehouse_name,
        w.uses_wms,
        w.type as warehouse_type
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      WHERE sbw.variant_id = $1 AND sbw.empresa_id = $2
    `, [variant.variant_id, 1]);
    
    console.log('=== STOCK POR ALMACÉN ===');
    if (warehouseStock.rows.length === 0) {
      console.log('No hay stock registrado en stock_by_warehouse');
    } else {
      warehouseStock.rows.forEach(row => {
        console.log(`Almacén: ${row.warehouse_name} (${row.warehouse_type})`);
        console.log(`  Usa WMS: ${row.uses_wms ? 'SÍ' : 'NO'}`);
        console.log(`  Cantidad: ${row.quantity}`);
      });
    }
    
    // 3. Get physical locations (WMS) - stock_by_location
    const locationStock = await query(`
      SELECT 
        sbl.quantity,
        wl.code as location_code,
        wl.x_coord,
        wl.y_coord,
        wl.z_coord,
        w.name as warehouse_name
      FROM stock_by_location sbl
      JOIN warehouse_locations wl ON sbl.location_id = wl.id
      JOIN warehouses w ON wl.warehouse_id = w.id
      WHERE sbl.variant_id = $1 AND sbl.empresa_id = $2
      ORDER BY wl.x_coord, wl.y_coord, wl.z_coord
    `, [variant.variant_id, 1]);
    
    console.log('\n=== UBICACIONES FÍSICAS (WMS) ===');
    if (locationStock.rows.length === 0) {
      console.log('No hay ubicaciones físicas registradas en WMS');
    } else {
      locationStock.rows.forEach(row => {
        // Translate coordinates to human-readable format
        const pasillo = String.fromCharCode(65 + row.y_coord); // A, B, C...
        const columna = row.x_coord + 1; // X is 0-based, show as 1-based
        const nivel = row.z_coord;
        console.log(`Almacén: ${row.warehouse_name}`);
        console.log(`  Ubicación: ${row.location_code}`);
        console.log(`  Pasillo: ${pasillo}, Columna: ${columna}, Nivel: ${nivel}`);
        console.log(`  Cantidad: ${row.quantity}\n`);
      });
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkSKU();
