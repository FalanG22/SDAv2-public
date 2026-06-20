import { query } from './server/src/db';
(async () => {
    const res = await query('SELECT id, username, role, empresa_id FROM users LIMIT 5');
    console.log(res.rows);
    process.exit();
})();
