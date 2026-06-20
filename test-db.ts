import { pool } from './server/src/db';
async function run() {
  const res = await pool.query("SELECT * FROM cuentas_corrientes WHERE entidad_tipo = 'PROVEEDOR' ORDER BY id DESC LIMIT 20");
  console.log(res.rows);
  process.exit(0);
}
run();