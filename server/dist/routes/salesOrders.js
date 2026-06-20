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
const saleOrderStockSql_1 = require("../utils/saleOrderStockSql");
const serialAssignmentHelper_1 = require("../utils/serialAssignmentHelper");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
function ensureSalesOrderStockSchema() {
    return __awaiter(this, arguments, void 0, function* (db = { query: db_1.query }) {
        yield db.query('ALTER TABLE sale_order_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
        yield db.query('ALTER TABLE sale_orders ADD COLUMN IF NOT EXISTS dispatch_warehouse_id INTEGER REFERENCES warehouses(id)');
        yield db.query('ALTER TABLE stock_reservations ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
        yield db.query(`
        UPDATE sale_order_items soi SET warehouse_id = so.dispatch_warehouse_id
        FROM sale_orders so
        WHERE soi.order_id = so.id
          AND soi.warehouse_id IS NULL
          AND so.dispatch_warehouse_id IS NOT NULL
    `);
    });
}
function syncVariantStockReserved(variantId_1) {
    return __awaiter(this, arguments, void 0, function* (variantId, db = { query: db_1.query }) {
        yield db.query(`UPDATE variants SET stock_reserved = COALESCE((
            SELECT SUM(quantity) FROM stock_reservations
            WHERE variant_id = $1 AND status = 'active'
        ), 0) WHERE id = $1`, [variantId]);
    });
}
/** Cantidad comprometida en un depósito por pedidos abiertos (fuente de verdad para disponible) */
function getVariantWarehouseCommitted(empresaId_1, variantId_1, warehouseId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, variantId, warehouseId, db = { query: db_1.query }) {
        var _a;
        const res = yield db.query(`SELECT (${(0, saleOrderStockSql_1.openOrderCommittedQtySubquery)('$2', '$1', '$3')}) AS qty`, [empresaId, variantId, warehouseId]);
        return Number(((_a = res.rows[0]) === null || _a === void 0 ? void 0 : _a.qty) || 0);
    });
}
function getVariantWarehouseCommittedExcludingOrder(empresaId_1, variantId_1, warehouseId_1, excludeOrderId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, variantId, warehouseId, excludeOrderId, db = { query: db_1.query }) {
        var _a;
        const res = yield db.query(`SELECT (${(0, saleOrderStockSql_1.openOrderCommittedQtySubqueryExcluding)('$2', '$1', '$3', '$4')}) AS qty`, [empresaId, variantId, warehouseId, excludeOrderId]);
        return Number(((_a = res.rows[0]) === null || _a === void 0 ? void 0 : _a.qty) || 0);
    });
}
const EDITABLE_ORDER_STATUSES = ['pending', 'confirmed'];
function getOrderLogisticsRoute(empresaId_1, orderId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, orderId, db = { query: db_1.query }) {
        const res = yield db.query(`SELECT lr.id, lr.status
         FROM logistics_route_items lri
         JOIN logistics_routes lr ON lr.id = lri.route_id
         WHERE lri.sale_order_id = $1 AND lr.empresa_id = $2
           AND lr.status NOT IN ('cancelled', 'completed')
         ORDER BY lr.id DESC
         LIMIT 1`, [orderId, empresaId]);
        return res.rows[0] || null;
    });
}
function getOrderEditLock(empresaId_1, order_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, order, db = { query: db_1.query }) {
        if (!EDITABLE_ORDER_STATUSES.includes(order.status)) {
            const labels = {
                picked: 'El pedido ya fue preparado en depósito. Cancelá con reversa de picking si corresponde.',
                invoiced: 'El pedido ya está facturado.',
                cancelled: 'El pedido está cancelado.',
                completed: 'El pedido está completado.',
                shipped: 'El pedido ya fue despachado.',
            };
            return {
                editable: false,
                lock_reason: labels[order.status] || `Estado "${order.status}" no permite modificaciones.`,
                logistics_route_id: null,
                logistics_route_status: null,
            };
        }
        const pickedRes = yield db.query(`SELECT 1 FROM sale_order_items
         WHERE order_id = $1 AND empresa_id = $2 AND COALESCE(picked_quantity, 0) > 0
         LIMIT 1`, [order.id, empresaId]);
        if (pickedRes.rows.length > 0) {
            return {
                editable: false,
                lock_reason: 'Hay ítems con picking parcial. Cancelá el pedido para revertir la preparación.',
                logistics_route_id: null,
                logistics_route_status: null,
            };
        }
        const route = yield getOrderLogisticsRoute(empresaId, order.id, db);
        if (route) {
            return {
                editable: false,
                lock_reason: `El pedido está en la Hoja de Ruta #${route.id}. Quitelo de la ruta en el TMS antes de modificar.`,
                logistics_route_id: route.id,
                logistics_route_status: route.status,
            };
        }
        return { editable: true, lock_reason: null, logistics_route_id: null, logistics_route_status: null };
    });
}
function reversePickingForOrder(empresaId_1, orderId_1, userId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, orderId, userId, db = { query: db_1.query }) {
        const movements = yield db.query(`SELECT DISTINCT im.variant_id, im.quantity::numeric AS quantity,
                (regexp_match(im.notes, 'Extracción WMS \\(([^)]+)\\)'))[1] AS loc_code
         FROM inventory_movements im
         LEFT JOIN logistics_route_items lri ON lri.sale_order_id = $3
         WHERE im.empresa_id = $1
           AND im.type = 'sale'
           AND im.direction = 'out'
           AND im.variant_id IS NOT NULL
           AND (
             im.notes LIKE $2
             OR (lri.route_id IS NOT NULL AND im.notes LIKE '%Picking Hoja de Ruta #' || lri.route_id::text || '%')
           )`, [empresaId, `%Picking Pedido #${orderId}%`, orderId]);
        for (const mov of movements.rows) {
            const qty = Number(mov.quantity);
            if (!qty || qty <= 0 || !mov.loc_code)
                continue;
            const locRes = yield db.query(`SELECT id FROM warehouse_locations WHERE empresa_id = $1 AND code = $2 LIMIT 1`, [empresaId, mov.loc_code]);
            if (locRes.rows.length === 0)
                continue;
            const locationId = locRes.rows[0].id;
            yield db.query(`INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
             VALUES ($1, $2, $3, NULL, $4, NOW())
             ON CONFLICT (location_id, variant_id, input_id)
             DO UPDATE SET quantity = stock_by_location.quantity + $4, updated_at = NOW()`, [empresaId, locationId, mov.variant_id, qty]);
            yield db.query(`INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes, location_id)
             VALUES ($1, $2, $3, 'unpick', 'in', $4, $5, $6)`, [
                empresaId,
                userId,
                mov.variant_id,
                qty,
                `Reversa picking: cancelación pedido #${orderId} → ubicación ${mov.loc_code}`,
                locationId,
            ]);
        }
        yield db.query(`UPDATE sale_order_items SET picked_quantity = 0 WHERE order_id = $1 AND empresa_id = $2`, [orderId, empresaId]);
    });
}
function reserveOrderItemStock(db, empresaId, orderId, variantId, quantity, warehouseId) {
    return __awaiter(this, void 0, void 0, function* () {
        yield db.query(`INSERT INTO stock_reservations (empresa_id, variant_id, order_type, order_id, quantity, status, warehouse_id)
         VALUES ($1, $2, 'sale_order', $3, $4, 'active', $5)`, [empresaId, variantId, orderId, quantity, warehouseId]).catch((err) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!((_a = err === null || err === void 0 ? void 0 : err.message) === null || _a === void 0 ? void 0 : _a.includes('warehouse_id')))
                throw err;
            yield db.query(`INSERT INTO stock_reservations (empresa_id, variant_id, order_type, order_id, quantity, status)
             VALUES ($1, $2, 'sale_order', $3, $4, 'active')`, [empresaId, variantId, orderId, quantity]);
        }));
        yield syncVariantStockReserved(variantId, db);
    });
}
function resolveWarehouseId(empresaId, preferredId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (preferredId) {
            const check = yield (0, db_1.query)('SELECT id FROM warehouses WHERE id = $1 AND empresa_id = $2', [preferredId, empresaId]);
            if (check.rows.length > 0)
                return preferredId;
        }
        const whRes = yield (0, db_1.query)(`SELECT COALESCE(
        (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),
        (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
    ) as wh_id`, [empresaId]);
        return ((_a = whRes.rows[0]) === null || _a === void 0 ? void 0 : _a.wh_id) || 1;
    });
}
function getVariantWarehousePhysical(empresaId, variantId, warehouseId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const res = yield (0, db_1.query)(`SELECT COALESCE(quantity, 0) as qty FROM stock_by_warehouse
         WHERE empresa_id = $1 AND variant_id = $2 AND warehouse_id = $3`, [empresaId, variantId, warehouseId]);
        return Number(((_a = res.rows[0]) === null || _a === void 0 ? void 0 : _a.qty) || 0);
    });
}
function getVariantWarehouseAvailable(empresaId_1, variantId_1, warehouseId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, variantId, warehouseId, db = { query: db_1.query }) {
        const physical = yield getVariantWarehousePhysical(empresaId, variantId, warehouseId);
        const committed = yield getVariantWarehouseCommitted(empresaId, variantId, warehouseId, db);
        return Math.max(0, physical - committed);
    });
}
function releaseOrderReservations(empresaId_1, orderId_1) {
    return __awaiter(this, arguments, void 0, function* (empresaId, orderId, db = { query: db_1.query }) {
        const items = yield db.query(`SELECT DISTINCT variant_id FROM sale_order_items
         WHERE order_id = $1 AND empresa_id = $2 AND variant_id IS NOT NULL`, [orderId, empresaId]);
        yield db.query(`UPDATE stock_reservations SET status = 'cancelled'
         WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`, [empresaId, orderId]);
        for (const row of items.rows) {
            yield syncVariantStockReserved(row.variant_id, db);
        }
    });
}
function orderHasActiveReservations(empresaId, orderId) {
    return __awaiter(this, void 0, void 0, function* () {
        const res = yield (0, db_1.query)(`SELECT 1 FROM stock_reservations
         WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active' LIMIT 1`, [empresaId, orderId]);
        return res.rows.length > 0;
    });
}
/* ─────────────────────────────────────────────────────────────────
   📋 PEDIDOS DE CLIENTES (SALES ORDERS)
   ───────────────────────────────────────────────────────────────── */
// Listar pedidos
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { status, unplanned } = req.query;
    try {
        let sql = `
            SELECT so.*, c.name as customer_name, c.taxid as customer_taxid,
                   TRIM(COALESCE(c.address, '') || ' ' || COALESCE(c.house_number, '') || (CASE WHEN c.city IS NOT NULL THEN ', ' || c.city ELSE '' END)) as customer_address, 
                   c.phone as customer_phone, c.city as customer_city,
                   c.latitud, c.longitud,
                   u.realname as created_by_name,
                   s.docnumber as invoice_number
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            LEFT JOIN users u ON so.created_by = u.id
            LEFT JOIN sales s ON so.sale_id = s.id
            WHERE so.empresa_id = $1`;
        const params = [empresaId];
        let paramIndex = 2;
        if (status) {
            const statusArray = status.split(',');
            if (statusArray.length > 1) {
                sql += ` AND so.status = ANY($${paramIndex}::text[])`;
                params.push(statusArray);
                paramIndex++;
            }
            else {
                sql += ` AND so.status = $${paramIndex}`;
                params.push(status);
                paramIndex++;
            }
        }
        if (unplanned === 'true') {
            sql += ` AND NOT EXISTS (
                SELECT 1 FROM logistics_route_items lri
                JOIN logistics_routes lr ON lri.route_id = lr.id
                WHERE lri.sale_order_id = so.id AND lr.status NOT IN ('cancelled')
            )`;
        }
        sql += ` ORDER BY so.created_at DESC`;
        const result = yield (0, db_1.query)(sql, params);
        // Geocode any customers missing lat/lng using Georef API (Argentina's official geocoder)
        const axios = require('axios');
        const enrichedRows = yield Promise.all(result.rows.map((row) => __awaiter(void 0, void 0, void 0, function* () {
            var _a, _b;
            const latNum = row.latitud ? parseFloat(String(row.latitud)) : NaN;
            const lngNum = row.longitud ? parseFloat(String(row.longitud)) : NaN;
            const hasValidCoords = !isNaN(latNum) && !isNaN(lngNum) &&
                Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180;
            if (!hasValidCoords && row.customer_address && row.customer_address.trim().length > 5) {
                try {
                    const geoUrl = `https://apis.datos.gob.ar/georef/api/direcciones?direccion=${encodeURIComponent(row.customer_address)}&max=1`;
                    const geoRes = yield axios.get(geoUrl, { timeout: 4000 });
                    if (((_b = (_a = geoRes.data) === null || _a === void 0 ? void 0 : _a.resultados) === null || _b === void 0 ? void 0 : _b.length) > 0) {
                        const loc = geoRes.data.resultados[0];
                        if (loc.ubicacion) {
                            row.latitud = loc.ubicacion.lat;
                            row.longitud = loc.ubicacion.lon;
                            // Persist to DB
                            yield (0, db_1.query)('UPDATE customers SET latitud = $1, longitud = $2 WHERE id = $3', [loc.ubicacion.lat, loc.ubicacion.lon, row.customer_id]);
                        }
                    }
                }
                catch (geoErr) {
                    // Log but don't fail the request
                    if (process.env.NODE_ENV === 'development') {
                        console.warn(`[GEOCODE] Failed for order ${row.id}: ${geoErr.message}`);
                    }
                }
            }
            return row;
        })));
        res.json(enrichedRows);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener pedidos' });
    }
}));
// Obtener detalle de un pedido
router.get('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const order = yield (0, db_1.query)(`
            SELECT so.*, c.name as customer_name, c.taxid as customer_taxid,
                   TRIM(COALESCE(c.address, '') || ' ' || COALESCE(c.house_number, '') || (CASE WHEN c.city IS NOT NULL THEN ', ' || c.city ELSE '' END)) as customer_address, 
                   c.phone as customer_phone,
                   s.docnumber as invoice_number
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            LEFT JOIN sales s ON so.sale_id = s.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);
        if (order.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const itemsSqlWithWarehouse = `
            SELECT soi.*, 
                   COALESCE(v.barcode, a.sku) as sku,
                   a.sku as article_sku,
                   a.name as article_name, 
                   c.name as color_name, c.code as color_code, sz.code as size_code,
                   w.name as warehouse_name,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stock_available,
                   loc.aisle, loc.bay, loc.level, loc.code as location_code
            FROM sale_order_items soi
            LEFT JOIN variants v ON soi.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN warehouses w ON soi.warehouse_id = w.id
            LEFT JOIN LATERAL (
                SELECT wl.x_coord as aisle, wl.y_coord as bay, wl.z_coord as level, wl.code 
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC 
                LIMIT 1
            ) loc ON true
            WHERE soi.order_id = $1 AND soi.empresa_id = $2`;
        const itemsSqlLegacy = `
            SELECT soi.*, 
                   COALESCE(v.barcode, a.sku) as sku,
                   a.sku as article_sku,
                   a.name as article_name, 
                   c.name as color_name, c.code as color_code, sz.code as size_code,
                   NULL::text as warehouse_name,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stock_available,
                   loc.aisle, loc.bay, loc.level, loc.code as location_code
            FROM sale_order_items soi
            LEFT JOIN variants v ON soi.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN LATERAL (
                SELECT wl.x_coord as aisle, wl.y_coord as bay, wl.z_coord as level, wl.code 
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC 
                LIMIT 1
            ) loc ON true
            WHERE soi.order_id = $1 AND soi.empresa_id = $2`;
        let items;
        try {
            items = yield (0, db_1.query)(itemsSqlWithWarehouse, [id, empresaId]);
        }
        catch (itemsErr) {
            if ((_a = itemsErr === null || itemsErr === void 0 ? void 0 : itemsErr.message) === null || _a === void 0 ? void 0 : _a.includes('warehouse_id')) {
                items = yield (0, db_1.query)(itemsSqlLegacy, [id, empresaId]);
            }
            else {
                throw itemsErr;
            }
        }
        res.json(Object.assign(Object.assign(Object.assign({}, order.rows[0]), { items: items.rows }), (yield getOrderEditLock(empresaId, order.rows[0]))));
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener detalle del pedido' });
    }
}));
// Crear pedido - WMS VERSION
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const empresaId = getEmpresaId(req);
    const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
    const { customer_id, notes, items, payment_method, dispatch_warehouse_id } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'El pedido debe incluir al menos un artículo' });
    }
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        const db = { query: (text, params) => client.query(text, params) };
        yield ensureSalesOrderStockSchema(db);
        // Calculate total and validate stock using WMS architecture
        let total = 0;
        const itemsWithPrice = [];
        for (const item of items) {
            const variantRes = yield db.query(`SELECT 
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,
                    COALESCE(v.stock_reserved, 0) as stock_reserved, 
                    (SELECT price FROM prices WHERE variantid = v.id AND empresa_id = $2 LIMIT 1) as "dbPrice",
                    a.comportamiento, a.isservice
                 FROM variants v 
                 JOIN articles a ON v.articleid = a.id
                 WHERE v.id = $1 AND v.empresa_id = $2`, [item.variant_id, empresaId]);
            if (variantRes.rows.length === 0) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: `Variante ${item.variant_id} no encontrada` });
            }
            const v = variantRes.rows[0];
            const isService = v.comportamiento === 'Servicio' || v.isservice === true;
            const qty = Number(item.quantity);
            if (!qty || qty <= 0) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: 'Cantidad inválida en uno de los ítems' });
            }
            const warehouseId = (_c = (_b = item.warehouse_id) !== null && _b !== void 0 ? _b : dispatch_warehouse_id) !== null && _c !== void 0 ? _c : null;
            if (!isService) {
                if (!warehouseId) {
                    yield client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Debe indicar el depósito de despacho para cada artículo' });
                }
                const physical = yield getVariantWarehousePhysical(empresaId, item.variant_id, warehouseId);
                const committed = yield getVariantWarehouseCommitted(empresaId, item.variant_id, warehouseId, db);
                const available = Math.max(0, physical - committed);
                if (available < qty) {
                    yield client.query('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente en el depósito. Físico: ${physical}, reservado: ${committed}, disponible: ${available}, solicitado: ${qty}`
                    });
                }
            }
            const unitPrice = item.unit_price !== undefined ? item.unit_price : (v.dbPrice || 0);
            const subtotal = qty * unitPrice;
            total += subtotal;
            itemsWithPrice.push({
                variant_id: item.variant_id,
                quantity: qty,
                unit_price: unitPrice,
                subtotal: subtotal,
                warehouse_id: isService ? null : warehouseId,
                stock_available: v.stock_quantity - (v.stock_reserved || 0),
                is_service: isService
            });
        }
        const uniqueWarehouses = [...new Set(itemsWithPrice.map(i => i.warehouse_id).filter(Boolean))];
        const orderDispatchWh = uniqueWarehouses.length === 1
            ? uniqueWarehouses[0]
            : (dispatch_warehouse_id || ((_d = itemsWithPrice.find((i) => i.warehouse_id)) === null || _d === void 0 ? void 0 : _d.warehouse_id) || null);
        // Create order
        const orderResult = yield db.query(`
            INSERT INTO sale_orders (empresa_id, customer_id, total, notes, created_by, status, payment_method, dispatch_warehouse_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
        `, [empresaId, customer_id || null, total, notes, userId, 'confirmed', payment_method || null, orderDispatchWh]);
        const orderId = orderResult.rows[0].id;
        // Crear ítems y reservar stock (físico intacto hasta facturar)
        for (const item of itemsWithPrice) {
            if (!item.is_service && !item.warehouse_id) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: 'Depósito obligatorio para reservar stock del artículo' });
            }
            yield db.query(`
                INSERT INTO sale_order_items (empresa_id, order_id, variant_id, quantity, unit_price, subtotal, warehouse_id)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, orderId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.warehouse_id]);
            if (!item.is_service && item.warehouse_id) {
                yield reserveOrderItemStock(db, empresaId, orderId, item.variant_id, item.quantity, item.warehouse_id);
            }
        }
        yield db.query(`
            UPDATE sale_orders SET dispatch_warehouse_id = COALESCE(dispatch_warehouse_id, $1)
            WHERE id = $2 AND empresa_id = $3
        `, [orderDispatchWh, orderId, empresaId]);
        const stockDebug = [];
        for (const item of itemsWithPrice.filter((i) => !i.is_service && i.warehouse_id)) {
            const physical = yield getVariantWarehousePhysical(empresaId, item.variant_id, item.warehouse_id);
            const committed = yield getVariantWarehouseCommitted(empresaId, item.variant_id, item.warehouse_id, db);
            stockDebug.push({
                variant_id: item.variant_id,
                warehouse_id: item.warehouse_id,
                physical,
                committed,
                available: Math.max(0, physical - committed),
            });
        }
        yield client.query('COMMIT');
        res.status(201).json({
            id: orderId,
            message: 'Pedido creado y stock reservado',
            stock: stockDebug,
        });
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error('[SALES ORDER ERROR]:', err);
        res.status(500).json({ error: 'Error al crear pedido', details: err.message });
    }
    finally {
        client.release();
    }
}));
// Confirmar pedido (pasarlo de pending a confirmed)
router.put('/:id/confirm', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('BEGIN');
        const orderData = yield (0, db_1.query)('SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (orderData.rows.length === 0) {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const order = orderData.rows[0];
        if (order.status !== 'pending') {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(400).json({ error: 'Solo se pueden confirmar pedidos en estado pendiente' });
        }
        // Obtener items y validar stock
        const items = yield (0, db_1.query)('SELECT * FROM sale_order_items WHERE order_id = $1', [id]);
        // Solo cambia estado operativo; el stock físico se descuenta al facturar
        const hasActive = yield orderHasActiveReservations(empresaId, Number(id));
        if (!hasActive) {
            for (const item of items.rows) {
                if (!item.warehouse_id)
                    continue;
                const available = yield getVariantWarehouseAvailable(empresaId, item.variant_id, item.warehouse_id);
                if (available < Number(item.quantity)) {
                    yield (0, db_1.query)('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente para confirmar el pedido (variante ${item.variant_id})`
                    });
                }
            }
        }
        const updatedOrder = yield (0, db_1.query)(`
            UPDATE sale_orders SET status = 'confirmed', confirmed_at = NOW() 
            WHERE id = $1 RETURNING *
        `, [id]);
        // Auto-asignar seriales por FIFO para items trazables
        try {
            yield (0, serialAssignmentHelper_1.assignSerialsForOrder)(empresaId, Number(id));
        }
        catch (e) {
            console.warn('[confirm] Error auto-asignando seriales:', e.message);
        }
        yield (0, db_1.query)('COMMIT');
        res.json(updatedOrder.rows[0]);
    }
    catch (err) {
        yield (0, db_1.query)('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al confirmar pedido' });
    }
}));
// Cancelar pedido
router.put('/:id/cancel', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        const db = { query: (text, params) => client.query(text, params) };
        const orderData = yield db.query('SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (orderData.rows.length === 0) {
            yield client.query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const order = orderData.rows[0];
        if (['completed', 'cancelled', 'invoiced'].includes(order.status)) {
            yield client.query('ROLLBACK');
            return res.status(400).json({ error: 'No se puede cancelar el pedido en estado: ' + order.status });
        }
        const userId = ((_a = req.user) === null || _a === void 0 ? void 0 : _a.id) || 1;
        const needsUnpick = order.status === 'picked' ||
            Number(((_b = (yield db.query(`SELECT COALESCE(SUM(picked_quantity), 0) AS picked
                         FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2`, [id, empresaId])).rows[0]) === null || _b === void 0 ? void 0 : _b.picked) || 0) > 0;
        if (needsUnpick) {
            yield reversePickingForOrder(empresaId, Number(id), userId, db);
        }
        const hasActive = yield orderHasActiveReservations(empresaId, Number(id));
        if (hasActive) {
            yield releaseOrderReservations(empresaId, Number(id), db);
        }
        else if (['confirmed', 'shipped', 'picked'].includes(order.status)) {
            const items = yield db.query('SELECT * FROM sale_order_items WHERE order_id = $1', [id]);
            for (const item of items.rows) {
                if (!item.variant_id)
                    continue;
                const whId = yield resolveWarehouseId(empresaId, item.warehouse_id);
                yield db.query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Cancelar Pedido', 'Entrada') AS done`, [empresaId, item.variant_id, item.quantity, whId, userId]);
            }
        }
        const updatedOrder = yield db.query(`
            UPDATE sale_orders SET status = 'cancelled' 
            WHERE id = $1 RETURNING *
        `, [id]);
        yield client.query('COMMIT');
        res.json(Object.assign(Object.assign({}, updatedOrder.rows[0]), { unpick_applied: needsUnpick, message: needsUnpick
                ? 'Pedido cancelado. Se revirtió la preparación WMS y se liberó la reserva.'
                : 'Pedido cancelado. Se liberó la reserva de stock.' }));
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al cancelar pedido' });
    }
    finally {
        client.release();
    }
}));
// Modificar pedido (solo confirmado/pending, sin ruta ni picking)
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { items, notes, dispatch_warehouse_id } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'El pedido debe incluir al menos un artículo' });
    }
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        const db = { query: (text, params) => client.query(text, params) };
        yield ensureSalesOrderStockSchema(db);
        const orderData = yield db.query('SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2 FOR UPDATE', [id, empresaId]);
        if (orderData.rows.length === 0) {
            yield client.query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const order = orderData.rows[0];
        const lock = yield getOrderEditLock(empresaId, order, db);
        if (!lock.editable) {
            yield client.query('ROLLBACK');
            return res.status(400).json({ error: lock.lock_reason || 'El pedido no se puede modificar' });
        }
        let total = 0;
        const itemsWithPrice = [];
        for (const item of items) {
            const warehouseId = (_c = (_b = (_a = item.warehouse_id) !== null && _a !== void 0 ? _a : dispatch_warehouse_id) !== null && _b !== void 0 ? _b : order.dispatch_warehouse_id) !== null && _c !== void 0 ? _c : null;
            const variantRes = yield db.query(`SELECT
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse
                              WHERE variant_id = v.id AND empresa_id = $2
                              AND ($3::int IS NULL OR warehouse_id = $3)), 0) as stock_quantity,
                    (SELECT price FROM prices WHERE variantid = v.id AND empresa_id = $2 LIMIT 1) as "dbPrice",
                    a.comportamiento, a.isservice
                 FROM variants v
                 JOIN articles a ON v.articleid = a.id
                 WHERE v.id = $1 AND v.empresa_id = $2`, [item.variant_id, empresaId, warehouseId]);
            if (variantRes.rows.length === 0) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: `Variante ${item.variant_id} no encontrada` });
            }
            const v = variantRes.rows[0];
            const isService = v.comportamiento === 'Servicio' || v.isservice === true;
            const qty = Number(item.quantity);
            if (!qty || qty <= 0) {
                yield client.query('ROLLBACK');
                return res.status(400).json({ error: 'Cantidad inválida en uno de los ítems' });
            }
            if (!isService) {
                if (!warehouseId) {
                    yield client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Debe indicar el depósito de despacho para cada artículo' });
                }
                const physical = yield getVariantWarehousePhysical(empresaId, item.variant_id, warehouseId);
                const committed = yield getVariantWarehouseCommittedExcludingOrder(empresaId, item.variant_id, warehouseId, Number(id), db);
                const available = Math.max(0, physical - committed);
                if (available < qty) {
                    yield client.query('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente. Físico: ${physical}, reservado (otros pedidos): ${committed}, disponible: ${available}, solicitado: ${qty}`,
                    });
                }
            }
            const unitPrice = item.unit_price !== undefined ? item.unit_price : (v.dbPrice || 0);
            const subtotal = qty * unitPrice;
            total += subtotal;
            itemsWithPrice.push({
                variant_id: item.variant_id,
                quantity: qty,
                unit_price: unitPrice,
                subtotal,
                warehouse_id: isService ? null : warehouseId,
                is_service: isService,
            });
        }
        const uniqueWarehouses = [...new Set(itemsWithPrice.map((i) => i.warehouse_id).filter(Boolean))];
        const orderDispatchWh = uniqueWarehouses.length === 1
            ? uniqueWarehouses[0]
            : (dispatch_warehouse_id || order.dispatch_warehouse_id || ((_d = itemsWithPrice.find((i) => i.warehouse_id)) === null || _d === void 0 ? void 0 : _d.warehouse_id) || null);
        yield releaseOrderReservations(empresaId, Number(id), db);
        yield db.query('DELETE FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2', [id, empresaId]);
        for (const item of itemsWithPrice) {
            yield db.query(`INSERT INTO sale_order_items (empresa_id, order_id, variant_id, quantity, unit_price, subtotal, warehouse_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`, [empresaId, id, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.warehouse_id]);
            if (!item.is_service && item.warehouse_id) {
                yield reserveOrderItemStock(db, empresaId, Number(id), item.variant_id, item.quantity, item.warehouse_id);
            }
        }
        const updatedOrder = yield db.query(`UPDATE sale_orders
             SET total = $1,
                 notes = COALESCE($2, notes),
                 dispatch_warehouse_id = COALESCE($3, dispatch_warehouse_id)
             WHERE id = $4 AND empresa_id = $5
             RETURNING *`, [total, notes !== null && notes !== void 0 ? notes : order.notes, orderDispatchWh, id, empresaId]);
        yield client.query('COMMIT');
        res.json(Object.assign(Object.assign({}, updatedOrder.rows[0]), { message: 'Pedido actualizado y reservas recalculadas' }));
    }
    catch (err) {
        yield client.query('ROLLBACK');
        console.error('[SALES ORDER UPDATE ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al modificar pedido' });
    }
    finally {
        client.release();
    }
}));
// Completar pedido
router.put('/:id/complete', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const result = yield (0, db_1.query)(`
            UPDATE sale_orders SET status = 'completed', completed_at = NOW() 
            WHERE id = $1 AND empresa_id = $2 AND status IN ('confirmed', 'shipped')
            RETURNING *
        `, [id, empresaId]);
        if (result.rows.length === 0) {
            return res.status(400).json({ error: 'No se puede completar el pedido' });
        }
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al completar pedido' });
    }
}));
// Facturar pedido
// POST /:id/assign-serials — Asignar seriales por FIFO a los items trazables del pedido
router.post('/:id/assign-serials', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const results = yield (0, serialAssignmentHelper_1.assignSerialsForOrder)(empresaId, Number(id));
        res.json({ success: true, total_items: results.length, details: results });
    }
    catch (err) {
        console.error('[assign-serials] Error:', err);
        res.status(500).json({ error: 'Error al asignar seriales', detail: err.message });
    }
}));
// POST /:id/receipt — Crear Recibo X (no fiscal)
router.post('/:id/receipt', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = yield db_1.default.connect();
    try {
        const orderData = yield client.query(`
            SELECT so.*, c.taxid, c.ivacondition, c.name as customer_name
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);
        if (orderData.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const order = orderData.rows[0];
        if (order.status === 'invoiced') {
            return res.status(400).json({ error: 'El pedido ya se encuentra facturado' });
        }
        if (order.status === 'cancelled') {
            return res.status(400).json({ error: 'No se puede facturar un pedido cancelado' });
        }
        // Obtener items
        const itemsRes = yield client.query(`
            SELECT soi.*, v.articleid, a.name as article_name, t.name as iva_name
            FROM sale_order_items soi
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
            WHERE soi.order_id = $1 AND soi.empresa_id = $2
        `, [id, empresaId]);
        const items = itemsRes.rows.map(item => (Object.assign(Object.assign({}, item), { ivaRate: 21, neto: Number(item.subtotal), ivaImporte: 0 })));
        const totalNeto = items.reduce((acc, i) => acc + i.neto, 0);
        // Validar sesión de caja
        const dcRes = yield client.query('SELECT id FROM DailyCash WHERE empresa_id = $1 AND ClosedAt IS NULL ORDER BY id DESC LIMIT 1', [empresaId]);
        const actualDailyCashId = (_a = dcRes.rows[0]) === null || _a === void 0 ? void 0 : _a.id;
        if (!actualDailyCashId) {
            client.release();
            return res.status(400).json({ error: 'No hay una sesión de caja abierta.' });
        }
        yield client.query('BEGIN');
        // Generar número de recibo secuencial ANTES de insertar
        const afipConfig = yield client.query('SELECT pto_vta FROM afip_config WHERE empresa_id = $1 LIMIT 1 FOR SHARE', [empresaId]);
        const ptoVta = ((_b = afipConfig.rows[0]) === null || _b === void 0 ? void 0 : _b.pto_vta) || 1;
        const lastReceipt = yield client.query("SELECT DocNumber FROM Sales WHERE empresa_id = $1 AND DocType = 'Receipt' AND DocNumber NOT LIKE '%-PENDING' ORDER BY ID DESC LIMIT 1 FOR UPDATE", [empresaId]);
        let nextNum = 1;
        if (lastReceipt.rows.length > 0) {
            const parts = lastReceipt.rows[0].docnumber.split('-');
            const numPart = parts[parts.length - 1];
            nextNum = parseInt(numPart || '0', 10) + 1;
        }
        const ptoVtaStr = ptoVta.toString().padStart(3, '0');
        const numStr = nextNum.toString().padStart(8, '0');
        const docNumber = `REC-${ptoVtaStr}-${numStr}`;
        const dispatchWhId = order.dispatch_warehouse_id;
        // Crear venta como Recibo con el número generado
        const saleResult = yield client.query(`
            INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, Total, SubTotal, IVA, Status, created_at, dailycashid, warehouse_id)
            VALUES ($1, 'Receipt', $2, $3, $4, $5, $6, 0, 'Completed', NOW(), $7, $8) RETURNING ID
        `, [
            empresaId, docNumber, order.customer_id, order.customer_name || null,
            order.total, totalNeto, actualDailyCashId, dispatchWhId || null
        ]);
        const saleId = saleResult.rows[0].id;
        // Insertar items de venta
        for (const item of items) {
            yield client.query(`
                INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, saleId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.article_name]);
        }
        // Liberar reserva y descontar stock
        const userId = ((_c = req.user) === null || _c === void 0 ? void 0 : _c.id) || 1;
        const hasActive = yield orderHasActiveReservations(empresaId, Number(id));
        if (hasActive) {
            const orderItems = yield client.query('SELECT variant_id, quantity, warehouse_id FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2', [id, empresaId]);
            yield client.query(`UPDATE stock_reservations SET status = 'consumed'
                 WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`, [empresaId, id]);
            const variantIds = new Set();
            for (const row of orderItems.rows) {
                if (row.variant_id)
                    variantIds.add(row.variant_id);
            }
            for (const vid of variantIds) {
                yield syncVariantStockReserved(vid, { query: (text, params) => client.query(text, params) });
            }
            for (const row of orderItems.rows) {
                if (!row.variant_id)
                    continue;
                const whId = yield resolveWarehouseId(empresaId, row.warehouse_id || dispatchWhId);
                yield client.query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Recibo Pedido', 'Salida') AS done`, [empresaId, row.variant_id, row.quantity, whId, userId]);
            }
        }
        // Registrar CARGO en cuenta corriente
        if (order.customer_id) {
            yield client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, $4, $5)
            `, [empresaId, order.customer_id, order.total, `Cargo por Recibo ${docNumber}`, saleId]);
        }
        const updatedOrder = yield client.query(`
            UPDATE sale_orders SET status = 'invoiced', sale_id = $1
            WHERE id = $2 RETURNING *
        `, [saleId, id]);
        // Consume seriales asignados para este pedido
        try {
            yield (0, serialAssignmentHelper_1.consumeSerialsForSale)(empresaId, saleId, Number(id));
        }
        catch (e) {
            console.error('[receipt] Error consumiendo seriales:', e.message);
        }
        yield client.query('COMMIT');
        res.json(Object.assign(Object.assign({}, updatedOrder.rows[0]), { receipt_number: docNumber }));
    }
    catch (err) {
        if (client)
            yield client.query('ROLLBACK');
        console.error('[RECEIPT ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al crear recibo' });
    }
    finally {
        client.release();
    }
}));
router.post('/:id/invoice', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = yield db_1.default.connect();
    try {
        // Obtener condición IVA de la empresa emisora
        const empRes = yield client.query('SELECT condicion_iva FROM empresas WHERE id = $1', [empresaId]);
        const empresaCondIva = (((_a = empRes.rows[0]) === null || _a === void 0 ? void 0 : _a.condicion_iva) || '').trim().toLowerCase();
        const empresaEsMonotributo = empresaCondIva.includes('monotributo');
        const empresaEsResponsableInscripto = empresaCondIva.includes('responsable inscripto');
        const orderData = yield client.query(`
            SELECT so.*, c.taxid, c.ivacondition, c.name as customer_name
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);
        if (orderData.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        const order = orderData.rows[0];
        if (order.status === 'invoiced') {
            return res.status(400).json({ error: 'El pedido ya se encuentra facturado' });
        }
        if (order.status === 'cancelled') {
            return res.status(400).json({ error: 'No se puede facturar un pedido cancelado' });
        }
        // Obtener items con su IVA
        const itemsRes = yield client.query(`
            SELECT soi.*, v.articleid, a.name as article_name, t.name as iva_name
            FROM sale_order_items soi
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
            WHERE soi.order_id = $1 AND soi.empresa_id = $2
        `, [id, empresaId]);
        const items = itemsRes.rows.map(item => {
            let ivaRate = 21;
            if (item.iva_name) {
                const match = item.iva_name.match(/(\d+(\.\d+)?)\s*%/);
                if (match)
                    ivaRate = parseFloat(match[1]);
                else if (item.iva_name.toLowerCase().includes('exento') || item.iva_name.toLowerCase().includes('excento'))
                    ivaRate = 0;
            }
            const total = Number(item.subtotal);
            const neto = total / (1 + (ivaRate / 100));
            const ivaImporte = total - neto;
            return Object.assign(Object.assign({}, item), { ivaRate,
                neto,
                ivaImporte });
        });
        const totalIva = items.reduce((acc, i) => acc + i.ivaImporte, 0);
        const totalNeto = items.reduce((acc, i) => acc + i.neto, 0);
        // 1. Identificar Sesión de Caja Abierta (Obligatorio para la tabla Sales)
        const dcRes = yield client.query('SELECT id FROM DailyCash WHERE empresa_id = $1 AND ClosedAt IS NULL ORDER BY id DESC LIMIT 1', [empresaId]);
        const actualDailyCashId = (_b = dcRes.rows[0]) === null || _b === void 0 ? void 0 : _b.id;
        if (!actualDailyCashId) {
            client.release();
            return res.status(400).json({ error: 'No hay una sesión de caja abierta para esta empresa. Por favor, abra la caja antes de facturar.' });
        }
        yield client.query('BEGIN');
        // Resolve dispatch warehouse
        const dispatchWhId = order.dispatch_warehouse_id;
        // 2. Crear Venta en estado Pendiente
        const saleResult = yield client.query(`
            INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, Total, SubTotal, IVA, Status, created_at, dailycashid, warehouse_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), $10, $11) RETURNING ID
        `, [
            empresaId, 'Electronic', 'FAC-PENDING', order.customer_id, order.customer_name || null,
            order.total, totalNeto, totalIva, 'Pending', actualDailyCashId, dispatchWhId || null
        ]);
        const saleId = saleResult.rows[0].id;
        // 2. Insertar Items de Venta
        for (const item of items) {
            yield client.query(`
                INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, saleId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.article_name]);
        }
        // Facturación: liberar reserva y descontar stock físico del depósito del pedido
        const userId = ((_c = req.user) === null || _c === void 0 ? void 0 : _c.id) || 1;
        const hasActive = yield orderHasActiveReservations(empresaId, Number(id));
        if (hasActive) {
            const orderItems = yield client.query('SELECT variant_id, quantity, warehouse_id FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2', [id, empresaId]);
            yield client.query(`UPDATE stock_reservations SET status = 'consumed'
                 WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`, [empresaId, id]);
            const variantIds = new Set();
            for (const row of orderItems.rows) {
                if (row.variant_id)
                    variantIds.add(row.variant_id);
            }
            for (const vid of variantIds) {
                yield syncVariantStockReserved(vid, { query: (text, params) => client.query(text, params) });
            }
            for (const row of orderItems.rows) {
                if (!row.variant_id)
                    continue;
                const whId = yield resolveWarehouseId(empresaId, row.warehouse_id || dispatchWhId);
                yield client.query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Factura Pedido', 'Salida') AS done`, [empresaId, row.variant_id, row.quantity, whId, userId]);
            }
        }
        // 3. Validar datos del cliente y preparar AFIP Payload
        const taxId = order.taxid ? order.taxid.replace(/\D/g, '') : '';
        let docTipo = 99; // Sin identificar (no aceptado por AFIP para montos elevados)
        if (taxId.length >= 10)
            docTipo = 80; // CUIT
        else if (taxId.length >= 7)
            docTipo = 96; // DNI
        // AFIP no acepta DocTipo 99 para facturación electrónica con montos significativos
        if (docTipo === 99) {
            return res.status(400).json({
                error: 'El cliente no tiene un número de documento (DNI/CUIT) cargado. ' +
                    'Para facturar electrónicamente es obligatorio asignar un DNI o CUIT al cliente. ' +
                    'Editá el cliente desde el ABM y cargá su documento antes de facturar.'
            });
        }
        const ivaCond = (order.ivacondition || '').trim().toLowerCase();
        // Determinar tipo de comprobante según condición IVA de la empresa EMISORA y el cliente
        let tipoComprobante = 11; // Default: Factura C (válida para todas las condiciones)
        if (empresaEsResponsableInscripto) {
            // Empresa RI puede emitir A, B o C según el cliente
            if (docTipo === 80 && ivaCond.includes('responsable inscripto')) {
                tipoComprobante = 1; // Factura A
            }
            else if (docTipo === 80 && (ivaCond.includes('monotributista') || ivaCond.includes('monotributo') || ivaCond.includes('no inscripto'))) {
                tipoComprobante = 11; // Factura C
            }
            else if (docTipo === 80) {
                tipoComprobante = 11; // Factura C para otros CUIT
            }
            else {
                tipoComprobante = 6; // Factura B para DNI/CF
            }
        }
        // Si es Monotributista, siempre Factura C (ya está como default)
        const ivaMap = {};
        items.forEach(item => {
            let afipIvaId = 5; // 21%
            if (item.ivaRate === 10.5)
                afipIvaId = 4;
            else if (item.ivaRate === 27)
                afipIvaId = 6;
            else if (item.ivaRate === 0)
                afipIvaId = 3; // 0% / Exento
            if (!ivaMap[afipIvaId])
                ivaMap[afipIvaId] = { baseImp: 0, importe: 0 };
            ivaMap[afipIvaId].baseImp += item.neto;
            ivaMap[afipIvaId].importe += item.ivaImporte;
        });
        const ivaArray = Object.keys(ivaMap).map(id => ({
            id: parseInt(id),
            baseImp: ivaMap[parseInt(id)].baseImp,
            importe: ivaMap[parseInt(id)].importe
        }));
        const afipPayload = {
            empresaId,
            total: Number(order.total),
            subtotal: totalNeto,
            iva: totalIva,
            docTipo,
            docNro: taxId || 0,
            ivaArray,
            tipoComprobante,
            ivacondition: order.ivacondition
        };
        // 4. Llamar AFIP
        const afipResponse = yield (0, afipHelper_1.createElectronicInvoice)(afipPayload);
        const docNumber = `FAC-${afipResponse.pto_vta.toString().padStart(4, '0')}-${afipResponse.voucherNumber.toString().padStart(8, '0')}`;
        // 5. Finalizar Venta y Pedido
        yield client.query(`
            UPDATE Sales SET 
                DocNumber = $1, Status = 'Completed', 
                afip_cae = $2, afip_cae_vto = $3, afip_ptovta = $4, afip_tipocpbt = $5
            WHERE ID = $6
        `, [docNumber, afipResponse.cae, afipResponse.vencimiento, afipResponse.pto_vta, afipPayload.tipoComprobante, saleId]);
        // 6. Registrar CARGO en Cuenta Corriente del cliente
        if (order.customer_id) {
            yield client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, $4, $5)
            `, [empresaId, order.customer_id, order.total, `Cargo por Factura ${docNumber}`, saleId]);
        }
        const updatedOrder = yield client.query(`
            UPDATE sale_orders SET status = 'invoiced', sale_id = $1 
            WHERE id = $2 RETURNING *
        `, [saleId, id]);
        // Consume seriales asignados para este pedido
        try {
            yield (0, serialAssignmentHelper_1.consumeSerialsForSale)(empresaId, saleId, Number(id));
        }
        catch (e) {
            console.error('[invoice] Error consumiendo seriales:', e.message);
        }
        yield client.query('COMMIT');
        res.json(Object.assign(Object.assign({}, updatedOrder.rows[0]), { invoice_number: docNumber }));
    }
    catch (err) {
        if (client)
            yield client.query('ROLLBACK');
        console.error('[INVOICE ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al facturar pedido' });
    }
    finally {
        client.release();
    }
}));
exports.default = router;
