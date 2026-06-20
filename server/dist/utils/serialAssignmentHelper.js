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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignSerialsForOrderItem = assignSerialsForOrderItem;
exports.assignSerialsForOrder = assignSerialsForOrder;
exports.confirmPickedSerials = confirmPickedSerials;
exports.confirmDeliveryComplete = confirmDeliveryComplete;
exports.confirmFailedDelivery = confirmFailedDelivery;
exports.confirmReturnReceipt = confirmReturnReceipt;
exports.consumeSerialsForSale = consumeSerialsForSale;
const db_1 = __importDefault(require("../db"));
/**
 * FIFO: asigna seriales disponibles a un sale_order_item.
 * Busca seriales in_stock con location asignada, ordenados por created_at ASC.
 */
function assignSerialsForOrderItem(empresaId, saleOrderItemId, variantId, quantity) {
    return __awaiter(this, void 0, void 0, function* () {
        const client = yield db_1.default.connect();
        try {
            // Buscar seriales disponibles por FIFO
            const serialsRes = yield client.query(`
            SELECT si.id, si.serial_number, wl.code as location_code
            FROM serial_items si
            LEFT JOIN warehouse_locations wl ON si.location_id = wl.id
            WHERE si.variant_id = $1 AND si.empresa_id = $2
              AND si.status = 'in_stock' AND si.location_id IS NOT NULL
            ORDER BY si.created_at ASC
            LIMIT $3
            FOR UPDATE SKIP LOCKED
        `, [variantId, empresaId, quantity]);
            const available = serialsRes.rows;
            const assigned = [];
            for (const serial of available) {
                // Insert assignment
                yield client.query(`
                INSERT INTO picking_serial_assignments (empresa_id, sale_order_item_id, serial_number, variant_id, status)
                VALUES ($1, $2, $3, $4, 'assigned')
            `, [empresaId, saleOrderItemId, serial.serial_number, variantId]);
                // Update serial_item status
                yield client.query(`
                UPDATE serial_items SET status = 'assigned', sale_order_id = (
                    SELECT order_id FROM sale_order_items WHERE id = $1
                ), updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [saleOrderItemId, serial.id]);
                // Record movement
                yield client.query(`
                INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                VALUES ($1, $2, $3, 'in_stock', 'assigned', 'sale_order', 'sale_order', $4, 'Asignado a pedido por FIFO')
            `, [empresaId, serial.id, serial.serial_number, saleOrderItemId]);
                assigned.push({ serial_number: serial.serial_number, location_code: serial.location_code });
            }
            return {
                sale_order_item_id: saleOrderItemId,
                variant_id: variantId,
                quantity,
                assigned: assigned.length,
                serials: assigned
            };
        }
        finally {
            client.release();
        }
    });
}
/**
 * Asigna seriales a todos los items trazables de una orden.
 */
function assignSerialsForOrder(empresaId, orderId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const client = yield db_1.default.connect();
        try {
            // Obtener items de la orden que son trazables
            const itemsRes = yield client.query(`
            SELECT soi.id, soi.variant_id, soi.quantity
            FROM sale_order_items soi
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            WHERE soi.order_id = $1 AND soi.empresa_id = $2
              AND a.trazable = true
              AND soi.quantity > COALESCE((
                  SELECT COUNT(*) FROM picking_serial_assignments psa
                  WHERE psa.sale_order_item_id = soi.id AND psa.status = 'assigned'
              ), 0)
            ORDER BY soi.id
        `, [orderId, empresaId]);
            const results = [];
            for (const item of itemsRes.rows) {
                const alreadyAssigned = yield client.query(`
                SELECT COUNT(*) as cnt FROM picking_serial_assignments
                WHERE sale_order_item_id = $1 AND status = 'assigned'
            `, [item.id]);
                const assignedCount = parseInt(((_a = alreadyAssigned.rows[0]) === null || _a === void 0 ? void 0 : _a.cnt) || '0');
                const remaining = Number(item.quantity) - assignedCount;
                if (remaining > 0) {
                    const result = yield assignSerialsForOrderItem(empresaId, item.id, item.variant_id, remaining);
                    results.push(result);
                }
            }
            return results;
        }
        finally {
            client.release();
        }
    });
}
/**
 * Marca seriales como picked (o in_transit) cuando el operador confirma el picking.
 * @param targetStatus 'picked' (original) o 'in_transit' (nuevo: pasa a tránsito directamente)
 */
function confirmPickedSerials(empresaId_1, serialNumbers_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, serialNumbers, saleOrderId = null, saleId = null, targetStatus = 'picked', routeId = null) {
        var _a;
        if (!serialNumbers.length)
            throw new Error('No se recibieron seriales para confirmar picking');
        const client = yield db_1.default.connect();
        try {
            let updated = 0;
            for (const serial of serialNumbers) {
                const res = yield client.query(`
                UPDATE picking_serial_assignments SET status = $3, updated_at = CURRENT_TIMESTAMP
                WHERE serial_number = $1 AND empresa_id = $2 AND status = 'assigned'
                RETURNING id, sale_order_item_id
            `, [serial, empresaId, targetStatus]);
                if (res.rows.length > 0) {
                    // Update serial_items
                    yield client.query(`
                    UPDATE serial_items SET status = $3, updated_at = CURRENT_TIMESTAMP
                    WHERE serial_number = $1 AND empresa_id = $2
                `, [serial, empresaId, targetStatus]);
                    // Record movement
                    const si = yield client.query('SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2', [serial, empresaId]);
                    const referenceType = routeId ? 'route' : 'sale_order';
                    const referenceId = routeId || saleOrderId || res.rows[0].sale_order_item_id;
                    yield client.query(`
                    INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                    VALUES ($1, $2, $3, 'assigned', $4, 'picking', $5, $6, $7)
                `, [empresaId, (_a = si.rows[0]) === null || _a === void 0 ? void 0 : _a.id, serial, targetStatus, referenceType, referenceId,
                        targetStatus === 'in_transit' ? 'Cargado en vehículo Hoja de Ruta' : 'Confirmado en picking']);
                    updated++;
                }
            }
            return { updated };
        }
        finally {
            client.release();
        }
    });
}
/**
 * Marca seriales como sold/consumed cuando el TMS confirma la entrega exitosa.
 * Transición: in_transit → sold (serial_items), consumed (picking_serial_assignments)
 */
function confirmDeliveryComplete(empresaId_1, serialNumbers_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, serialNumbers, saleId = null, routeId = null) {
        var _a;
        if (!serialNumbers.length)
            return { updated: 0 };
        const client = yield db_1.default.connect();
        try {
            let updated = 0;
            for (const serial of serialNumbers) {
                const res = yield client.query(`
                UPDATE picking_serial_assignments SET status = 'consumed', sale_id = COALESCE($3, sale_id), updated_at = CURRENT_TIMESTAMP
                WHERE serial_number = $1 AND empresa_id = $2 AND status = 'in_transit'
                RETURNING id
            `, [serial, empresaId, saleId]);
                if (res.rows.length > 0) {
                    yield client.query(`
                    UPDATE serial_items SET status = 'sold', sale_id = COALESCE($3, sale_id), updated_at = CURRENT_TIMESTAMP
                    WHERE serial_number = $1 AND empresa_id = $2
                `, [serial, empresaId, saleId]);
                    const si = yield client.query('SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2', [serial, empresaId]);
                    const refType = routeId ? 'route' : 'sale';
                    const refId = routeId || saleId || 0;
                    yield client.query(`
                    INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                    VALUES ($1, $2, $3, 'in_transit', 'sold', 'delivery_confirmed', $4, $5, 'Entrega confirmada por TMS')
                `, [empresaId, (_a = si.rows[0]) === null || _a === void 0 ? void 0 : _a.id, serial, refType, refId]);
                    updated++;
                }
            }
            return { updated };
        }
        finally {
            client.release();
        }
    });
}
/**
 * Marca seriales como return_rejected cuando el TMS reporta entrega fallida.
 * Transición: in_transit → return_rejected
 */
function confirmFailedDelivery(empresaId_1, serialNumbers_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, serialNumbers, routeId = null, failureReason = 'Sin especificar') {
        var _a;
        if (!serialNumbers.length)
            return { updated: 0 };
        const client = yield db_1.default.connect();
        try {
            let updated = 0;
            for (const serial of serialNumbers) {
                const res = yield client.query(`
                UPDATE picking_serial_assignments SET status = 'return_rejected', updated_at = CURRENT_TIMESTAMP
                WHERE serial_number = $1 AND empresa_id = $2 AND status = 'in_transit'
                RETURNING id
            `, [serial, empresaId]);
                if (res.rows.length > 0) {
                    yield client.query(`
                    UPDATE serial_items SET status = 'return_rejected', updated_at = CURRENT_TIMESTAMP
                    WHERE serial_number = $1 AND empresa_id = $2
                `, [serial, empresaId]);
                    const si = yield client.query('SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2', [serial, empresaId]);
                    yield client.query(`
                    INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                    VALUES ($1, $2, $3, 'in_transit', 'return_rejected', 'delivery_failed', 'route', $4, $5)
                `, [empresaId, (_a = si.rows[0]) === null || _a === void 0 ? void 0 : _a.id, serial, routeId || 0, `Entrega fallida: ${failureReason}`]);
                    updated++;
                }
            }
            return { updated };
        }
        finally {
            client.release();
        }
    });
}
/**
 * Reingreso físico de serial rechazado.
 * Transición: return_rejected → in_stock (disponible) o blocked_qc (bloqueado por calidad)
 */
function confirmReturnReceipt(empresaId_1, serialNumber_1, newLocationId_1, newWarehouseId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, serialNumber, newLocationId, newWarehouseId, statusAfterReturn = 'in_stock', notes = '') {
        var _a, _b;
        const client = yield db_1.default.connect();
        try {
            const res = yield client.query(`
            UPDATE serial_items SET status = $3, location_id = $4, warehouse_id = $5, updated_at = CURRENT_TIMESTAMP
            WHERE serial_number = $1 AND empresa_id = $2 AND status = 'return_rejected'
            RETURNING id
        `, [serialNumber, empresaId, statusAfterReturn, newLocationId, newWarehouseId]);
            if (res.rows.length === 0) {
                return { updated: 0, error: 'Serial no encontrado o no está en estado Rechazado en Retorno' };
            }
            // Update picking_serial_assignments
            yield client.query(`
            UPDATE picking_serial_assignments SET status = $3, updated_at = CURRENT_TIMESTAMP
            WHERE serial_number = $1 AND empresa_id = $2 AND status = 'return_rejected'
        `, [serialNumber, empresaId, statusAfterReturn === 'blocked_qc' ? 'blocked_qc' : 'consumed']);
            // Record movement
            const toStatusLabel = statusAfterReturn === 'blocked_qc' ? 'Bloqueado por Control de Calidad' : 'Disponible';
            yield client.query(`
            INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status,
                from_location_id, to_location_id, movement_type, reference_type, notes)
            VALUES ($1, $2, $3, 'return_rejected', $4, $5, $6, 'return_receipt', 'return', $7)
        `, [empresaId, res.rows[0].id, serialNumber, statusAfterReturn, null, newLocationId,
                `${toStatusLabel}. ${notes}`.trim()]);
            // If in_stock, add quantity back to stock_by_location
            if (statusAfterReturn === 'in_stock') {
                const si = yield client.query('SELECT variant_id, input_id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2', [serialNumber, empresaId]);
                if ((_a = si.rows[0]) === null || _a === void 0 ? void 0 : _a.variant_id) {
                    yield client.query(`
                    INSERT INTO stock_by_location (empresa_id, warehouse_id, location_id, variant_id, quantity)
                    VALUES ($1, $2, $3, $4, 1)
                    ON CONFLICT (empresa_id, warehouse_id, location_id, COALESCE(variant_id, 0), COALESCE(input_id, 0))
                    DO UPDATE SET quantity = stock_by_location.quantity + 1, updated_at = CURRENT_TIMESTAMP
                `, [empresaId, newWarehouseId, newLocationId, si.rows[0].variant_id]);
                }
                else if ((_b = si.rows[0]) === null || _b === void 0 ? void 0 : _b.input_id) {
                    yield client.query(`
                    INSERT INTO stock_by_location (empresa_id, warehouse_id, location_id, input_id, quantity)
                    VALUES ($1, $2, $3, $4, 1)
                    ON CONFLICT (empresa_id, warehouse_id, location_id, COALESCE(variant_id, 0), COALESCE(input_id, 0))
                    DO UPDATE SET quantity = stock_by_location.quantity + 1, updated_at = CURRENT_TIMESTAMP
                `, [empresaId, newWarehouseId, newLocationId, si.rows[0].input_id]);
                }
            }
            return { updated: 1 };
        }
        finally {
            client.release();
        }
    });
}
/**
 * Marca seriales como sold/consumed al facturar.
 */
function consumeSerialsForSale(empresaId_1, saleId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, saleId, orderId = null) {
        var _a;
        const client = yield db_1.default.connect();
        try {
            // Find all assigned/picked serials for this order
            const serialsRes = yield client.query(`
            SELECT psa.serial_number, psa.status
            FROM picking_serial_assignments psa
            JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
            WHERE soi.order_id = $1 AND psa.empresa_id = $2
              AND psa.status IN ('assigned', 'picked')
        `, [orderId, empresaId]);
            let consumed = 0;
            for (const row of serialsRes.rows) {
                yield client.query(`
                UPDATE picking_serial_assignments SET status = 'consumed', sale_id = $1, updated_at = CURRENT_TIMESTAMP
                WHERE serial_number = $2 AND empresa_id = $3
            `, [saleId, row.serial_number, empresaId]);
                yield client.query(`
                UPDATE serial_items SET status = 'sold', sale_id = $1, updated_at = CURRENT_TIMESTAMP
                WHERE serial_number = $2 AND empresa_id = $3
            `, [saleId, row.serial_number, empresaId]);
                const si = yield client.query('SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2', [row.serial_number, empresaId]);
                yield client.query(`
                INSERT INTO serial_movements (empresa_id, serial_id, serial_number, from_status, to_status, movement_type, reference_type, reference_id, notes)
                VALUES ($1, $2, $3, $4, 'sold', 'sale', 'sale', $5, 'Facturado')
            `, [empresaId, (_a = si.rows[0]) === null || _a === void 0 ? void 0 : _a.id, row.serial_number, row.status, saleId]);
                consumed++;
            }
            return { consumed };
        }
        finally {
            client.release();
        }
    });
}
