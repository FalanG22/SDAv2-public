const { Pool } = require('pg');
const pool = new Pool({ host: 'localhost', port: 5433, user: 'lsplacona', password: 'b1618Awj', database: 'tallecolor' });
(async () => {
  const client = await pool.connect();
  try {
    const cols = await client.query(
      'SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position',
      ['label_print_history']
    );
    console.log('=== label_print_history columns ===');
    console.log(JSON.stringify(cols.rows, null, 2));

    const types = await client.query('SELECT DISTINCT source_type FROM label_print_history LIMIT 20');
    console.log('\n=== source_type values ===');
    console.log(JSON.stringify(types.rows, null, 2));

    const sample = await client.query('SELECT * FROM label_print_history LIMIT 3');
    console.log('\n=== Sample rows ===');
    console.log(JSON.stringify(sample.rows, null, 2));

    const tables = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND (table_name ILIKE '%scan%' OR table_name ILIKE '%serial%' OR table_name ILIKE '%trace%')"
    );
    console.log('\n=== Scan/serial/trace tables ===');
    console.log(JSON.stringify(tables.rows, null, 2));

    // Check stock table(s)
    const stockTables = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('stock', 'stock_by_warehouse', 'stock_by_location') ORDER BY table_name"
    );
    console.log('\n=== Stock tables ===');
    console.log(JSON.stringify(stockTables.rows, null, 2));

    const stockCols = await client.query(
      "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'stock' ORDER BY ordinal_position"
    );
    console.log('\n=== stock columns ===');
    console.log(JSON.stringify(stockCols.rows, null, 2));

    // Check for serial_number in any table
    const serialCols = await client.query(
      "SELECT table_name, column_name FROM information_schema.columns WHERE column_name ILIKE '%serial%' ORDER BY table_name, column_name"
    );
    console.log('\n=== All serial_number columns ===');
    console.log(JSON.stringify(serialCols.rows, null, 2));

    // Check label_print_history: what references serial_number?
    const lphCount = await client.query('SELECT COUNT(*) FROM label_print_history');
    console.log('\n=== label_print_history row count ===');
    console.log(lphCount.rows[0]);

  } finally { client.release(); pool.end(); }
})();
