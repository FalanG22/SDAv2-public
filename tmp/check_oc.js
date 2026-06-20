const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config({ path: './server/.env' });

const pool = new Pool({
    user: process.env.DB_USER || 'lsplacona',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'tallecolor',
    password: process.env.DB_PASSWORD || 'b1618Awj',
    port: parseInt(process.env.DB_PORT || '5433'),
});

async function run() {
    try {
        const po = await pool.query('SELECT id, ordernumber, providerid, status, empresa_id FROM purchase_orders');
        console.log('--- PURCHASE ORDERS ---');
        console.table(po.rows);

        const providers = await pool.query('SELECT id, name FROM providers');
        console.log('--- PROVIDERS ---');
        console.table(providers.rows);

        const items = await pool.query('SELECT count(*) as count, poid FROM purchase_order_items GROUP BY poid');
        console.log('--- ITEMS COUNT BY PO ---');
        console.table(items.rows);

    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}
run();
