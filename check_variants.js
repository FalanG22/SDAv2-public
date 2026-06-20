const { query } = require('./server/dist/db');

async function checkVariants() {
  try {
    // Check variants table columns
    const columns = await query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'variants' 
      ORDER BY ordinal_position
    `);
    console.log('Variants table columns:');
    console.log(JSON.stringify(columns.rows, null, 2));
    
    // Get a sample variant to see the structure
    const sample = await query(`
      SELECT * FROM variants LIMIT 1
    `);
    console.log('\nSample variant:');
    console.log(JSON.stringify(sample.rows[0], null, 2));
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkVariants();
