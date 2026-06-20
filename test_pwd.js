const bcrypt = require('bcryptjs');
async function test() {
    // You typed something as password, let's verify if the hash matches "1234" or whatever.
    // Wait, let's just force the password to be '1234' for pablo.
    const hash = await bcrypt.hash('1234', 10);
    const { Client } = require('pg');
    const client = new Client({ user: 'lsplacona', host: 'localhost', database: 'tallecolor', password: 'b1618Awj', port: 5433 });
    await client.connect();
    await client.query('UPDATE logistics_drivers SET password = $1 WHERE username = $2', [hash, 'pablo']);
    await client.end();
    console.log('Password reset to 1234 for pablo');
}
test();
