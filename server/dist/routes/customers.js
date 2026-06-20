"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// GET all customers
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { page = '1', limit = '50', q } = req.query;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const offset = (pageNum - 1) * limitNum;
    try {
        let baseCondition = 'empresa_id = $1';
        let params = [empresaId];
        let paramIdx = 2;
        if (q && q.trim()) {
            baseCondition += ` AND (name ILIKE $${paramIdx} OR taxid ILIKE $${paramIdx} OR email ILIKE $${paramIdx})`;
            params.push(`%${q.trim()}%`);
            paramIdx++;
        }
        const countRes = yield (0, db_1.query)(`SELECT COUNT(*) as total FROM customers WHERE ${baseCondition}`, params);
        const total = parseInt(countRes.rows[0].total, 10);
        const result = yield (0, db_1.query)(`SELECT c.*,
                    (
                       SELECT COALESCE(SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE -monto END), 0)
                       FROM cuentas_corrientes
                       WHERE entidad_tipo = 'CLIENTE' AND entidad_id = c.id AND empresa_id = $1
                    ) as saldo_adeudado
             FROM customers c WHERE ${baseCondition.replace('empresa_id = $1', 'c.empresa_id = $1').replace('name', 'c.name').replace('taxid', 'c.taxid').replace('email', 'c.email')} ORDER BY c.name LIMIT $${paramIdx++} OFFSET $${paramIdx++}`, [...params, limitNum, offset]);
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// SEARCH customers
router.get('/search', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { q } = req.query;
    if (!q || q.trim().length < 1)
        return res.json([]);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM customers WHERE empresa_id = $1 AND (name ILIKE $2 OR taxid ILIKE $2 OR email ILIKE $2) LIMIT 15', [empresaId, `%${q.trim()}%`]);
        res.json(result.rows);
    }
    catch (err) {
        res.status(500).json({ error: 'Database error', details: err.message });
    }
}));
// CREATE customer
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    console.log('--- CUSTOMER POST ARRIVED ---');
    console.log('Req Body:', JSON.stringify(req.body));
    const empresaId = getEmpresaId(req);
    const { name, taxid, email, phone, address, house_number, legalname, ivacondition, city, state, zip_code, notes, latitud, longitud } = req.body;
    console.log('EmpresaId:', empresaId, 'TaxID:', taxid);
    // Simplest possible duplicate check
    if (taxid) {
        try {
            const check = yield (0, db_1.query)('SELECT * FROM customers WHERE taxid = $1 AND empresa_id = $2', [taxid.toString().trim(), empresaId]);
            if (check.rowCount && check.rowCount > 0) {
                return res.status(409).json({
                    error: `El DNI ${taxid} ya existe a nombre de "${check.rows[0].name}"`,
                    existingCustomer: check.rows[0],
                    code: 'DUPLICATE_TAXID'
                });
            }
        }
        catch (e) { /* ignore pre-check errors and proceed to insert */ }
    }
    try {
        const result = yield (0, db_1.query)('INSERT INTO customers (empresa_id, name, taxid, email, phone, address, legalname, ivacondition, city, state, zip_code, notes, latitud, longitud, house_number) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *', [empresaId, name, taxid ? taxid.toString().trim() : null, email, phone, address, legalname, ivacondition, city, state, zip_code, notes, latitud || null, longitud || null, house_number || null]);
        res.status(201).json(result.rows[0]);
    }
    catch (err) {
        if (err.code === '23505') {
            // Second chance if pre-check missed it
            const check = yield (0, db_1.query)('SELECT * FROM customers WHERE taxid = $1 AND empresa_id = $2', [taxid.toString().trim(), empresaId]);
            if (check.rowCount && check.rowCount > 0) {
                return res.status(409).json({
                    error: `El DNI ${taxid} ya existe a nombre de "${check.rows[0].name}"`,
                    existingCustomer: check.rows[0],
                    code: 'DUPLICATE_TAXID'
                });
            }
        }
        console.error('Customer POST error:', err);
        res.status(500).json({ error: err.message || 'Internal Server Error' });
    }
}));
// UPDATE customer
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, taxid, email, phone, address, house_number, legalname, ivacondition, city, state, zip_code, notes, latitud, longitud } = req.body;
    try {
        const result = yield (0, db_1.query)(`UPDATE customers SET 
                name = $1, taxid = $2, email = $3, phone = $4, 
                address = $5, legalname = $6, ivacondition = $7,
                city = $8, state = $9, zip_code = $10, notes = $11,
                latitud = $14, longitud = $15, house_number = $16
             WHERE id = $12 AND empresa_id = $13 RETURNING *`, [name, taxid ? taxid.toString().trim() : null, email, phone, address, legalname, ivacondition, city, state, zip_code, notes, id, empresaId, latitud || null, longitud || null, house_number || null]);
        res.json(result.rows[0]);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
// GET Customer current account history
router.get('/:id/cuenta-corriente', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const ccResult = yield (0, db_1.query)(`
            SELECT id, tipo, monto, concepto, created_at, sale_id, movimiento_id
            FROM cuentas_corrientes
            WHERE entidad_tipo = 'CLIENTE' AND entidad_id = $1 AND empresa_id = $2
            ORDER BY created_at DESC
        `, [id, empresaId]);
        const saldoResult = yield (0, db_1.query)(`
            SELECT COALESCE(SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE -monto END), 0) as saldo
            FROM cuentas_corrientes
            WHERE entidad_tipo = 'CLIENTE' AND entidad_id = $1 AND empresa_id = $2
        `, [id, empresaId]);
        res.json({
            saldo: saldoResult.rows[0].saldo,
            movimientos: ccResult.rows
        });
    }
    catch (err) {
        console.error('GET customer CC error:', err);
        res.status(500).json({ error: err.message });
    }
}));
// POST Pay Customer Debt
router.post('/:id/pay', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { cajaId, amount, paymentMethod, notes } = req.body;
    if (!cajaId || !amount) {
        return res.status(400).json({ error: 'Faltan parámetros obligatorios (Caja y Monto).' });
    }
    const pool = require('../db').default;
    const client = yield pool.connect();
    try {
        yield client.query('BEGIN');
        // Check if customer exists
        const custRes = yield client.query('SELECT * FROM customers WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (custRes.rowCount === 0)
            throw new Error('Cliente no encontrado');
        const customer = custRes.rows[0];
        const userId = ((_a = req.user) === null || _a === void 0 ? void 0 : _a.id) || 1;
        const userRes = yield client.query('SELECT pointsofsale_id FROM users WHERE id = $1', [userId]);
        const ptoVentaId = ((_b = userRes.rows[0]) === null || _b === void 0 ? void 0 : _b.pointsofsale_id) || null;
        // 1. Insert Ingreso in Movimientos (Ledger)
        const movRes = yield client.query(`
            INSERT INTO movimientos (
                empresa_id, pointsofsale_id, tipo, caja_id, monto, concepto, metodo_pago,
                estado, user_id, created_at
            ) VALUES ($1, $2, 'INGRESO', $3, $4, $5, $6, 'CONFIRMADO', $7, NOW())
            RETURNING id
        `, [
            empresaId, ptoVentaId, cajaId, Number(amount),
            notes || `Cobro de deuda a Cliente ${customer.name}`,
            paymentMethod || 'EFECTIVO', userId
        ]);
        const movId = movRes.rows[0].id;
        // 2. Add to Caja
        yield client.query('UPDATE cajas SET saldo_actual = saldo_actual + $1 WHERE id = $2 AND empresa_id = $3', [Number(amount), cajaId, empresaId]);
        // 3. Register Abono in Cuentas Corrientes
        yield client.query(`
            INSERT INTO cuentas_corrientes (
                empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, movimiento_id
            ) VALUES ($1, 'CLIENTE', $2, 'ABONO', $3, $4, $5)
        `, [
            empresaId, id, Number(amount), `Cobro de Saldo deudor`, movId
        ]);
        yield client.query('COMMIT');
        res.json({ message: 'Cobro registrado con éxito' });
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error('[PAY CUSTOMER ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al procesar pago' });
    }
    finally {
        client.release();
    }
}));
exports.default = router;
