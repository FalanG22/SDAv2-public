const { query } = require('./server/src/db');

async function runMigration() {
  try {
    console.log('Running migration to add warehouse_id to purchases...');
    await query(`ALTER TABLE purchases ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;`);
    console.log('Migration completed successfully!');
    
    // Verify
    const result = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'purchases' AND column_name = 'warehouse_id';`);
    console.log('Verification:', result.rows);
  } catch (err) {
    console.error('Migration error:', err.message);
  } finally {
    process.exit(0);
  }
}

runMigration();
