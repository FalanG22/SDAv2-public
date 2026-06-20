import { query } from '../src/db';
async function run() {
    try {
        const res = await query("SELECT column_name FROM information_schema.columns WHERE table_name = 'variants'");
        console.log('Columns in variants:', res.rows.map((c: any) => c.column_name));
    } catch (e) {
        console.error(e);
    }
}
run();
