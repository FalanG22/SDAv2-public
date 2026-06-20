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
// GET settings
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)(`SELECT * FROM ecommerce_settings WHERE empresa_id = $1`, [empresaId]);
        if (result.rowCount === 0) {
            return res.json({}); // Not configured yet
        }
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error('[GET ECOMMERCE SETTINGS ERROR]:', err.message);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// POST/UPSERT settings
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { store_slug, primary_color, logo_url, has_shipping, shipping_cost, has_pickup, is_active, theme, landing_data, contact_data } = req.body;
    if (!store_slug) {
        return res.status(400).json({ error: 'store_slug is required' });
    }
    try {
        const result = yield (0, db_1.query)(`INSERT INTO ecommerce_settings (
                empresa_id, store_slug, primary_color, logo_url, has_shipping, shipping_cost, has_pickup, is_active, theme, landing_data, contact_data
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
            ) ON CONFLICT (empresa_id) DO UPDATE SET
                store_slug = EXCLUDED.store_slug,
                primary_color = EXCLUDED.primary_color,
                logo_url = EXCLUDED.logo_url,
                has_shipping = EXCLUDED.has_shipping,
                shipping_cost = EXCLUDED.shipping_cost,
                has_pickup = EXCLUDED.has_pickup,
                is_active = EXCLUDED.is_active,
                theme = EXCLUDED.theme,
                landing_data = EXCLUDED.landing_data,
                contact_data = EXCLUDED.contact_data
            RETURNING *`, [
            empresaId,
            store_slug,
            primary_color || '#000000',
            logo_url || null,
            has_shipping || false,
            shipping_cost || 0,
            has_pickup !== undefined ? has_pickup : true,
            is_active || false,
            theme || 'default',
            landing_data ? JSON.stringify(landing_data) : '{}',
            contact_data ? JSON.stringify(contact_data) : '{}'
        ]);
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error('[POST ECOMMERCE SETTINGS ERROR]:', err.message);
        if (err.code === '23505') { // unique violation
            return res.status(400).json({ error: 'Store slug already in use by another company.' });
        }
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
exports.default = router;
