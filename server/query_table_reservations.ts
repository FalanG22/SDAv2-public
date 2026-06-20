import { query } from './src/db';

async function logCols() {
    try {
        const res = await query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'stock_reservations'`);
        console.log(JSON.stringify(res.rows, null, 2));
    } catch(e) {
        console.error(e);
    }
}
logCols();
