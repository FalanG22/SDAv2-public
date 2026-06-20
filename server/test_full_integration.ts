import pool from './src/db';

(async () => {
    const empresaId = 1;
    const client = await pool.connect();
    
    try {
        console.log('--- Starting Integration Test: Purchase -> Sale -> CC Payment ---');
        await client.query('BEGIN');

        // Create a DailyCash session first (needed for Sales)
        const dcRes = await client.query('INSERT INTO DailyCash (empresa_id, userid, openingbalance, openedat) VALUES ($1, 1, 0, NOW()) RETURNING id', [empresaId]);
        const dailyCashId = dcRes.rows[0].id;
        console.log(`DailyCash session created: ${dailyCashId}`);

        // 1. Create a Provider
        const provRes = await client.query('INSERT INTO providers (empresa_id, name, taxid) VALUES ($1, $2, $3) RETURNING id', [empresaId, 'Proveedor Test', '20123456789']);
        const providerId = provRes.rows[0].id;
        console.log(`Provider created: ${providerId}`);

        // 2. Create a Purchase Order
        const poRes = await client.query('INSERT INTO purchase_orders (empresa_id, providerid, ordernumber, docdate, total_final, status) VALUES ($1, $2, $3, NOW(), $4, $5) RETURNING id', [empresaId, providerId, 'OC-TEST-003', 100, 'Pending']);
        const poId = poRes.rows[0].id;
        console.log(`PO created: ${poId}`);

        // 3. Create a Customer
        const custRes = await client.query('INSERT INTO customers (empresa_id, name, taxid) VALUES ($1, $2, $3) RETURNING id', [empresaId, 'Cliente Test', '30999999999']);
        const customerId = custRes.rows[0].id;
        console.log(`Customer created: ${customerId}`);

        // 4. Create a Sale (Debt)
        const saleRes = await client.query(`INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, SubTotal, Total, Status, IVA, DailyCashID) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ID`, [empresaId, 'Receipt', 'REC-TEST-003', customerId, 100, 100, 'Completed', 0, dailyCashId]);
        const saleId = saleRes.rows[0].id;
        await client.query('INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id) VALUES ($1, $2, $3, $4, $5, $6, $7)', [empresaId, 'CLIENTE', customerId, 'CARGO', 100, 'Venta Test', saleId]);
        console.log(`Sale created: ${saleId}, Debt recorded.`);

        // 5. Pay Customer Debt
        // Creating caja with 'nombre'
        const cajaRes = await client.query('INSERT INTO cajas (empresa_id, nombre, saldo_actual) VALUES ($1, $2, $3) RETURNING id', [empresaId, 'Caja Test', 0]);
        const cajaId = cajaRes.rows[0].id;
        await client.query('INSERT INTO movimientos (empresa_id, tipo, caja_id, monto, concepto, estado, sale_id) VALUES ($1, $2, $3, $4, $5, $6, $7)', [empresaId, 'INGRESO', cajaId, 100, 'Pago Test', 'CONFIRMADO', saleId]);
        await client.query('UPDATE cajas SET saldo_actual = saldo_actual + 100 WHERE id = $1', [cajaId]);
        await client.query('INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id) VALUES ($1, $2, $3, $4, $5, $6, $7)', [empresaId, 'CLIENTE', customerId, 'ABONO', 100, 'Pago Test', saleId]);
        console.log('Debt paid.');

        await client.query('COMMIT');
        console.log('Integration Test: SUCCESS.');
    } catch (e) {
        await client.query('ROLLBACK');
        console.error('Integration Test: FAILED.', e);
    } finally {
        client.release();
        await pool.end();
        process.exit();
    }
})();
