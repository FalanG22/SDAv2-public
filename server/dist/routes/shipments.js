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
// GET all Remitos
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)(`
            SELECT s.*, p.Name as ProviderName 
            FROM InboundShipments s
            JOIN Providers p ON s.ProviderID = p.ID
            WHERE s.empresa_id = $1
            ORDER BY s.Date DESC
        `, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// CREATE Remito (Draft)
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { docNumber, providerId, observations, items, userId } = req.body;
    try {
        const shipmentResult = yield (0, db_1.query)(`INSERT INTO InboundShipments (empresa_id, DocNumber, ProviderID, Observations, CreatedBy) 
             VALUES ($1, $2, $3, $4, $5) RETURNING ID`, [empresaId, docNumber, providerId, observations, userId || 1]);
        const shipmentId = shipmentResult.rows[0].id;
        for (const item of items) {
            yield (0, db_1.query)(`INSERT INTO InboundShipmentItems (empresa_id, ShipmentID, VariantID, Quantity, CostPrice)
                 VALUES ($1, $2, $3, $4, $5)`, [empresaId, shipmentId, item.variantId, item.quantity, item.costPrice || 0]);
        }
        res.status(201).json({ message: 'Remito created as Draft', shipmentId });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// CONFIRM Remito (This triggers stock increase via the DB trigger)
router.put('/:id/confirm', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_1.query)("UPDATE InboundShipments SET Status = 'Confirmed' WHERE ID = $1 AND empresa_id = $2 AND Status = 'Draft'", [id, empresaId]);
        res.json({ message: 'Remito confirmed and stock updated' });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// BULK Price Update
router.post('/bulk-prices', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { updates, priceListId } = req.body;
    try {
        for (const up of updates) {
            try {
                yield (0, db_1.query)(`INSERT INTO Prices (empresa_id, VariantID, Price, PriceListID) VALUES ($1, $2, $3, $4)`, [empresaId, up.variantId, up.price, priceListId || 1]);
            }
            catch (itemErr) {
                console.error(`[BULK PRICES ITEM ERROR] VariantID: ${up.variantId}, Price: ${up.price}:`, itemErr.message);
                throw itemErr;
            }
        }
        res.json({ message: 'Prices updated successfully' });
    }
    catch (err) {
        console.error('[BULK PRICES ERROR]:', err.message);
        if (err.detail)
            console.error('Detail:', err.detail);
        res.status(500).json({ error: 'Bulk update failed', details: err.message });
    }
}));
// BULK Article/Stock Load (Simple implementation)
router.post('/bulk-load', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = getEmpresaId(req);
    const { articles } = req.body;
    try {
        console.log(`[BULK LOAD] Processing ${articles.length} items`);
        for (const art of articles) {
            if (art.variantId) {
                console.log(`[BULK LOAD] Updating VariantID ${art.variantId} with +${art.stock}`);
                // Use move_stock for WMS (find appropriate warehouse)
                const whId = yield (0, db_1.query)(`SELECT COALESCE(
                    (SELECT warehouse_id FROM variants WHERE id = $1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                ) as wh_id`, [art.variantId, empresaId]);
                yield (0, db_1.query)(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Carga Masiva', 'Carga') AS done`, [empresaId, art.variantId, Number(art.stock), ((_a = whId.rows[0]) === null || _a === void 0 ? void 0 : _a.wh_id) || 1, 1]);
            }
            else if (art.sku) {
                const vMatch = yield (0, db_1.query)('SELECT ID FROM Variants WHERE Barcode = $1 AND empresa_id = $2', [art.sku, empresaId]);
                if (vMatch && ((_b = vMatch.rowCount) !== null && _b !== void 0 ? _b : 0) > 0) {
                    const vid = vMatch.rows[0].id;
                    console.log(`[BULK LOAD] Resolved SKU ${art.sku} to ID ${vid}. Updating with +${art.stock}`);
                    const whId = yield (0, db_1.query)(`SELECT COALESCE(
                        (SELECT warehouse_id FROM variants WHERE id = $1),
                        (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                        (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                    ) as wh_id`, [vid, empresaId]);
                    yield (0, db_1.query)(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Carga Masiva', 'Carga') AS done`, [empresaId, vid, Number(art.stock), ((_c = whId.rows[0]) === null || _c === void 0 ? void 0 : _c.wh_id) || 1, 1]);
                }
                else {
                    console.warn(`[BULK LOAD] SKU not found: ${art.sku}`);
                }
            }
        }
        res.json({ message: 'Bulk stock load processed' });
    }
    catch (err) {
        console.error('[BULK LOAD ERROR]:', err.message);
        res.status(500).json({ error: 'Bulk load failed', details: err.message });
    }
}));
exports.default = router;
