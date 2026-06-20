import pool from './db';

async function migrate() {
    try {
        console.log('Adding columns to logistics_vehicles...');
        await pool.query('ALTER TABLE logistics_vehicles ADD COLUMN IF NOT EXISTS trailer VARCHAR(100)');
        await pool.query('ALTER TABLE logistics_vehicles ADD COLUMN IF NOT EXISTS trailer_plate VARCHAR(50)');
        console.log('Migration successful');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

migrate();
