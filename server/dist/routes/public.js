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
router.get('/stock-lookup', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { serial } = req.query;
    if (!serial) {
        return res.status(400).json({ error: 'Número de serie requerido' });
    }
    try {
        const labelRes = yield (0, db_1.query)(`
            SELECT lph.*, a.name as article_name, a.sku, c.name as color_name, sz.code as size_code
            FROM label_print_history lph
            LEFT JOIN articles a ON lph.article_id = a.id
            LEFT JOIN variants v ON lph.variant_id = v.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            WHERE lph.serial_number = $1
            LIMIT 1
        `, [serial]);
        if (labelRes.rows.length === 0) {
            return res.status(404).json({ error: 'Etiqueta no encontrada' });
        }
        const label = labelRes.rows[0];
        let currentStock = null;
        let warehouseName = null;
        if (label.variant_id) {
            const variantRes = yield (0, db_1.query)(`
                SELECT COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = $1), 0) as total_stock
                FROM variants v
                WHERE v.id = $1
            `, [label.variant_id]);
            currentStock = parseInt((_a = variantRes.rows[0]) === null || _a === void 0 ? void 0 : _a.total_stock) || 0;
        }
        res.json({
            serial_number: label.serial_number,
            sku: label.sku,
            product_name: label.product_name,
            article_id: label.article_id,
            variant_id: label.variant_id,
            color_name: label.color_name,
            size_code: label.size_code,
            current_stock: currentStock,
            warehouse_name: warehouseName,
            source_type: label.source_type,
            source_id: label.source_id,
            printed_at: label.printed_at
        });
    }
    catch (err) {
        console.error('Error looking up serial:', err);
        res.status(500).json({ error: 'Error al buscar etiqueta' });
    }
}));
exports.default = router;
