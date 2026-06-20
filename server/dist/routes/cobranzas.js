"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
const db_1 = __importStar(require("../db"));
const mailer_1 = require("../utils/mailer");
const cobranzaPdf_1 = require("../utils/cobranzaPdf");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// GET: Clientes con deuda y saldo
router.get('/deudores', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)(`
            SELECT c.id, c.name, c.taxid,
                   COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END), 0) as total_deuda,
                   COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END), 0) as total_pagado,
                   COALESCE((SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END) - SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END)), 0) as saldo
            FROM customers c
            LEFT JOIN cuentas_corrientes cc ON c.id = cc.entidad_id AND cc.entidad_tipo = 'CLIENTE'
            WHERE c.empresa_id = $1
            GROUP BY c.id, c.name, c.taxid
            ORDER BY saldo DESC, c.name ASC
        `, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
// GET: Facturas pendientes de un cliente
router.get('/facturas/:clienteId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { clienteId } = req.params;
    try {
        const cargosRes = yield (0, db_1.query)(`
            SELECT cc.id as cc_id, cc.created_at, cc.monto as total_factura, cc.concepto, cc.sale_id,
                   s.docnumber, s.date as docdate,
                   EXTRACT(DAY FROM (NOW() - s.date)) as antiguedad_dias,
                   COALESCE(ROUND((SELECT SUM(monto) FROM cuentas_corrientes ab WHERE ab.sale_id = cc.sale_id AND ab.tipo = 'ABONO' AND ab.entidad_tipo = 'CLIENTE' AND ab.empresa_id = $1), 2), 0) as monto_pagado_especifico
            FROM cuentas_corrientes cc
            LEFT JOIN sales s ON cc.sale_id = s.id
            WHERE cc.empresa_id = $1 AND cc.entidad_tipo = 'CLIENTE' AND cc.entidad_id = $2 AND cc.tipo = 'CARGO' AND cc.sale_id IS NOT NULL
            ORDER BY s.date ASC NULLS LAST
        `, [empresaId, clienteId]);
        const totPagosGen = yield (0, db_1.query)("SELECT COALESCE(ROUND(SUM(monto), 2), 0) as t FROM cuentas_corrientes WHERE empresa_id = $1 AND entidad_tipo = 'CLIENTE' AND entidad_id = $2 AND tipo = 'ABONO' AND sale_id IS NULL", [empresaId, clienteId]);
        const totCargosGen = yield (0, db_1.query)("SELECT COALESCE(ROUND(SUM(monto), 2), 0) as t FROM cuentas_corrientes WHERE empresa_id = $1 AND entidad_tipo = 'CLIENTE' AND entidad_id = $2 AND tipo = 'CARGO' AND sale_id IS NULL", [empresaId, clienteId]);
        let bolsaPagos = Math.round(Math.max(0, Number(totPagosGen.rows[0].t) - Number(totCargosGen.rows[0].t)) * 100) / 100;
        const facturasPendientes = [];
        for (const cargo of cargosRes.rows) {
            const montoCargo = Number(cargo.total_factura);
            const montoPagado = Number(cargo.monto_pagado_especifico);
            let saldoPendiente = Math.round((montoCargo - montoPagado) * 100) / 100;
            if (saldoPendiente <= 0)
                continue;
            let estado = montoPagado > 0 ? 'Parcial' : 'Pendiente';
            let monto_pagado_display = Math.round(montoPagado * 100) / 100;
            if (bolsaPagos >= saldoPendiente) {
                bolsaPagos = Math.round((bolsaPagos - saldoPendiente) * 100) / 100;
                monto_pagado_display += saldoPendiente;
                saldoPendiente = 0;
                estado = 'Cobrada';
                continue;
            }
            else if (bolsaPagos > 0) {
                monto_pagado_display += bolsaPagos;
                saldoPendiente = Math.round((saldoPendiente - bolsaPagos) * 100) / 100;
                estado = 'Parcial';
                bolsaPagos = 0;
            }
            facturasPendientes.push(Object.assign(Object.assign({}, cargo), { monto_pagado: Math.round(monto_pagado_display * 100) / 100, saldo_pendiente: saldoPendiente, estado }));
        }
        res.json({ facturas: facturasPendientes, saldo_a_favor: bolsaPagos });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
// GET: Cajas y bancos disponibles
router.get('/cajas', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)(`SELECT id, nombre, tipo, saldo_actual FROM cajas WHERE empresa_id = $1 AND is_active = true`, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
// POST: Registrar Cobro
router.post('/cobrar', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
    const { cliente_id, cliente_data, total_pagado, facturas_a_cancelar, pagos, anticipo } = req.body;
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        const totalAplicado = Math.round(facturas_a_cancelar.reduce((acc, f) => acc + Number(f.monto_aplicado), 0) * 100) / 100;
        const totalPagos = Math.round(Number(total_pagado) * 100) / 100;
        const saldoAFavorUsado = Math.round(Math.max(0, totalAplicado - totalPagos) * 100) / 100;
        const nuevoAnticipo = Math.round(Math.max(0, totalPagos - totalAplicado) * 100) / 100;
        if (saldoAFavorUsado > 0) {
            yield client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto)
                VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, 'Aplicación de Saldo a Favor a facturas')
            `, [empresaId, cliente_id, saldoAFavorUsado]);
        }
        if (nuevoAnticipo > 0) {
            yield client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto)
                VALUES ($1, 'CLIENTE', $2, 'ABONO', $3, 'Anticipo / Saldo a Favor')
            `, [empresaId, cliente_id, nuevoAnticipo]);
        }
        if (totalPagos > 0) {
            for (const pago of pagos) {
                yield client.query(`
                    INSERT INTO movimientos (empresa_id, tipo, caja_id, monto, concepto, metodo_pago, referencia, user_id, created_at)
                    VALUES ($1, 'INGRESO', $2, $3, $4, $5, $6, $7, NOW())
                `, [empresaId, pago.caja_id, pago.monto, `Cobranza a Cliente #${cliente_id}`, pago.metodo, pago.referencia || '', userId]);
                yield client.query(`UPDATE cajas SET saldo_actual = saldo_actual + $1 WHERE id = $2`, [pago.monto, pago.caja_id]);
            }
        }
        for (const f of facturas_a_cancelar) {
            const montoAplicado = Math.round(Number(f.monto_aplicado) * 100) / 100;
            if (f.sale_id && montoAplicado > 0) {
                yield client.query(`
                    INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                    VALUES ($1, 'CLIENTE', $2, 'ABONO', $3, $4, $5)
                `, [empresaId, cliente_id, montoAplicado, `Pago Aplicado a ${f.docnumber || 'Factura'}`, f.sale_id]);
                const isTotal = Math.round(Number(f.saldo_pendiente_restante || 0) * 100) / 100 <= 0;
                yield client.query(`UPDATE sales SET status = $1 WHERE id = $2 AND status != 'Cancelada'`, [isTotal ? 'Cobrada' : 'Parcial', f.sale_id]);
            }
        }
        // 4. Generar numero de recibo y guardar el historico
        const rcRes = yield client.query(`SELECT receipt_number FROM receipts WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1`, [empresaId]);
        let nextNum = 1;
        if ((rcRes.rowCount || 0) > 0 && rcRes.rows[0].receipt_number) {
            const lastNumStr = rcRes.rows[0].receipt_number.replace('RC-', '');
            const lastNum = parseInt(lastNumStr, 10);
            if (!isNaN(lastNum))
                nextNum = lastNum + 1;
        }
        const receiptNumber = `RC-${String(nextNum).padStart(8, '0')}`;
        const totalDocumento = Number(total_pagado) > 0 ? Number(total_pagado) : facturas_a_cancelar.reduce((a, f) => a + Number(f.monto_aplicado), 0);
        const receiptData = {
            id: 0,
            receipt_number: receiptNumber,
            cliente: cliente_data || { id: cliente_id, name: 'Cliente' },
            facturas: facturas_a_cancelar,
            pagos: pagos,
            total: totalDocumento,
            anticipo: anticipo || 0
        };
        const recInsert = yield client.query(`
            INSERT INTO receipts (empresa_id, receipt_number, customer_id, total, data)
            VALUES ($1, $2, $3, $4, $5) RETURNING id
        `, [empresaId, receiptNumber, cliente_id, totalDocumento, receiptData]);
        const receiptId = recInsert.rows[0].id;
        receiptData.id = receiptId;
        yield client.query(`UPDATE receipts SET data = $1 WHERE id = $2`, [receiptData, receiptId]);
        yield client.query('COMMIT');
        res.json({ message: 'Cobranza registrada exitosamente', reciboId: receiptId, reciboData: receiptData });
    }
    catch (err) {
        yield client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
    finally {
        client.release();
    }
}));
// POST: Enviar Recibo por Email
router.post('/enviar-recibo', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { email, mensaje, data } = req.body;
    try {
        const eRes = yield (0, db_1.query)('SELECT name FROM empresas WHERE id = $1', [empresaId]);
        const empresaName = ((_a = eRes.rows[0]) === null || _a === void 0 ? void 0 : _a.name) || 'Nuestra Empresa';
        // Generar PDF
        const pdfBuffer = yield (0, cobranzaPdf_1.generateCobranzaPDF)(data, empresaName);
        // Enviar Email
        const emailHtml = `
            <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #1e40af;">Recibo de Pago - ${empresaName}</h2>
                <p>Estimado/a ${data.cliente.name},</p>
                <p>${mensaje || 'Adjuntamos a este correo su comprobante de pago por las operaciones realizadas recientemente.'}</p>
                <br/>
                <p><strong>Detalle de la transacción:</strong></p>
                <ul>
                    <li><strong>Recibo N°:</strong> RC-${String(data.id).padStart(8, '0')}</li>
                    <li><strong>Total Registrado:</strong> $${Number(data.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</li>
                </ul>
                <br/>
                <p>El comprobante detallado se encuentra adjunto en formato PDF.</p>
                <p>Quedamos a su disposición ante cualquier consulta.</p>
                <br/>
                <p>Atentamente,<br/><strong>El equipo de ${empresaName}</strong></p>
            </div>
        `;
        yield (0, mailer_1.sendEmail)(empresaId, email, `Recibo de Cobro - ${empresaName}`, emailHtml, [{
                filename: `Recibo_RC-${String(data.id).padStart(8, '0')}.pdf`,
                content: pdfBuffer,
                contentType: 'application/pdf'
            }]);
        res.json({ message: 'Email enviado exitosamente' });
    }
    catch (err) {
        console.error('Error sending receipt:', err);
        res.status(500).json({ error: err.message || 'Error al enviar el correo' });
    }
}));
// GET: Historial de recibos y cobros anteriores (Legacy)
router.get('/recibos', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { q, cliente_id } = req.query;
    let sql = `
        SELECT r.id, r.receipt_number as order_number, r.created_at, r.total, c.name as customer_name, r.data, r.status, r.cancellation_reason, 'RECIBO' as record_type
        FROM receipts r
        JOIN customers c ON r.customer_id = c.id
        WHERE r.empresa_id = $1
    `;
    const params = [empresaId];
    let paramIndex = 2;
    if (q) {
        params.push(`%${q}%`);
        sql += ` AND (r.receipt_number ILIKE $${paramIndex} OR c.name ILIKE $${paramIndex} OR c.taxid ILIKE $${paramIndex})`;
        paramIndex++;
    }
    if (cliente_id) {
        params.push(cliente_id);
        sql += ` AND r.customer_id = $${paramIndex}`;
    }
    sql += ` ORDER BY r.created_at DESC LIMIT 100`;
    try {
        const result = yield (0, db_1.query)(sql, params);
        const recibos = result.rows;
        // Load legacy ones (created before we had Receipts) if filtering by customer
        if (cliente_id) {
            const legacyRes = yield (0, db_1.query)(`
                SELECT cc.id, cc.concepto as order_number, cc.created_at, cc.monto as total, c.name as customer_name,
                jsonb_build_object(
                    'id', cc.id,
                    'receipt_number', cc.concepto, 
                    'total', cc.monto,
                    'created_at', cc.created_at,
                    'cliente', jsonb_build_object('name', c.name, 'id', c.id),
                    'facturas', jsonb_build_array(jsonb_build_object(
                        'docnumber', COALESCE(s.docnumber, 'Venta General'),
                        'monto_aplicado', cc.monto,
                        'saldo_pendiente_restante', 0
                    )),
                    'pagos', jsonb_build_array(jsonb_build_object(
                        'metodo', 'Cobro / Aplicación Previa',
                        'monto', cc.monto
                    ))
                ) as data,
                'LEGACY' as record_type
                FROM cuentas_corrientes cc
                JOIN customers c ON cc.entidad_id = c.id
                LEFT JOIN sales s ON cc.sale_id = s.id
                WHERE cc.empresa_id = $1 AND cc.entidad_tipo = 'CLIENTE' AND cc.tipo = 'ABONO' 
                  AND cc.entidad_id = $2
                  AND cc.id NOT IN (
                        SELECT (jsonb_array_elements(data->'facturas')->>'cc_id')::int 
                        FROM receipts WHERE empresa_id = $1 AND data->'facturas' IS NOT NULL
                  )
                ORDER BY cc.created_at DESC LIMIT 100
            `, [empresaId, cliente_id]);
            res.json([...recibos, ...legacyRes.rows].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
            return;
        }
        res.json(recibos);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
// POST: Revertir/anular un recibo de cobranza
router.post('/revertir', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = getEmpresaId(req);
    const { reciboId, motivo } = req.body;
    const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
    if (!reciboId || !motivo) {
        return res.status(400).json({ error: 'ID del recibo y motivo son obligatorios' });
    }
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        // 1. Obtener receipt
        const receiptRes = yield client.query('SELECT * FROM receipts WHERE id = $1 AND empresa_id = $2 AND status = $3', [reciboId, empresaId, 'activo']);
        if (receiptRes.rowCount === 0) {
            yield client.query('ROLLBACK');
            return res.status(404).json({ error: 'Recibo no encontrado o ya anulado' });
        }
        const receipt = receiptRes.rows[0];
        const receiptData = receipt.data;
        const customerId = receipt.customer_id;
        // 2. Revertir pagos - crear movimientos de devolución
        if (receiptData.pagos && Array.isArray(receiptData.pagos)) {
            for (const pago of receiptData.pagos) {
                // Insertar movimiento de devolución
                yield client.query(`
                    INSERT INTO movimientos (empresa_id, tipo, caja_id, monto, concepto, metodo_pago, referencia, user_id, estado, created_at)
                    VALUES ($1, 'EGRESO', $2, $3, $4, $5, $6, $7, 'CONFIRMADO', NOW())
                `, [
                    empresaId,
                    pago.caja_id,
                    -Math.abs(pago.monto), // monto negativo
                    `Devolución Cobranza #${receipt.receipt_number} - ${motivo}`,
                    pago.metodo,
                    (pago.referencia || '') + ' [ANULADO]',
                    userId
                ]);
                // Descontar de la caja
                yield client.query('UPDATE cajas SET saldo_actual = saldo_actual - $1 WHERE id = $2', [pago.monto, pago.caja_id]);
            }
        }
        // 2b. Revertir anticipo/saldo a favor generado por este recibo
        if (receiptData.total > 0) {
            const fechaRecibo = new Date(receipt.created_at);
            const fechaInicio = new Date(fechaRecibo.getTime() - 60000);
            const fechaFin = new Date(fechaRecibo.getTime() + 60000);
            const anticipoRevertir = yield client.query(`
                DELETE FROM cuentas_corrientes 
                WHERE empresa_id = $1 AND entidad_tipo = 'CLIENTE' 
                AND entidad_id = $2 AND tipo = 'ABONO' 
                AND concepto = 'Anticipo / Saldo a Favor'
                AND monto = $3
                AND created_at BETWEEN $4 AND $5
                RETURNING id
            `, [empresaId, customerId, receiptData.total, fechaInicio, fechaFin]);
        }
        // 3. Revertir abonos en cuentas_corrientes y actualizar estado de sales
        if (receiptData.facturas && Array.isArray(receiptData.facturas)) {
            for (const f of receiptData.facturas) {
                if (f.sale_id && f.monto_aplicado > 0) {
                    // Eliminar los abonos aplicados a esta factura
                    yield client.query(`
                        DELETE FROM cuentas_corrientes 
                        WHERE empresa_id = $1 AND entidad_tipo = 'CLIENTE' 
                        AND entidad_id = $2 AND tipo = 'ABONO' 
                        AND sale_id = $3 AND monto = $4
                    `, [empresaId, customerId, f.sale_id, f.monto_aplicado]);
                    // Calcular nuevo estado de la factura
                    const saldoRes = yield client.query(`
                        SELECT COALESCE(SUM(monto), 0) as total_pagado
                        FROM cuentas_corrientes 
                        WHERE empresa_id = $1 AND sale_id = $2 AND tipo = 'ABONO'
                    `, [empresaId, f.sale_id]);
                    const totalPagado = Number(saldoRes.rows[0].total_pagado);
                    const cargoRes = yield client.query('SELECT monto FROM cuentas_corrientes WHERE id = $1', [f.cc_id]);
                    const totalCargo = Number(((_b = cargoRes.rows[0]) === null || _b === void 0 ? void 0 : _b.monto) || 0);
                    let nuevoEstado = 'Pendiente';
                    if (totalPagado >= totalCargo) {
                        nuevoEstado = 'Cobrada';
                    }
                    else if (totalPagado > 0) {
                        nuevoEstado = 'Parcial';
                    }
                    // Actualizar estado de la venta
                    yield client.query('UPDATE sales SET status = $1 WHERE id = $2', [nuevoEstado, f.sale_id]);
                }
            }
        }
        // 5. Marcar receipt como anulado
        yield client.query(`
            UPDATE receipts SET 
                status = 'anulado',
                cancelled_at = NOW(),
                cancelled_by = $1,
                cancellation_reason = $2
            WHERE id = $3
        `, [userId, motivo, reciboId]);
        yield client.query('COMMIT');
        res.json({ message: 'Recibo revertido exitosamente', reciboId });
    }
    catch (err) {
        console.error('[REVERTIR] Error:', err);
        yield client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
    finally {
        client.release();
    }
}));
exports.default = router;
