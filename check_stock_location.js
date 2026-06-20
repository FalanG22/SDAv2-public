const { query } = require('./server/dist/db');

async function checkTable() {
  try {
    const result = await query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'stock_by_location' 
      ORDER BY ordinal_position
    `);
    console.log('stock_by_location columns:');
    console.log(JSON.stringify(result.rows, null, 2));
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkTable();
