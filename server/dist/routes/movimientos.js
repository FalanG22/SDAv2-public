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
const permissionMiddleware_1 = require("../middleware/permissionMiddleware");
const router = (0, express_1.Router)();
// GET /movimientos - List all movements with filters (PAGINATED)
router.get('/', (0, permissionMiddleware_1.checkPermission)('cashflow'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const empresaId = req.empresaId || req.query.empresa_id;
        const { tipo, fechaDesde, fechaHasta, metodo_pago, estado, categoria_id, caja_id, page = 1, limit = 50, q = '' } = req.query;
        const offset = (Number(page) - 1) * Number(limit);
        const searchQuery = `%${q.trim()}%`;
        let baseSql = `
            FROM movimientos m
            LEFT JOIN centros_costo c ON m.categoria_id = c.id
            LEFT JOIN cajaS caja ON m.caja_id = caja.id
            LEFT JOIN cajaS caja_dest ON m.caja_destino_id = caja_dest.id
            LEFT JOIN users u ON m.user_id = u.id
            LEFT JOIN providers p ON m.provider_id = p.id
            WHERE m.empresa_id = $1
        `;
        const params = [empresaId];
        let paramIndex = 2;
        if (tipo) {
            baseSql += ` AND m.tipo = $${paramIndex++}`;
            params.push(tipo);
        }
        if (categoria_id) {
            baseSql += ` AND m.categoria_id = $${paramIndex++}`;
            params.push(categoria_id);
        }
        if (caja_id) {
            baseSql += ` AND m.caja_id = $${paramIndex++}`;
            params.push(caja_id);
        }
        if (metodo_pago) {
            baseSql += ` AND m.metodo_pago = $${paramIndex++}`;
            params.push(metodo_pago);
        }
        if (estado) {
            baseSql += ` AND m.estado = $${paramIndex++}`;
            params.push(estado);
        }
        if (fechaDesde) {
            baseSql += ` AND m.created_at >= $${paramIndex++}`;
            params.push(fechaDesde);
        }
        if (fechaHasta) {
            baseSql += ` AND m.created_at <= $${paramIndex++}`;
            params.push(fechaHasta);
        }
        if (q) {
            baseSql += ` AND (m.concepto ILIKE $${paramIndex++} OR m.referencia ILIKE $${paramIndex - 1})`;
            params.push(searchQuery);
        }
        // COUNT TOTAL
        const countResult = yield (0, db_1.query)(`SELECT COUNT(*) ${baseSql}`, params);
        const total = parseInt(countResult.rows[0].count);
        // DATA QUERY
        const dataSql = `
            SELECT 
                m.*,
                c.nombre as categoria_nombre,
                c.tipo as categoria_tipo,
                caja.nombre as caja_nombre,
                caja_dest.nombre as caja_destino_nombre,
                u.username as usuario_nombre,
                p.name as provider_nombre
            ${baseSql}
            ORDER BY m.created_at DESC 
            LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;
        const result = yield (0, db_1.query)(dataSql, [...params, limit, offset]);
        // Get totals
        let totalSql = `
            SELECT 
                tipo,
                SUM(monto) as total
            FROM movimientos 
            WHERE empresa_id = $1 AND estado = 'CONFIRMADO'
        `;
        const totalParams = [empresaId];
        if (fechaDesde) {
            totalSql += ` AND created_at >= $2`;
            totalParams.push(fechaDesde);
        }
        totalSql += ` GROUP BY tipo`;
        const totalResult = yield (0, db_1.query)(totalSql, totalParams);
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            },
            totales: totalResult.rows
        });
    }
    catch (err) {
        console.error('GET MOVIMIENTOS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET /movimientos/summary - Dashboard summary
router.get('/summary', (0, permissionMiddleware_1.checkPermission)('cashflow'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const empresaId = req.empresaId || req.query.empresa_id;
        const { fechaDesde, fechaHasta } = req.query;
        let whereFecha = '';
        const params = [empresaId];
        if (fechaDesde) {
            whereFecha += ` AND created_at >= $2`;
            params.push(fechaDesde);
        }
        if (fechaHasta) {
            whereFecha += ` AND created_at <= $3`;
            params.push(fechaHasta);
        }
        const sql = `
            SELECT 
                tipo,
                metodo_pago,
                COUNT(*) as cantidad,
                SUM(monto) as total
            FROM movimientos 
            WHERE empresa_id = $1 AND estado = 'CONFIRMADO' ${whereFecha}
            GROUP BY tipo, metodo_pago
            ORDER BY tipo
        `;
        const result = yield (0, db_1.query)(sql, params);
        // Calculate balance
        const ventas = result.rows.filter(r => r.tipo === 'VENTA' || r.tipo === 'INGRESO').reduce((sum, r) => sum + parseFloat(r.total || 0), 0);
        const gastos = result.rows.filter(r => r.tipo === 'GASTO' || r.tipo === 'EGRESO').reduce((sum, r) => sum + parseFloat(r.total || 0), 0);
        const transferencias = result.rows.filter(r => r.tipo === 'TRANSFERENCIA').reduce((sum, r) => sum + parseFloat(r.total || 0), 0);
        res.json({
            detalle: result.rows,
            balance: {
                ventas,
                gastos,
                transferencias,
                resultado: ventas - gastos
            }
        });
    }
    catch (err) {
        console.error('GET SUMMARY ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET /movimientos/cajas - Get cajas for empresa
router.get('/cajas', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const empresaId = req.empresaId || req.query.empresa_id;
        const user = req.user;
        const settingsRes = yield (0, db_1.query)("SELECT valor FROM company_settings WHERE empresa_id = $1 AND clave = 'strict_cash_flow'", [empresaId]);
        const isStrict = ((_a = settingsRes.rows[0]) === null || _a === void 0 ? void 0 : _a.valor) === 'true';
        const result = yield (0, db_1.query)('SELECT * FROM cajas WHERE empresa_id = $1 AND is_active = true ORDER BY nombre', [empresaId]);
        const cajas = result.rows.map(c => {
            if (isStrict && (user === null || user === void 0 ? void 0 : user.role) !== 'SUPERADMIN' && (user === null || user === void 0 ? void 0 : user.role) !== 'Admin') {
                return Object.assign(Object.assign({}, c), { saldo_actual: null }); // Ocultar saldo en modo estricto
            }
            return c;
        });
        res.json(cajas);
    }
    catch (err) {
        console.error('GET CAJAS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET /movimientos/categorias - Get centros de costo
router.get('/categorias', (0, permissionMiddleware_1.checkPermission)('cashflow'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const empresaId = req.empresaId || req.query.empresa_id;
        const { tipo } = req.query;
        let sql = 'SELECT * FROM centros_costo WHERE empresa_id = $1 AND is_active = true';
        const params = [empresaId];
        if (tipo) {
            sql += ' AND tipo = $2';
            params.push(tipo);
        }
        sql += ' ORDER BY nombre';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (err) {
        console.error('GET CATEGORIAS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// POST /movimientos - Create movement
router.post('/', (0, permissionMiddleware_1.checkPermission)('cashflow'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const empresaId = req.empresaId || req.body.empresa_id;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
        const { tipo, categoria_id, caja_id, caja_destino_id, monto, concepto, metodo_pago, referencia, estado, sale_id, provider_id, 
        // AFIP data
        afip_cae, afip_cae_vto, afip_ptovta, afip_cbte_tipo, doc_tipo, doc_nro } = req.body;
        const result = yield (0, db_1.query)(`INSERT INTO movimientos (
                empresa_id, tipo, categoria_id, caja_id, caja_destino_id,
                monto, concepto, metodo_pago, referencia,
                estado, sale_id, provider_id, user_id,
                afip_cae, afip_cae_vto, afip_ptovta, afip_cbte_tipo, doc_tipo, doc_nro
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
            RETURNING *`, [
            empresaId, tipo, categoria_id, caja_id, caja_destino_id,
            monto, concepto, metodo_pago, referencia,
            estado || 'CONFIRMADO', sale_id, provider_id, userId,
            afip_cae, afip_cae_vto, afip_ptovta, afip_cbte_tipo, doc_tipo, doc_nro
        ]);
        // Update caja saldo if needed
        if (caja_id && estado !== 'ANULADO') {
            const montoChange = tipo === 'VENTA' ? monto : (tipo === 'GASTO' ? -monto : 0);
            if (montoChange !== 0) {
                yield (0, db_1.query)('UPDATE cajaS SET saldo_actual = saldo_actual + $1 WHERE id = $2', [montoChange, caja_id]);
            }
        }
        res.status(201).json(result.rows[0]);
    }
    catch (err) {
        console.error('CREATE MOVIMIENTO ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// PATCH /movimientos/:id - Update movement (e.g., cancel)
router.patch('/:id', (0, permissionMiddleware_1.checkPermission)('cashflow'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const empresaId = req.empresaId || req.body.empresa_id;
        const { estado } = req.body;
        // Get current movement
        const current = yield (0, db_1.query)('SELECT * FROM movimientos WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (current.rows.length === 0) {
            return res.status(404).json({ error: 'Movimiento no encontrado' });
        }
        const mov = current.rows[0];
        // If canceling, revert caja saldo
        if (estado === 'ANULADO' && mov.estado !== 'ANULADO') {
            const montoChange = mov.tipo === 'VENTA' ? -mov.monto : (mov.tipo === 'GASTO' ? mov.monto : 0);
            if (montoChange !== 0 && mov.caja_id) {
                yield (0, db_1.query)('UPDATE cajaS SET saldo_actual = saldo_actual + $1 WHERE id = $2', [montoChange, mov.caja_id]);
            }
        }
        const result = yield (0, db_1.query)('UPDATE movimientos SET estado = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND empresa_id = $3 RETURNING *', [estado, id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error('UPDATE MOVIMIENTO ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
exports.default = router;
