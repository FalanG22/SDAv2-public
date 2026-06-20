const { query } = require('./server/dist/db');

async function checkArticles() {
  try {
    const result = await query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'articles' 
      ORDER BY ordinal_position
    `);
    console.log('Articles table columns:');
    console.log(JSON.stringify(result.rows, null, 2));
    
    // Also check if get_warehouse_for_product function exists
    const funcResult = await query(`
      SELECT proname, pg_get_function_arguments(p.oid) as args
      FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE proname = 'get_warehouse_for_product'
    `);
    console.log('\nget_warehouse_for_product function:');
    console.log(JSON.stringify(funcResult.rows, null, 2));
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkArticles();
