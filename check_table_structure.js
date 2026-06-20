const { query } = require('./server/dist/db');

async function checkStructure() {
  try {
    // Check warehouse_locations table
    const columns = await query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'warehouse_locations' 
      ORDER BY ordinal_position
    `);
    console.log('warehouse_locations columns:');
    console.log(JSON.stringify(columns.rows, null, 2));
    
    // Check existing locations
    const locations = await query(`
      SELECT * FROM warehouse_locations LIMIT 3
    `);
    console.log('\nSample locations:');
    console.log(JSON.stringify(locations.rows, null, 2));
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkStructure();
