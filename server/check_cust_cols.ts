import { query } from './src/db';

async function checkColumns() {
    try {
        const res = await query("SELECT column_name FROM information_schema.columns WHERE table_name = 'customers'");
        console.log('Columns in customers:', res.rows.map((r: any) => r.column_name).join(', '));
    } catch (err) {
        console.error(err);
    }
}

checkColumns();
