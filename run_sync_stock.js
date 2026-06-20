const fs = require('fs');
const { query } = require('./server/dist/db');

async function runSyncStock() {
  try {
    console.log('Leyendo sync_stock.sql...');
    const sql = fs.readFileSync('./sync_stock.sql', 'utf8');
    
    console.log('Ejecutando script SQL...');
    await query(sql);
    
    console.log('Verificando resultados...');
    const result = await query(`
      SELECT 
          w.name as warehouse_name,
          COUNT(*) as items_synced,
          SUM(sbw.quantity) as total_quantity
      FROM stock_by_warehouse sbw
      JOIN warehouses w ON sbw.warehouse_id = w.id
      GROUP BY w.name
      ORDER BY w.name
    `);
    
    console.log('Resultados:', JSON.stringify(result.rows, null, 2));
    console.log('Sincronización completada!');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

runSyncStock();
