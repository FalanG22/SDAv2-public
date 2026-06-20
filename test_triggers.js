const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config({ path: './server/.env' });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  const res = await pool.query(`
    SELECT event_object_table AS table_name, trigger_name 
    FROM information_schema.triggers;
  `);
  console.log(res.rows);
  process.exit(0);
}
run();
