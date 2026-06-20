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
const saleOrderStockSql_1 = require("../utils/saleOrderStockSql");
const router = (0, express_1.Router)();
// GET: Pure stock query by SKU (barcode for variants, sku for inputs)
// Returns ALL warehouses where the item is stored, with quantities and WMS locations
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { sku, variantId, inputId, includeLocations = 'true' } = req.query;
    try {
        const results = [];
        // 1. Search in VARIANTS
        let variantQuery = null;
        if (variantId) {
            variantQuery = yield (0, db_1.query)(`
                SELECT 
                    v.id as variant_id,
                    v.barcode,
                    a.name || ' - ' || COALESCE(c.name,'') || ' (' || COALESCE(s.code,'') || ')' as product_name,
                    'VARIANT' as item_type,
                    'PT' as article_type,
                    v.id as item_id
                FROM variants v
                JOIN articles a ON v.articleid = a.id
                LEFT JOIN colors c ON v.colorid = c.id
                LEFT JOIN sizes s ON v.sizeid = s.id
                WHERE v.id = $1 AND a.empresa_id = $2
                LIMIT 1
            `, [variantId, empresaId]);
        }
        else if (sku) {
            variantQuery = yield (0, db_1.query)(`
                SELECT 
                    v.id as variant_id,
                    v.barcode,
                    a.name || ' - ' || COALESCE(c.name,'') || ' (' || COALESCE(s.code,'') || ')' as product_name,
                    'VARIANT' as item_type,
                    'PT' as article_type,
                    v.id as item_id
                FROM variants v
                JOIN articles a ON v.articleid = a.id
                LEFT JOIN colors c ON v.colorid = c.id
                LEFT JOIN sizes s ON v.sizeid = s.id
                WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2
                LIMIT 1
            `, [sku, empresaId]);
        }
        if ((variantQuery === null || variantQuery === void 0 ? void 0 : variantQuery.rows) && variantQuery.rows.length > 0) {
            const variant = variantQuery.rows[0];
            const articleDefaultWh = yield (0, db_1.query)(`
                SELECT a.default_warehouse_id, w.name as default_warehouse_name
                FROM variants v
                JOIN articles a ON v.articleid = a.id
                LEFT JOIN warehouses w ON a.default_warehouse_id = w.id
                WHERE v.id = $1 AND a.empresa_id = $2
            `, [variant.variant_id, empresaId]);
            const committedSub = (0, saleOrderStockSql_1.openOrderCommittedQtySubquery)('sbw.variant_id', '$2', 'sbw.warehouse_id');
            // Stock por depósito: físico, reservado (pedidos abiertos), disponible
            const stockQuery = yield (0, db_1.query)(`
                SELECT 
                    sbw.warehouse_id,
                    w.name as warehouse_name,
                    w.type as warehouse_type,
                    w.uses_wms as is_wms,
                    COALESCE(sbw.quantity, 0) as physical_quantity,
                    (${committedSub}) as reserved_quantity,
                    GREATEST(0, COALESCE(sbw.quantity, 0) - (${committedSub})) as available_quantity,
                    GREATEST(0, COALESCE(sbw.quantity, 0) - (${committedSub})) as stock_quantity
                FROM stock_by_warehouse sbw
                JOIN warehouses w ON sbw.warehouse_id = w.id
                WHERE sbw.variant_id = $1 AND sbw.empresa_id = $2
                ORDER BY available_quantity DESC, sbw.quantity DESC
            `, [variant.variant_id, empresaId]);
            const variantReserved = yield (0, db_1.query)(`SELECT COALESCE(stock_reserved, 0) as qty FROM variants WHERE id = $1`, [variant.variant_id]);
            // Get WMS locations if requested
            let locations = [];
            if (includeLocations === 'true') {
                for (const wh of stockQuery.rows) {
                    if (wh.is_wms) {
                        const locs = yield (0, db_1.query)(`
                            SELECT 
                                sl.id as location_id,
                                wl.code as location_code,
                                wl.name as location_desc,
                                sl.quantity as quantity_in_location
                            FROM stock_by_location sl
                            JOIN warehouse_locations wl ON sl.location_id = wl.id
                            WHERE sl.variant_id = $1 AND wl.warehouse_id = $2 AND sl.empresa_id = $3
                        `, [variant.variant_id, wh.warehouse_id, empresaId]);
                        wh.locations = locs.rows;
                    }
                }
            }
            const totalPhysical = stockQuery.rows.reduce((sum, r) => sum + Number(r.physical_quantity), 0);
            const totalReserved = stockQuery.rows.reduce((sum, r) => sum + Number(r.reserved_quantity), 0);
            const totalAvailable = stockQuery.rows.reduce((sum, r) => sum + Number(r.available_quantity), 0);
            const warehousesWithStock = stockQuery.rows.filter(r => Number(r.physical_quantity) > 0).length;
            const totalLocations = stockQuery.rows.reduce((sum, r) => { var _a; return sum + (((_a = r.locations) === null || _a === void 0 ? void 0 : _a.length) || 0); }, 0);
            results.push({
                item: variant,
                stock_by_warehouse: stockQuery.rows,
                default_warehouse: {
                    id: (_b = articleDefaultWh.rows[0]) === null || _b === void 0 ? void 0 : _b.default_warehouse_id,
                    name: (_c = articleDefaultWh.rows[0]) === null || _c === void 0 ? void 0 : _c.default_warehouse_name
                },
                summary: {
                    total_physical: totalPhysical,
                    total_reserved: totalReserved,
                    total_available: totalAvailable,
                    total_stock: totalAvailable,
                    variant_stock_reserved: Number(((_d = variantReserved.rows[0]) === null || _d === void 0 ? void 0 : _d.qty) || 0),
                    warehouses_with_stock: warehousesWithStock,
                    total_locations: totalLocations,
                    dispersion_status: totalLocations > 1 ? 'DISPERSED' :
                        totalLocations === 1 ? 'CONCENTRATED' : 'NO_LOCATION'
                }
            });
        }
        // 2. Search in INPUTS
        let inputQuery = null;
        if (inputId) {
            inputQuery = yield (0, db_1.query)(`
                SELECT 
                    i.id as input_id,
                    i.sku,
                    i.name as product_name,
                    'INPUT' as item_type,
                    i.type as article_type,
                    i.id as item_id
                FROM inputs i
                WHERE i.id = $1 AND i.empresa_id = $2
                LIMIT 1
            `, [inputId, empresaId]);
        }
        else if (sku) {
            inputQuery = yield (0, db_1.query)(`
                SELECT 
                    i.id as input_id,
                    i.sku,
                    i.name as product_name,
                    'INPUT' as item_type,
                    i.type as article_type,
                    i.id as item_id
                FROM inputs i
                WHERE (i.sku = $1 OR i.name ILIKE $2) AND i.empresa_id = $3
                LIMIT 1
            `, [sku, `%${sku}%`, empresaId]);
        }
        if ((inputQuery === null || inputQuery === void 0 ? void 0 : inputQuery.rows) && inputQuery.rows.length > 0) {
            const input = inputQuery.rows[0];
            // Get default warehouse for this input (inputs use empresa-level default)
            const inputDefaultWh = yield (0, db_1.query)(`
                SELECT id, name FROM warehouses 
                WHERE empresa_id = $1 
                ORDER BY is_default DESC, id LIMIT 1
            `, [empresaId]);
            // Get stock in ALL warehouses for this input
            const inputCommittedSub = `
                SELECT COALESCE(SUM(sr.quantity), 0)
                FROM stock_reservations sr
                WHERE sr.input_id = sbw.input_id AND sr.status = 'active' AND sr.empresa_id = $2
                  AND COALESCE(sr.warehouse_id, sbw.warehouse_id) = sbw.warehouse_id
            `;
            const stockQuery = yield (0, db_1.query)(`
                SELECT 
                    sbw.warehouse_id,
                    w.name as warehouse_name,
                    w.type as warehouse_type,
                    w.uses_wms as is_wms,
                    COALESCE(sbw.quantity, 0) as physical_quantity,
                    (${inputCommittedSub}) as reserved_quantity,
                    GREATEST(0, COALESCE(sbw.quantity, 0) - (${inputCommittedSub})) as available_quantity,
                    GREATEST(0, COALESCE(sbw.quantity, 0) - (${inputCommittedSub})) as stock_quantity
                FROM stock_by_warehouse sbw
                JOIN warehouses w ON sbw.warehouse_id = w.id
                WHERE sbw.input_id = $1 AND sbw.empresa_id = $2
                ORDER BY available_quantity DESC, sbw.quantity DESC
            `, [input.input_id, empresaId]);
            // Get WMS locations if requested
            let locations = [];
            if (includeLocations === 'true') {
                for (const wh of stockQuery.rows) {
                    if (wh.is_wms) {
                        const locs = yield (0, db_1.query)(`
                            SELECT 
                                sl.id as location_id,
                                wl.code as location_code,
                                wl.name as location_desc,
                                sl.quantity as quantity_in_location
                            FROM stock_by_location sl
                            JOIN warehouse_locations wl ON sl.location_id = wl.id
                            WHERE sl.input_id = $1 AND wl.warehouse_id = $2 AND sl.empresa_id = $3
                        `, [input.input_id, wh.warehouse_id, empresaId]);
                        wh.locations = locs.rows;
                    }
                }
            }
            // Calculate dispersion
            const totalPhysical = stockQuery.rows.reduce((sum, r) => sum + Number(r.physical_quantity), 0);
            const totalReserved = stockQuery.rows.reduce((sum, r) => sum + Number(r.reserved_quantity), 0);
            const totalAvailable = stockQuery.rows.reduce((sum, r) => sum + Number(r.available_quantity), 0);
            const warehousesWithStock = stockQuery.rows.filter(r => Number(r.physical_quantity) > 0).length;
            const totalLocations = stockQuery.rows.reduce((sum, r) => { var _a; return sum + (((_a = r.locations) === null || _a === void 0 ? void 0 : _a.length) || 0); }, 0);
            results.push({
                item: input,
                stock_by_warehouse: stockQuery.rows,
                default_warehouse: {
                    id: (_e = inputDefaultWh.rows[0]) === null || _e === void 0 ? void 0 : _e.id,
                    name: (_f = inputDefaultWh.rows[0]) === null || _f === void 0 ? void 0 : _f.name
                },
                summary: {
                    total_physical: totalPhysical,
                    total_reserved: totalReserved,
                    total_available: totalAvailable,
                    total_stock: totalAvailable,
                    warehouses_with_stock: warehousesWithStock,
                    total_locations: totalLocations,
                    dispersion_status: totalLocations > 1 ? 'DISPERSED' :
                        totalLocations === 1 ? 'CONCENTRATED' : 'NO_LOCATION'
                }
            });
        }
        if (results.length === 0 && (sku || variantId || inputId)) {
            // Regresar 200 con resultados vacíos en lugar de 404 para evitar que el frontend lance excepciones
            return res.json({
                query: sku || variantId || inputId,
                results: [],
                total_items_found: 0
            });
        }
        res.json({
            query: sku,
            results: results,
            total_items_found: results.length
        });
    }
    catch (err) {
        console.error('STOCK QUERY ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET: Stock movements audit (history)
router.get('/movements', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { variantId, inputId, warehouseId, movementType, startDate, endDate, page = '1', limit = '50' } = req.query;
    try {
        let where = ['sm.empresa_id = $1'];
        let params = [empresaId];
        if (variantId) {
            params.push(variantId);
            where.push(`sm.variant_id = $${params.length}`);
        }
        if (inputId) {
            params.push(inputId);
            where.push(`sm.input_id = $${params.length}`);
        }
        if (warehouseId) {
            params.push(warehouseId);
            where.push(`sm.warehouse_id = $${params.length}`);
        }
        if (movementType) {
            params.push(movementType);
            where.push(`sm.movement_type = $${params.length}`);
        }
        if (startDate) {
            params.push(startDate);
            where.push(`sm.created_at >= $${params.length}::timestamp`);
        }
        if (endDate) {
            params.push(endDate + ' 23:59:59');
            where.push(`sm.created_at <= $${params.length}::timestamp`);
        }
        const pageNum = parseInt(String(page));
        const limitNum = parseInt(String(limit));
        const offset = (pageNum - 1) * limitNum;
        // Count
        const countRes = yield (0, db_1.query)(`
            SELECT COUNT(*) FROM stock_movements sm WHERE ${where.join(' AND ')}
        `, params);
        const total = parseInt(countRes.rows[0].count);
        // Fetch
        params.push(limitNum, offset);
        const movements = yield (0, db_1.query)(`
            SELECT 
                sm.id, sm.variant_id, sm.input_id, sm.warehouse_id,
                sm.quantity, sm.movement_type, sm.reason, sm.document,
                sm.created_at,
                w.name as warehouse_name,
                CASE 
                    WHEN sm.variant_id IS NOT NULL THEN v.barcode
                    ELSE i.sku
                END as item_sku,
                CASE 
                    WHEN sm.variant_id IS NOT NULL THEN a.name || ' - ' || c.name || ' (' || s.code || ')'
                    ELSE i.name
                END as item_description,
                u.username as user_name
            FROM stock_movements sm
            LEFT JOIN warehouses w ON sm.warehouse_id = w.id
            LEFT JOIN variants v ON sm.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN inputs i ON sm.input_id = i.id
            LEFT JOIN users u ON sm.user_id = u.id
            WHERE ${where.join(' AND ')}
            ORDER BY sm.created_at DESC
            LIMIT $${params.length - 1} OFFSET $${params.length}
        `, params);
        res.json({
            data: movements.rows,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                totalPages: Math.ceil(total / parseInt(limit))
            }
        });
    }
    catch (err) {
        console.error('STOCK MOVEMENTS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
exports.default = router;
