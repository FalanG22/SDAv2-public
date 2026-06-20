const { query } = require('./src/db');
async function run() {
    try {
        const res = await query('SELECT * FROM users LIMIT 1');
        console.log(JSON.stringify(res.rows[0]));
    } catch (e) {
        console.error(e);
    }
}
run();
