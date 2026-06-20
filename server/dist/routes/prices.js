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
// GET all price lists
router.get('/lists', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { type, providerId } = req.query;
    try {
        let sql = 'SELECT id, name, description, active, validfrom as "validFrom", validto as "validTo", isdefault as "isDefault", type, providerid as "providerId" FROM pricelists WHERE empresa_id = $1';
        const params = [empresaId];
        if (type) {
            params.push(type);
            sql += ` AND type = $${params.length}`;
        }
        if (providerId) {
            params.push(providerId);
            sql += ` AND (providerid = $${params.length} OR providerid IS NULL)`;
        }
        sql += ' ORDER BY id DESC';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// CREATE price list
router.post('/lists', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { name, description, validFrom, validTo, isDefault, type, providerId } = req.body;
    try {
        const result = yield (0, db_1.query)('INSERT INTO pricelists (empresa_id, name, description, validfrom, validto, isdefault, type, providerid) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, name, description, validfrom as "validFrom", validto as "validTo", isdefault as "isDefault", type, providerid as "providerId"', [empresaId, name, description, validFrom || new Date(), validTo || null, isDefault || false, type || 'Sales', providerId || null]);
        res.status(201).json(result.rows[0]);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// TOGGLE active status
router.patch('/lists/:id/status', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { active } = req.body;
    try {
        yield (0, db_1.query)('UPDATE pricelists SET active = $1 WHERE id = $2 AND empresa_id = $3', [active, id, empresaId]);
        res.json({ message: `Price list ${active ? 'activated' : 'deactivated'}` });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// EXPORT articles for pricing
router.get('/export', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const sql = `
            SELECT 
                v.id as variant_id,
                a.sku as article_sku,
                v.barcode as variant_barcode,
                a.name as article_name,
                c.name as color_name,
                s.code as size_code,
                CASE WHEN a.is_manual_price THEN v.manual_price ELSE COALESCE(p.price, 0) END as current_price,
                COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $1), 0) as stock_global
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN LATERAL (
                SELECT price FROM prices WHERE variantid = v.id ORDER BY validfrom DESC LIMIT 1
            ) p ON true
            WHERE a.empresa_id = $1
            ORDER BY a.sku, c.name, s.sortorder
        `;
        const result = yield (0, db_1.query)(sql, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// IMPORT prices
router.post('/import', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { priceListId, items } = req.body; // items: [{ variant_id, new_price }]
    if (!priceListId || !Array.isArray(items)) {
        return res.status(400).json({ error: 'Missing priceListId or items array' });
    }
    try {
        const timestamp = new Date();
        for (const item of items) {
            if (item.variant_id && item.new_price !== undefined) {
                yield (0, db_1.query)('INSERT INTO prices (empresa_id, pricelistid, variantid, price, validfrom) VALUES ($1, $2, $3, $4, $5)', [empresaId, priceListId, item.new_price, item.variant_id, timestamp]);
            }
        }
        res.json({ message: `Successfully imported ${items.length} prices.` });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// BULK UPDATE VARIANTS (Stock levels & suggested prices)
router.put('/bulk-variants', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = getEmpresaId(req);
    const { variants } = req.body; // variants: [{ id, minStock, maxStock, stock, price }]
    if (!Array.isArray(variants)) {
        return res.status(400).json({ error: 'Expected variants array' });
    }
    try {
        const timestamp = new Date();
        const plRes = yield (0, db_1.query)('SELECT id FROM pricelists WHERE empresa_id = $1 AND type = \'Sales\' ORDER BY isdefault DESC, id LIMIT 1', [empresaId]);
        const defaultPL = ((_a = plRes.rows[0]) === null || _a === void 0 ? void 0 : _a.id) || 1;
        for (const v of variants) {
            // Update base details (NOT stockquantity - use move_stock for stock changes)
            yield (0, db_1.query)('UPDATE variants SET minstock = $1, maxstock = $2, margen_seguridad = $3, manual_price = $6 WHERE id = $4 AND empresa_id = $5', [v.minstock, v.maxstock, v.margen_seguridad || 30, v.id, empresaId, Number(v.manual_price || 0)]);
            // If stock provided, use move_stock to update WMS
            if (v.stock !== undefined && v.stock !== null) {
                const whId = yield (0, db_1.query)(`SELECT COALESCE(
                    (SELECT warehouse_id FROM variants WHERE id = $1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                ) as wh_id`, [v.id, empresaId]);
                yield (0, db_1.query)(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Ajuste Precios', 'Ajuste') AS done`, [empresaId, v.id, Number(v.stock), ((_b = whId.rows[0]) === null || _b === void 0 ? void 0 : _b.wh_id) || 1, 1]);
            }
            // Record price change (Sales Price)
            if (v.price !== undefined && v.price !== null) {
                yield (0, db_1.query)('INSERT INTO prices (empresa_id, variantid, price, pricelistid, validfrom) VALUES ($1, $2, $3, $4, $5)', [empresaId, v.id, v.price, defaultPL, timestamp]);
            }
        }
        res.json({ message: 'Successfully updated variants' });
    }
    catch (err) {
        console.error('[BULK VARIANTS ERROR]:', err.message);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
exports.default = router;
