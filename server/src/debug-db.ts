import { query } from './db';

const testInsert = async () => {
    try {
        const itemResult = await query(`
            SELECT stock_reserved FROM variants LIMIT 1
        `);
        console.log("Success select");
        process.exit(0);
    } catch (e: any) {
        console.error("Select Error:", e.stack);
        process.exit(1);
    }
};

testInsert();
