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
const afipHelper_1 = require("../utils/afipHelper");
const permissionMiddleware_1 = require("../middleware/permissionMiddleware");
const invoicePdf_1 = require("../utils/invoicePdf");
const mailer_1 = require("../utils/mailer");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// Bypass stock security middleware
const restrictBypassStock = (req, res, next) => {
    if (req.body.bypassStock) {
        return (0, permissionMiddleware_1.checkPermission)(['import_x', 'sales_x', 'sales'])(req, res, next);
    }
    next();
};
// GET next receipt number
router.get('/next-receipt', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    try {
        const afipConfig = yield (0, db_1.query)('SELECT pto_vta FROM afip_config WHERE empresa_id = $1 LIMIT 1', [empresaId]);
        const ptoVta = ((_a = afipConfig.rows[0]) === null || _a === void 0 ? void 0 : _a.pto_vta) || 1;
        const lastReceipt = yield (0, db_1.query)("SELECT DocNumber FROM Sales WHERE empresa_id = $1 AND DocType = 'Receipt' ORDER BY ID DESC LIMIT 1", [empresaId]);
        let nextNum = 1;
        if (lastReceipt.rows.length > 0) {
            const lastNum = parseInt(lastReceipt.rows[0].docnumber.split('-')[1] || '0');
            nextNum = lastNum + 1;
        }
        const ptoVtaStr = ptoVta.toString().padStart(3, '0');
        const numStr = nextNum.toString().padStart(8, '0');
        const docNumber = `${ptoVtaStr}-${numStr}`;
        res.json({ docNumber, ptoVta, nextNum });
    }
    catch (err) {
        console.error('NEXT RECEIPT ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// CREATE Sale
router.post('/', restrictBypassStock, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
    const empresaId = getEmpresaId(req);
    const { items, total, subtotal, iva, paymentMethod, customerId, manualCustomerName, salespersonId, dailyCashId, isElectronicInvoice, afipData, cajaId, amountPaid } = req.body;
    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'La venta no contiene productos.' });
    }
    const client = yield db_1.default.connect();
    try {
        // 0. Pre-fetch User point of sale config for stock control
        const userId = ((_a = req.user) === null || _a === void 0 ? void 0 : _a.id) || 1;
        const userRes = yield client.query('SELECT pointsofsale_id, default_caja_id FROM users WHERE id = $1', [userId]);
        const ptoVentaId = ((_b = userRes.rows[0]) === null || _b === void 0 ? void 0 : _b.pointsofsale_id) || null;
        // Accept explicit warehouse_id from request (e.g., from sale order or POS dispatch selection)
        const explicitWarehouseId = req.body.warehouse_id || req.body.dispatch_warehouse_id || null;
        // Optimized variant check: Skip completely if bypassStock is enabled (batch PDF import flow)
        let variantsMap = new Map();
        const isBypass = req.body.bypassStock === true;
        if (!isBypass) {
            const variantIds = items.map(i => i.variantId);
            const variantsCheck = yield client.query(`SELECT v.id, a.comportamiento, a.isservice,
                 COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity
                 FROM variants v 
                 JOIN articles a ON v.articleid = a.id
                 WHERE v.empresa_id = $1 AND v.id = ANY($2) FOR UPDATE`, [empresaId, variantIds]);
            variantsMap = new Map(variantsCheck.rows.map(v => [v.id, v]));
            for (const item of items) {
                const v = variantsMap.get(item.variantId);
                if (!v) {
                    return res.status(400).json({ error: `El producto con ID ${item.variantId} no existe en la base de datos.` });
                }
                // Track if it's a service inside the item for later use
                item.isService = v.comportamiento === 'Servicio' || v.isservice === true;
                if (!item.isService && parseFloat(v.stock_quantity) < item.qty) {
                    console.warn(`[SALES] Stock insuficiente para variante ${item.variantId}: tiene ${v.stock_quantity}, pide ${item.qty}`);
                }
            }
        }
        // --- Start Transaction ---
        yield client.query('BEGIN');
        // 1. Calculate docNumber safely (Locking for Receipt type)
        let docType = 'Invoice';
        let docNumber = '';
        if (isElectronicInvoice) {
            docType = 'Electronic';
            // Placeholder: will be confirmed after AFIP
            docNumber = 'FAC-PENDING';
        }
        else {
            docType = 'Receipt';
            // Safe receipt number retrieval inside transaction with lock
            const afipConfig = yield client.query('SELECT pto_vta FROM afip_config WHERE empresa_id = $1 LIMIT 1 FOR SHARE', [empresaId]);
            const ptoVta = ((_c = afipConfig.rows[0]) === null || _c === void 0 ? void 0 : _c.pto_vta) || 1;
            const lastReceipt = yield client.query("SELECT DocNumber FROM Sales WHERE empresa_id = $1 AND DocType = 'Receipt' ORDER BY ID DESC LIMIT 1 FOR UPDATE", [empresaId]);
            let nextNum = 1;
            if (lastReceipt.rows.length > 0) {
                const parts = lastReceipt.rows[0].docnumber.split('-');
                const numPart = parts[parts.length - 1];
                nextNum = parseInt(numPart || '0') + 1;
            }
            const ptoVtaStr = ptoVta.toString().padStart(3, '0');
            const numStr = nextNum.toString().padStart(8, '0');
            docNumber = `REC-${ptoVtaStr}-${numStr}`;
        }
        // 2. Identify Daily Cash
        let actualDailyCashId = dailyCashId;
        if (!actualDailyCashId) {
            const dcRes = yield client.query('SELECT id FROM DailyCash WHERE empresa_id = $1 AND ClosedAt IS NULL ORDER BY id DESC LIMIT 1', [empresaId]);
            actualDailyCashId = (_d = dcRes.rows[0]) === null || _d === void 0 ? void 0 : _d.id;
            if (!actualDailyCashId) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: 'No hay una sesión de caja abierta. Por favor, abra la caja antes de facturar.' });
            }
        }
        // 3. Save-First: Insert sale with 'Pending' status
        let externalReceipt = req.body.externalReceipt || null;
        if (externalReceipt) {
            // DUPLICATE PREVENTION LOGIC
            const checkDupe = yield client.query('SELECT ID, DocNumber FROM Sales WHERE empresa_id = $1 AND external_receipt = $2', [empresaId, externalReceipt]);
            if (checkDupe.rows.length > 0) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: `Esta factura electrónica ya fue importada y validada anteriormente (Ref: ${checkDupe.rows[0].docnumber}). No se puede duplicar.` });
            }
        }
        // Resolve warehouse before inserting sale (for tracking)
        let resolvedWarehouseId = explicitWarehouseId;
        if (!resolvedWarehouseId && items.length > 0 && items[0].variantId) {
            const whRes = yield client.query(`SELECT get_warehouse_for_pos($1, $2) as wh_id`, [empresaId, items[0].variantId]);
            resolvedWarehouseId = (_e = whRes.rows[0]) === null || _e === void 0 ? void 0 : _e.wh_id;
        }
        const saleResult = yield client.query(`INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, SalespersonID, DailyCashID, SubTotal, Total, Status, IVA, afip_tipocpbt, external_receipt, warehouse_id) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING ID`, [
            empresaId,
            docType,
            docNumber,
            customerId || null,
            manualCustomerName || null,
            salespersonId || null,
            actualDailyCashId,
            subtotal || total,
            total,
            'Pending', // We start with Pending
            iva || 0,
            (afipData === null || afipData === void 0 ? void 0 : afipData.tipoComprobante) || null,
            externalReceipt,
            resolvedWarehouseId
        ]);
        const saleId = saleResult.rows[0].id;
        // 4. Insert Items and Update Stock in the same transaction
        for (const item of items) {
            yield client.query(`INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`, [empresaId, saleId, item.variantId || null, item.qty, item.price, item.total, item.description || null]);
            if (!isBypass && item.variantId && !item.isService) {
                // Warehouse resolution priority:
                // 1. Explicit warehouse_id from request (sale order dispatch_warehouse_id or POS selection)
                // 2. POS allowed_warehouses filtered by product type
                // 3. Where the variant actually has stock (get_warehouse_for_pos 2-arg)
                let sourceWh = explicitWarehouseId;
                if (!sourceWh && ptoVentaId) {
                    // Use POS configuration
                    const posWhRes = yield client.query(`SELECT get_warehouse_for_pos($1, $2, (SELECT product_type FROM variants WHERE id = $3 LIMIT 1)) as wh_id`, [empresaId, ptoVentaId, item.variantId]);
                    sourceWh = (_f = posWhRes.rows[0]) === null || _f === void 0 ? void 0 : _f.wh_id;
                }
                if (!sourceWh) {
                    // Fallback: find where the variant actually has stock
                    const fallbackWhRes = yield client.query(`SELECT get_warehouse_for_pos($1, $2) as wh_id`, [empresaId, item.variantId]);
                    sourceWh = (_g = fallbackWhRes.rows[0]) === null || _g === void 0 ? void 0 : _g.wh_id;
                }
                if (sourceWh) {
                    yield client.query("SELECT move_stock($3, $2, NULL, $1, $4, NULL, $5, 'Venta', 'FAC') AS done", [item.qty, item.variantId, empresaId, sourceWh, ((_h = req.user) === null || _h === void 0 ? void 0 : _h.id) || 1]);
                }
                else {
                    console.error(`[SALES] No warehouse resolved for variant ${item.variantId}. Stock NOT discounted.`);
                }
            }
        }
        // 5. Insert Payment
        yield client.query(`INSERT INTO Payments (empresa_id, SaleID, Method, Amount) VALUES ($1, $2, $3, $4)`, [empresaId, saleId, paymentMethod || 'Cash', (amountPaid !== undefined && amountPaid !== null) ? Number(amountPaid) : total]);
        // --- 6. Handle AFIP (Electronic Invoice) ---
        let afipResult = null;
        if (isElectronicInvoice) {
            // Obtener condición IVA de la empresa para forzar tipo de comprobante correcto
            const empRes = yield client.query('SELECT condicion_iva FROM empresas WHERE id = $1', [empresaId]);
            const empresaCondIva = (((_j = empRes.rows[0]) === null || _j === void 0 ? void 0 : _j.condicion_iva) || '').trim().toLowerCase();
            const empresaEsMonotributo = empresaCondIva.includes('monotributo');
            // Si la empresa es Monotributista, solo puede emitir Factura C (11)
            let tipoComprobante = (afipData === null || afipData === void 0 ? void 0 : afipData.tipoComprobante) || 6;
            if (empresaEsMonotributo) {
                tipoComprobante = 11;
            }
            let finalNeto = 0;
            let finalIva = 0;
            let ivaArray = [];
            if (isBypass && subtotal && iva) {
                // TRUST THE PDF TOTALS (passed as subtotal/iva in request)
                // This prevents rounding discrepancies between sums of items and PDF totals
                finalNeto = Number(subtotal);
                finalIva = Number(iva);
                ivaArray = [{ id: 5, baseImp: finalNeto, importe: finalIva }]; // Standard 21%
            }
            else {
                // Group and round IVA fields for regular POS sales
                const ivaMap = {};
                items.forEach(item => {
                    const rate = parseFloat(item.ivaRate) || 21;
                    let afipIvaId = 5; // 21%
                    if (rate === 10.5)
                        afipIvaId = 4;
                    else if (rate === 27)
                        afipIvaId = 6;
                    else if (rate === 2.5)
                        afipIvaId = 9;
                    else if (rate === 0)
                        afipIvaId = 3;
                    const grossLine = Number(item.price) * Number(item.qty);
                    const netLine = grossLine / (1 + rate / 100);
                    const ivaLine = grossLine - netLine;
                    if (!ivaMap[afipIvaId])
                        ivaMap[afipIvaId] = { baseImp: 0, importe: 0 };
                    ivaMap[afipIvaId].baseImp += netLine;
                    ivaMap[afipIvaId].importe += ivaLine;
                });
                ivaArray = Object.entries(ivaMap).map(([id, values]) => {
                    const base = Math.round(values.baseImp * 100) / 100;
                    const imp = Math.round(values.importe * 100) / 100;
                    finalNeto += base;
                    finalIva += imp;
                    return { id: parseInt(id), baseImp: base, importe: imp };
                });
            }
            const finalTotal = Math.round((finalNeto + finalIva) * 100) / 100;
            // Obtener condición IVA del cliente para AFIP
            let ivacondition = '';
            if (customerId) {
                const ivaRes = yield client.query('SELECT ivacondition FROM customers WHERE id = $1', [customerId]);
                if (ivaRes.rows.length > 0)
                    ivacondition = ivaRes.rows[0].ivacondition || '';
            }
            try {
                afipResult = yield (0, afipHelper_1.createElectronicInvoice)({
                    empresaId,
                    total: finalTotal,
                    subtotal: finalNeto,
                    iva: finalIva,
                    ivaArray: ivaArray,
                    docTipo: (afipData === null || afipData === void 0 ? void 0 : afipData.docTipo) || 99,
                    docNro: (afipData === null || afipData === void 0 ? void 0 : afipData.docNro) || 0,
                    tipoComprobante,
                    ivacondition
                });
                // Update final docNumber from AFIP and mark as Completed
                const ptoVtaStr = afipResult.pto_vta.toString().padStart(3, '0');
                const vchNumStr = afipResult.voucherNumber.toString().padStart(8, '0');
                docNumber = `FAC-${ptoVtaStr}-${vchNumStr}`;
                yield client.query(`UPDATE Sales SET 
                        DocNumber = $1, Status = 'COMPLETED_BYPASS', 
                        afip_cae = $2, afip_cae_vto = $3, afip_ptovta = $4
                     WHERE ID = $5`, [docNumber, afipResult.cae, afipResult.vencimiento, afipResult.pto_vta, saleId]);
                // Silent state change to avoid the ghost trigger that duplicates stock reductions!
                yield client.query("UPDATE Sales SET Status = 'Completed' WHERE ID = $1", [saleId]);
            }
            catch (afipErr) {
                if (afipErr.message && (afipErr.message.includes('homologación (Testing)') || afipErr.message.includes('Zero length BigInteger') || afipErr.message.includes('wsaaext'))) {
                    console.warn('[SALES] AFIP failed due to testing environment issue. Fallback to Receipt.', afipErr.message);
                    // Generate new receipt number properly locking inside the transaction
                    const afipConfig = yield client.query('SELECT pto_vta FROM afip_config WHERE empresa_id = $1 LIMIT 1 FOR SHARE', [empresaId]);
                    const ptoVta = ((_k = afipConfig.rows[0]) === null || _k === void 0 ? void 0 : _k.pto_vta) || 1;
                    const lastReceipt = yield client.query("SELECT DocNumber FROM Sales WHERE empresa_id = $1 AND DocType = 'Receipt' ORDER BY ID DESC LIMIT 1 FOR UPDATE", [empresaId]);
                    let nextNum = 1;
                    if (lastReceipt.rows.length > 0) {
                        const parts = lastReceipt.rows[0].docnumber.split('-');
                        const numPart = parts[parts.length - 1];
                        nextNum = parseInt(numPart || '0') + 1;
                    }
                    const ptoVtaStr = ptoVta.toString().padStart(3, '0');
                    const numStr = nextNum.toString().padStart(8, '0');
                    docNumber = `REC-${ptoVtaStr}-${numStr}`;
                    docType = 'Receipt';
                    // Update the existing record to Receipt and complete
                    yield client.query("UPDATE Sales SET DocType = 'Receipt', DocNumber = $1, Status = 'COMPLETED_BYPASS' WHERE ID = $2", [docNumber, saleId]);
                    yield client.query("UPDATE Sales SET Status = 'Completed' WHERE ID = $1", [saleId]);
                }
                else {
                    // If AFIP fails for another reason, we rollback the transaction so no records remain and stock is NOT discounted
                    yield client.query('ROLLBACK');
                    console.error('[SALES] AFIP REJECTED SALE. Transaction rolled back.', afipErr.message);
                    return res.status(400).json({
                        error: afipErr.message || 'Error al facturar en AFIP',
                        afipError: true
                    });
                }
            }
        }
        else {
            // Receipt completed directly in DB
            yield client.query("UPDATE Sales SET Status = 'COMPLETED_BYPASS' WHERE ID = $1", [saleId]);
            yield client.query("UPDATE Sales SET Status = 'Completed' WHERE ID = $1", [saleId]);
        }
        // --- 7. LEDGER INTEGRATION (Movimientos & Cuentas Corrientes) ---
        let targetCajaId = cajaId || ((_l = userRes.rows[0]) === null || _l === void 0 ? void 0 : _l.default_caja_id);
        if (!targetCajaId) {
            const fallbackCaja = yield client.query("SELECT id FROM cajas WHERE empresa_id = $1 ORDER BY id LIMIT 1", [empresaId]);
            targetCajaId = (_m = fallbackCaja.rows[0]) === null || _m === void 0 ? void 0 : _m.id;
        }
        const montoTotal = Number(total);
        const montoEfectivo = (amountPaid !== undefined && amountPaid !== null) ? Number(amountPaid) : montoTotal;
        const saldoDeudor = montoTotal - montoEfectivo;
        if (saldoDeudor > 0 && !customerId) {
            yield client.query('ROLLBACK');
            return res.status(400).json({ error: 'No se puede fiar (pago parcial) a un Consumidor Final. Seleccione un cliente registrado.' });
        }
        // Insert into Movimientos (Ingreso real)
        if (montoEfectivo > 0) {
            const movRes = yield client.query(`
                INSERT INTO movimientos (
                    empresa_id, pointsofsale_id, tipo, caja_id, monto, concepto, metodo_pago,
                    estado, sale_id, user_id, created_at
                ) VALUES ($1, $2, 'INGRESO', $3, $4, $5, $6, 'CONFIRMADO', $7, $8, NOW())
                RETURNING id
            `, [
                empresaId, ptoVentaId, targetCajaId, montoEfectivo,
                `Cobro Venta ${docNumber}`, paymentMethod || 'EFECTIVO',
                saleId, userId
            ]);
            // Update caja saldo
            yield client.query('UPDATE cajas SET saldo_actual = saldo_actual + $1 WHERE id = $2', [montoEfectivo, targetCajaId]);
            // Si hay cliente, registrar el ABONO por el dinero ingresado
            if (customerId) {
                yield client.query(`
                    INSERT INTO cuentas_corrientes (
                        empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id, movimiento_id
                    ) VALUES ($1, 'CLIENTE', $2, 'ABONO', $3, $4, $5, $6)
                `, [
                    empresaId, customerId, montoEfectivo, `Cobro (Ticket) de Venta ${docNumber}`, saleId, movRes.rows[0].id
                ]);
            }
        }
        // Insert into Cuentas Corrientes (Deuda) if partial payment OR if full payment
        // We always register the CARGO so the CC reflects the total operation correctly
        if (customerId) {
            yield client.query(`
                INSERT INTO cuentas_corrientes (
                    empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id
                ) VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, $4, $5)
            `, [
                empresaId, customerId, montoTotal, `Cargo por Venta ${docNumber}`, saleId
            ]);
        }
        // Successfully commit everything
        yield client.query('COMMIT');
        // Disparar envío automático de email si hay cliente
        if (customerId) {
            sendSaleEmailAsync(empresaId, saleId).catch(err => console.error('Error in sendSaleEmailAsync:', err));
        }
        res.status(201).json({
            message: 'Venta completada',
            saleId,
            afip: afipResult,
            docNumber,
            docType,
            amountPaid: montoEfectivo,
            balanceDue: saldoDeudor,
            subtotal: subtotal || total || 0,
            iva: iva || 0,
            total: total || 0
        });
    }
    catch (err) {
        // General rollback on any DB error
        yield client.query('ROLLBACK');
        console.error('SALE DATA ERROR (Raced or Schema):', err);
        res.status(500).json({ error: 'Error interno al procesar la venta.', details: err.message });
    }
    finally {
        client.release();
    }
}));
// GET all sales (with filters)
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { docType, startDate, endDate, customerId, page = '1', limit = '50' } = req.query;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const offset = (pageNum - 1) * limitNum;
    try {
        let baseCondition = `s.empresa_id = $1`;
        let params = [empresaId];
        let paramIdx = 2;
        if (docType) {
            baseCondition += ` AND s.DocType = $${paramIdx++}`;
            params.push(docType);
        }
        if (startDate) {
            baseCondition += ` AND s.created_at >= $${paramIdx++}`;
            params.push(startDate);
        }
        if (endDate) {
            baseCondition += ` AND s.created_at <= $${paramIdx++}`;
            params.push(endDate);
        }
        if (customerId) {
            baseCondition += ` AND s.CustomerID = $${paramIdx++}`;
            params.push(customerId);
        }
        const afipTipo = req.query.afipTipo;
        if (afipTipo) {
            if (afipTipo === 'FACTURA') {
                baseCondition += ` AND s.AFIP_TipoCpbt IN (1, 6, 11, 51)`;
            }
            else if (afipTipo === 'NC') {
                baseCondition += ` AND s.AFIP_TipoCpbt IN (3, 8, 13, 53)`;
            }
            else if (afipTipo === 'ND') {
                baseCondition += ` AND s.AFIP_TipoCpbt IN (2, 7, 12, 52)`;
            }
        }
        const search = req.query.search;
        if (search) {
            baseCondition += ` AND $${paramIdx}::text IS NOT NULL AND COALESCE(c.name, s.manual_customer_name, '') ILIKE '%%' || $${paramIdx} || '%%'`;
            params.push(search);
            paramIdx++;
        }
        const docNumber = req.query.docNumber;
        if (docNumber) {
            baseCondition += ` AND s.DocNumber ILIKE '%%' || $${paramIdx} || '%%'`;
            params.push(docNumber);
            paramIdx++;
        }
        if (req.query.hasExternalReceipt === 'true') {
            baseCondition += ` AND s.external_receipt IS NOT NULL`;
        }
        const countQuery = `SELECT COUNT(*) as total FROM Sales s LEFT JOIN Customers c ON s.CustomerID = c.id AND s.empresa_id = c.empresa_id WHERE ${baseCondition}`;
        const countRes = yield (0, db_1.query)(countQuery, params);
        const total = parseInt(countRes.rows[0].total, 10);
        let sql = `SELECT s.ID as id, s.DocType as "docType", s.DocNumber as "docNumber",
                          s.Total as total, s.Status as status, s.created_at,
                          s.AFIP_TipoCpbt as "afip_tipocpbt", s.external_receipt as external_receipt,
                          COALESCE(c.name, s.manual_customer_name, '-') as customer_name,
                          u.realname as salesperson_name,
                          s.parent_sale_id,
                          ps.docnumber as "parentDocNumber",
                          (SELECT json_agg(json_build_object('docNumber', r.docnumber, 'afip_tipocpbt', r.afip_tipocpbt, 'total', r.total))
                           FROM sales r WHERE r.parent_sale_id = s.ID AND r.empresa_id = s.empresa_id) as "childNotes"
                   FROM Sales s
                   LEFT JOIN Customers c ON s.CustomerID = c.id AND s.empresa_id = c.empresa_id
                   LEFT JOIN Users u ON s.SalespersonID = u.id AND s.empresa_id = u.empresa_id
                   LEFT JOIN Sales ps ON s.parent_sale_id = ps.ID
                   WHERE ${baseCondition}
                   ORDER BY s.ID DESC
                   LIMIT $${paramIdx++} OFFSET $${paramIdx++}`;
        params.push(limitNum, offset);
        const result = yield (0, db_1.query)(sql, params);
        res.json({
            data: result.rows,
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum)
        });
    }
    catch (err) {
        console.error('GET SALES ERROR:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// GET single sale with items
router.get('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const sale = yield (0, db_1.query)(`SELECT s.ID as id, s.DocType as "docType", s.DocNumber as "docNumber",
                    s.Total as total, s.SubTotal as subtotal, s.IVA as iva,
                    s.Status as status, s.created_at, s.notes,
                    s.AFIP_CAE as afip_cae, s.AFIP_CAE_Vto as afip_cae_vto, s.AFIP_TipoCpbt as afip_tipocpbt, s.AFIP_PtoVta as afip_ptovta,
                    s.parent_sale_id,
                    COALESCE(c.name, s.manual_customer_name, '-') as customer_name,
                    c.taxid as customer_taxid,
                    TRIM(COALESCE(c.address, '') || ' ' || COALESCE(c.house_number, '') || (CASE WHEN c.city IS NOT NULL THEN ', ' || c.city ELSE '' END)) as customer_address,
                    c.ivacondition as customer_ivacondition,
                    c.email as customer_email,
                    u.realname as salesperson_name,
                    e.name as empresa_name, e.razon_social as empresa_razon_social, e.cuit as empresa_cuit, e.address as empresa_address,
                    e.logo_url as empresa_logo_url, e.condicion_iva as empresa_condicion_iva, e.iibb as empresa_iibb, e.inicio_actividades as empresa_inicio_actividades,
                    ps.docnumber as parent_sale_docnumber, ps.created_at as parent_sale_date,
                    (SELECT COALESCE(SUM(monto), 0) FROM cuentas_corrientes WHERE sale_id = s.id AND tipo = 'ABONO' AND empresa_id = $1) as total_pagado,
                    COALESCE(
                        (SELECT method FROM Payments WHERE SaleID = s.id AND empresa_id = $1 LIMIT 1),
                        (SELECT metodo_pago FROM movimientos WHERE sale_id = s.id AND empresa_id = $1 LIMIT 1),
                        (SELECT so.payment_method FROM sale_orders so WHERE so.sale_id = s.id AND so.empresa_id = $1 LIMIT 1)
                    ) as payment_method,
                    (SELECT json_agg(json_build_object('docNumber', r.docnumber, 'afip_tipocpbt', r.afip_tipocpbt, 'total', r.total))
                     FROM sales r WHERE r.parent_sale_id = s.ID AND r.empresa_id = s.empresa_id) as "childNotes"
             FROM Sales s
             LEFT JOIN Customers c ON s.CustomerID = c.id AND s.empresa_id = c.empresa_id
             LEFT JOIN Users u ON s.SalespersonID = u.id AND s.empresa_id = u.empresa_id
             LEFT JOIN Empresas e ON s.empresa_id = e.id
             LEFT JOIN Sales ps ON s.parent_sale_id = ps.id
             WHERE s.ID = $2 AND s.empresa_id = $1`, [empresaId, id]);
        if (sale.rowCount === 0)
            return res.status(404).json({ error: 'Venta no encontrada' });
        const items = yield (0, db_1.query)(`SELECT si.ID as id, si.Quantity as qty, si.Quantity as quantity, si.UnitPrice as price, si.LineTotal as total, 
                    si.VariantID as variant_id,
                    COALESCE(v.barcode, '-') as sku, COALESCE(v.barcode, '-') as barcode,
                    COALESCE(a.name, si.description, 'Producto Manual') as article_name,
                    COALESCE(a.name, si.description, 'Producto Manual') as description,
                    t.name as iva_name,
                    CAST(SUBSTRING(COALESCE(t.name, '') FROM '([0-9]+[.]?[0-9]*)') AS numeric) as iva_rate,
                    sl.location_id, wl.code as location_code, wl.name as location_name,
                    wl.x_coord as aisle, wl.y_coord as bay, wl.z_coord as level
             FROM SaleItems si
             LEFT JOIN Variants v ON si.VariantID = v.id 
             LEFT JOIN Articles a ON v.articleid = a.id
             LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
             LEFT JOIN LATERAL (
                 SELECT location_id 
                 FROM stock_by_location 
                 WHERE variant_id = si.VariantID AND quantity > 0 AND empresa_id = si.empresa_id
                 ORDER BY quantity DESC LIMIT 1
             ) sl ON true
             LEFT JOIN warehouse_locations wl ON sl.location_id = wl.id
             WHERE si.SaleID = $1 AND si.empresa_id = $2`, [id, empresaId]);
        // Obtener historial de pagos/cobranzas
        const pagos = yield (0, db_1.query)(`
            SELECT cc.id, cc.created_at, cc.monto, COALESCE(r.receipt_number, cc.concepto) as concepto
            FROM cuentas_corrientes cc
            LEFT JOIN receipts r ON r.id = (
                SELECT r2.id FROM receipts r2 WHERE r2.empresa_id = $2 
                AND EXISTS (
                    SELECT 1 FROM jsonb_array_elements(r2.data->'facturas') as f 
                    WHERE (f->>'sale_id')::int = $1 AND (f->>'cc_id')::int = cc.id
                ) LIMIT 1
            )
            WHERE cc.sale_id = $1 AND cc.tipo = 'ABONO' AND cc.empresa_id = $2
            ORDER BY cc.created_at DESC
        `, [id, empresaId]);
        res.json(Object.assign(Object.assign({}, sale.rows[0]), { items: items.rows, pagos_aplicados: pagos.rows }));
    }
    catch (err) {
        console.error('GET SALE ERROR:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// GET items purchased by customer (for 360 view)
router.get('/items', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { customerId } = req.query;
    if (!customerId)
        return res.status(400).json({ error: 'CustomerId required' });
    try {
        const sql = `
            SELECT si.Quantity as quantity, a.Name as product_name
            FROM SaleItems si
            JOIN Sales s ON si.SaleID = s.ID AND si.empresa_id = s.empresa_id
            JOIN Variants v ON si.VariantID = v.ID AND si.empresa_id = v.empresa_id
            JOIN Articles a ON v.ArticleID = a.ID AND v.empresa_id = a.empresa_id
            WHERE s.CustomerID = $1 AND s.empresa_id = $2
        `;
        const result = yield (0, db_1.query)(sql, [customerId, empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        console.error('GET CUSTOMER ITEMS ERROR:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// Helper to map original invoice type to NC/ND types
const mapCbteType = (originalType, isCreditNote) => {
    const mapNC = { 1: 3, 6: 8, 11: 13, 51: 53 };
    const mapND = { 1: 2, 6: 7, 11: 12, 51: 52 };
    return isCreditNote ? mapNC[originalType] : mapND[originalType];
};
// Generar Nota de Crédito / Débito
router.post('/:id/adj-note', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { items, total, subtotal, iva, type, restock, notes } = req.body;
    // type: 'NC' | 'ND'
    if (!items || items.length === 0)
        return res.status(400).json({ error: 'La nota no contiene productos.' });
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        // 1. Obtener Factura Original
        const originalSaleRes = yield client.query(`SELECT * FROM Sales WHERE id = $1 AND empresa_id = $2 FOR SHARE`, [id, empresaId]);
        if (originalSaleRes.rows.length === 0)
            throw new Error('Venta original no encontrada');
        const originalSale = originalSaleRes.rows[0];
        if (originalSale.doctype !== 'Electronic')
            throw new Error('Solo se pueden emitir NC/ND de Facturas Electrónicas');
        // 2. Determinar Tipo AFIP
        const originalAfipType = parseInt(originalSale.afip_tipocpbt);
        const newAfipType = mapCbteType(originalAfipType, type === 'NC');
        if (!newAfipType)
            throw new Error(`Comprobante no soportado para ${type} (Original: ${originalAfipType})`);
        // Extraer numero de comprobante original
        const origParts = originalSale.docnumber.split('-');
        const origNro = parseInt(origParts[origParts.length - 1] || '0');
        const origPtoVta = parseInt(originalSale.afip_ptovta || origParts[0]);
        // CbtesAsoc
        const cbtesAsoc = [{
                Tipo: originalAfipType,
                PtoVta: origPtoVta,
                Nro: origNro
            }];
        // Obtener CUIT y condición IVA del cliente original
        const customerRes = yield client.query('SELECT taxid, ivacondition FROM Customers WHERE id = $1', [originalSale.customerid]);
        const origTaxId = ((_a = customerRes.rows[0]) === null || _a === void 0 ? void 0 : _a.taxid) || '0';
        const ivaCondCustomer = ((_b = customerRes.rows[0]) === null || _b === void 0 ? void 0 : _b.ivacondition) || '';
        const docTipo = origTaxId === '0' || origTaxId === '' ? 99 : 80;
        // Calculate IVA Array
        // IMPORTANT: AFIP strictly requires Total = Sum(Neto) + Sum(IVA).
        // If there's a rounding error (like 13 cents), we absorb it in the Neto (BaseImp).
        let ivaArray = [];
        const finalTotal = Number(total);
        const finalIva = Number(iva || 0);
        // Force Neto to be exactly Total minus IVA to pass validations
        const finalNeto = Math.round((finalTotal - finalIva) * 100) / 100;
        if (subtotal !== undefined && iva !== undefined) {
            ivaArray = [{
                    id: 5, // Default 21%
                    baseImp: finalNeto,
                    importe: finalIva
                }];
        }
        else {
            const ivaMap = new Map();
            for (const item of items) {
                const tempIvaRate = item.ivaRate || 21;
                const tempLineTotal = item.linetotal !== undefined ? Number(item.linetotal) : (item.total !== undefined ? Number(item.total) : 0);
                const tempBase = tempLineTotal / (1 + (tempIvaRate / 100));
                const tempImporte = tempLineTotal - tempBase;
                const ivaId = tempIvaRate === 21 ? 5 : tempIvaRate === 10.5 ? 4 : 5; // AFIP IVA IDs
                const v = ivaMap.get(ivaId) || { baseImp: 0, importe: 0 };
                v.baseImp += tempBase;
                v.importe += tempImporte;
                ivaMap.set(ivaId, v);
            }
            ivaArray = Array.from(ivaMap.entries()).map(([id, vals]) => ({
                id: id,
                baseImp: Math.round(vals.baseImp * 100) / 100,
                importe: Math.round(vals.importe * 100) / 100
            }));
        }
        const afipPayload = {
            empresaId,
            tipoComprobante: newAfipType,
            docTipo: docTipo,
            docNro: origTaxId.replace(/[^0-9]/g, ''),
            total: finalTotal,
            subtotal: finalNeto,
            iva: finalIva,
            ivaArray: ivaArray,
            cbtesAsoc: cbtesAsoc,
            ivacondition: ivaCondCustomer
        };
        // 3. Crear en AFIP
        const afipResponse = yield (0, afipHelper_1.createElectronicInvoice)(afipPayload);
        // 4. Guardar BD
        const dateNow = new Date();
        let docPrefix = 'FAC-';
        if ([3, 8, 13, 53].includes(newAfipType))
            docPrefix = 'NC-';
        else if ([2, 7, 12, 52].includes(newAfipType))
            docPrefix = 'ND-';
        const docNumber = `${docPrefix}${afipResponse.pto_vta.toString().padStart(4, '0')}-${afipResponse.voucherNumber.toString().padStart(8, '0')}`;
        const newSale = yield client.query(`INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, SalespersonID, DailyCashID, SubTotal, Total, Status, afip_tipocpbt, afip_cae, afip_cae_vto, afip_ptovta, parent_sale_id, notes) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING ID`, [
            empresaId, 'Electronic', docNumber, originalSale.customerid, originalSale.manual_customer_name, originalSale.salespersonid, originalSale.dailycashid,
            subtotal || total, total, 'Completed', newAfipType, afipResponse.cae, afipResponse.vencimiento, afipResponse.pto_vta, originalSale.id, notes
        ]);
        const newSaleId = newSale.rows[0].id;
        for (const item of items) {
            const itemQty = item.quantity !== undefined ? item.quantity : (item.qty !== undefined ? item.qty : 1);
            const itemPrice = item.unitprice !== undefined ? item.unitprice : (item.price !== undefined ? item.price : (item.unit_price !== undefined ? item.unit_price : 0));
            const itemLineTotal = item.linetotal !== undefined ? item.linetotal : (item.total !== undefined ? item.total : (itemQty * itemPrice));
            const itemVariantId = item.variantid !== undefined ? item.variantid : (item.variant_id !== undefined ? item.variant_id : (item.variantId !== undefined ? item.variantId : null));
            yield client.query(`INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [empresaId, newSaleId, itemVariantId, itemQty, itemPrice, itemLineTotal, item.description || null]);
            // 5. Restock if NC and enabled
            if (type === 'NC' && restock && itemVariantId) {
                // Get the warehouse from the parent sale or resolve it
                let targetWh = null;
                // Try to get warehouse from parent sale
                const parentSaleWh = yield client.query('SELECT warehouse_id FROM sales WHERE id = $1', [id]);
                targetWh = (_c = parentSaleWh.rows[0]) === null || _c === void 0 ? void 0 : _c.warehouse_id;
                if (!targetWh) {
                    // Fetch the point of sale from the parent sale
                    const ptoRes = yield client.query('SELECT ps.id FROM sales s LEFT JOIN users u ON s.salespersonid = u.id LEFT JOIN pointsofsale ps ON u.pointsofsale_id = ps.id WHERE s.id = $1', [id]);
                    const parentPto = ((_d = ptoRes.rows[0]) === null || _d === void 0 ? void 0 : _d.id) || null;
                    if (parentPto) {
                        const posWhRes = yield client.query(`SELECT get_warehouse_for_pos($1, $2, (SELECT product_type FROM variants WHERE id = $3 LIMIT 1)) as wh_id`, [empresaId, parentPto, itemVariantId]);
                        targetWh = (_e = posWhRes.rows[0]) === null || _e === void 0 ? void 0 : _e.wh_id;
                    }
                }
                if (!targetWh) {
                    // Fallback: where the variant has stock
                    const fallbackRes = yield client.query(`SELECT get_warehouse_for_pos($1, $2) as wh_id`, [empresaId, itemVariantId]);
                    targetWh = (_f = fallbackRes.rows[0]) === null || _f === void 0 ? void 0 : _f.wh_id;
                }
                if (targetWh) {
                    yield client.query("SELECT move_stock($3, $2, NULL, $1, NULL, $4, $5, 'NC', 'DEV') AS done", [itemQty, itemVariantId, empresaId, targetWh, ((_g = req.user) === null || _g === void 0 ? void 0 : _g.id) || 1]);
                }
            }
        }
        // 6. Registrar en Cuenta Corriente del cliente
        if (originalSale.customerid) {
            const ccTipo = type === 'NC' ? 'ABONO' : 'CARGO';
            const ccConcepto = type === 'NC'
                ? `Nota de Crédito ${docNumber} - Rectifica ${originalSale.docnumber}`
                : `Nota de Débito ${docNumber} - Rectifica ${originalSale.docnumber}`;
            yield client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                VALUES ($1, 'CLIENTE', $2, $3, $4, $5, $6)
            `, [empresaId, originalSale.customerid, ccTipo, total, ccConcepto, newSaleId]);
        }
        yield client.query('COMMIT');
        res.json({ success: true, saleId: newSaleId });
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error('ADJ NOTE ERROR:', err);
        res.status(500).json({ error: err.message });
    }
    finally {
        client.release();
    }
}));
// Helper for emailing invoice
const sendSaleEmailAsync = (empresaId, saleId) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        console.log(`[EMAIL] Iniciando envío de email para Venta ${saleId} (Empresa ${empresaId})`);
        const sale = yield (0, db_1.query)(`SELECT s.ID as id, s.DocType as "docType", s.DocNumber as "docNumber", 
                    s.Total as total, s.SubTotal as subtotal, s.IVA as iva, 
                    s.Status as status, s.created_at, s.notes,
                    s.AFIP_CAE as afip_cae, s.AFIP_CAE_Vto as afip_cae_vto, s.AFIP_TipoCpbt as afip_tipocpbt, s.AFIP_PtoVta as afip_ptovta,
                    COALESCE(c.name, s.manual_customer_name, '-') as customer_name,
                    c.taxid as customer_taxid, c.address as customer_address, c.ivacondition as customer_ivacondition,
                    c.email as customer_email,
                    u.realname as salesperson_name,
                    e.name as empresa_name, e.razon_social as empresa_razon_social, e.cuit as empresa_cuit, e.address as empresa_address, 
                    e.logo_url as empresa_logo_url, e.condicion_iva as empresa_condicion_iva, e.iibb as empresa_iibb, e.inicio_actividades as empresa_inicio_actividades,
                    (SELECT metodo_pago FROM movimientos WHERE sale_id = s.id AND empresa_id = $1 LIMIT 1) as payment_method
             FROM Sales s 
             LEFT JOIN Customers c ON s.CustomerID = c.id AND s.empresa_id = c.empresa_id
             LEFT JOIN Users u ON s.SalespersonID = u.id AND s.empresa_id = u.empresa_id
             LEFT JOIN Empresas e ON s.empresa_id = e.id
             WHERE s.ID = $2 AND s.empresa_id = $1`, [empresaId, saleId]);
        if (sale.rowCount === 0) {
            console.log(`[EMAIL] Venta ${saleId} no encontrada.`);
            return;
        }
        const data = sale.rows[0];
        console.log(`[EMAIL] Cliente: ${data.customer_name}, Email: ${data.customer_email}`);
        if (!data.customer_email)
            return; // No email to send to
        const items = yield (0, db_1.query)(`SELECT si.ID as id, si.Quantity as qty, si.UnitPrice as price, si.LineTotal as total, 
                    COALESCE(a.name, si.description, 'Producto') as description,
                    t.name as iva_name
             FROM SaleItems si
             LEFT JOIN Variants v ON si.VariantID = v.id 
             LEFT JOIN Articles a ON v.articleid = a.id
             LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
             WHERE si.SaleID = $1 AND si.empresa_id = $2`, [saleId, empresaId]);
        data.items = items.rows;
        // Pagos aplicados
        const pagosRes = yield (0, db_1.query)(`
            SELECT cc.created_at, cc.monto, m.metodo_pago 
            FROM cuentas_corrientes cc
            LEFT JOIN movimientos m ON m.id = cc.movimiento_id
            WHERE cc.sale_id = $1 AND cc.empresa_id = $2 AND cc.tipo = 'ABONO'
        `, [saleId, empresaId]);
        data.pagos_aplicados = pagosRes.rows;
        console.log(`[EMAIL] Generando PDF...`);
        const pdfBuffer = yield (0, invoicePdf_1.generateInvoicePDF)(data, data.empresa_name);
        const emailHtml = `
            <h2>Hola ${data.customer_name},</h2>
            <p>Adjuntamos el comprobante de su compra (${data.docNumber}).</p>
            <p>Gracias por elegirnos.</p>
            <br>
            <p>Saludos,<br>${data.empresa_razon_social || data.empresa_name}</p>
        `;
        console.log(`[EMAIL] Enviando correo a ${data.customer_email}...`);
        yield (0, mailer_1.sendEmail)(empresaId, data.customer_email, `Comprobante de Venta ${data.docNumber} - ${data.empresa_razon_social || data.empresa_name}`, emailHtml, [{
                filename: `Comprobante_${data.docNumber}.pdf`,
                content: pdfBuffer,
                contentType: 'application/pdf'
            }]);
        console.log(`[EMAIL] Correo enviado exitosamente.`);
    }
    catch (err) {
        console.error('[EMAIL] Error al enviar comprobante por correo:', err);
    }
});
function TO_CHAR_MOCK() {
    return Date.now().toString();
}
router.post('/:id/register-serials', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Debe enviar al menos un item con seriales' });
    }
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        // Verify sale exists and is completed
        const saleRes = yield client.query(`SELECT s.id, s.status, s.customerid, c.name as customer_name
             FROM sales s LEFT JOIN customers c ON s.customerid = c.id
             WHERE s.id = $1 AND s.empresa_id = $2`, [id, empresaId]);
        if (saleRes.rows.length === 0) {
            yield client.query('ROLLBACK');
            return res.status(404).json({ error: 'Venta no encontrada' });
        }
        const sale = saleRes.rows[0];
        if (sale.status !== 'Completed' && sale.status !== 'COMPLETED_BYPASS' && sale.status !== 'Pending') {
            yield client.query('ROLLBACK');
            return res.status(400).json({ error: 'La venta debe estar en estado Pending o Completed' });
        }
        const results = [];
        for (const item of items) {
            const { variant_id, serial_numbers } = item;
            if (!serial_numbers || !Array.isArray(serial_numbers) || serial_numbers.length === 0)
                continue;
            for (const serial of serial_numbers) {
                // Check serial exists and is available
                const serialRes = yield client.query(`SELECT id, status FROM serial_items
                     WHERE serial_number = $1 AND empresa_id = $2 AND variant_id = $3
                     FOR UPDATE`, [serial, empresaId, variant_id]);
                if (serialRes.rows.length === 0) {
                    // Serial doesn't exist yet - create it (for cases where label wasn't printed)
                    yield client.query(`INSERT INTO serial_items (empresa_id, serial_number, variant_id, status, sale_id, customer_id, notes)
                         VALUES ($1, $2, $3, 'sold', $4, $5, 'Registrado en venta #' || $4)
                         ON CONFLICT (empresa_id, serial_number) DO UPDATE
                         SET status = 'sold', sale_id = $4, customer_id = $5, updated_at = CURRENT_TIMESTAMP`, [empresaId, serial, variant_id, id, sale.customerid]);
                }
                else {
                    const current = serialRes.rows[0];
                    if (current.status === 'sold') {
                        yield client.query('ROLLBACK');
                        return res.status(400).json({
                            error: `El serial ${serial} ya está vendido`
                        });
                    }
                    // Update serial_item status
                    yield client.query(`UPDATE serial_items SET status = 'sold', sale_id = $1, customer_id = $2, updated_at = CURRENT_TIMESTAMP
                         WHERE id = $3 AND empresa_id = $4`, [id, sale.customerid, current.id, empresaId]);
                }
                // Get serial_id after upsert
                const updated = yield client.query(`SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2`, [serial, empresaId]);
                const serialId = (_a = updated.rows[0]) === null || _a === void 0 ? void 0 : _a.id;
                // Record movement
                yield client.query(`INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                     VALUES ($1, $2, $3, $4, 'sold', 'sale', 'sale', $5, 'Venta #' || $5 || ' - ' || COALESCE($6, ''))`, [empresaId, serialId, serial, 'in_stock', id, sale.customer_name]);
                results.push({ serial_number: serial, status: 'sold', sale_id: id });
            }
        }
        yield client.query('COMMIT');
        res.json({ success: true, registered: results.length, items: results });
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error('[register-serials] Error:', err);
        res.status(500).json({ error: 'Error al registrar seriales', detail: err.message });
    }
    finally {
        client.release();
    }
}));
router.post('/:id/email', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        yield sendSaleEmailAsync(empresaId, Number(id));
        res.json({ message: 'Email enviado exitosamente (si el cliente tiene correo registrado)' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
exports.default = router;
