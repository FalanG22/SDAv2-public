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
const express_1 = require("express");
const db_1 = require("../db");
const crypto_1 = __importDefault(require("crypto"));
const router = (0, express_1.Router)();
// ==========================================
// Integraciones OAuth / Auth
// ==========================================
router.get('/auth/url', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    // Retorna la URL de meta auth
    res.json({ url: 'https://www.facebook.com/v20.0/dialog/oauth...' });
}));
router.get('/auth/callback', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    // Procesa el callback
    res.json({ success: true });
}));
// ==========================================
// Accounts
// ==========================================
router.post('/accounts', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const id = crypto_1.default.randomUUID();
    try {
        const { platform, account_type, page_id, access_token } = req.body;
        const result = yield (0, db_1.query)(`INSERT INTO social_accounts (id, empresa_id, platform, account_type, page_id, access_token, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'active') RETURNING *`, [id, empresaId, platform, account_type, page_id, access_token]);
        res.json(result.rows[0]);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to create account', details: e.message });
    }
}));
router.get('/accounts', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM social_accounts WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to fetch accounts' });
    }
}));
router.delete('/accounts/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('DELETE FROM social_accounts WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to delete account' });
    }
}));
// ==========================================
// Campaigns
// ==========================================
router.post('/campaign', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { account_id, campaign_name, content_url, checkout_url, allow_shipping, allow_pickup, items, expires_at } = req.body;
    const id = crypto_1.default.randomUUID();
    try {
        yield (0, db_1.query)('BEGIN');
        const result = yield (0, db_1.query)(`INSERT INTO social_publications
            (id, empresa_id, account_id, campaign_name, content_url, checkout_url, status, allow_shipping, allow_pickup, expires_at)
            VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9) RETURNING *`, [id, empresaId, account_id, campaign_name, content_url, checkout_url, allow_shipping, allow_pickup, expires_at || null]);
        if (items && Array.isArray(items)) {
            for (const item of items) {
                const itemId = crypto_1.default.randomUUID();
                yield (0, db_1.query)(`INSERT INTO social_publication_items
                    (id, publication_id, article_type, article_id, allocated_quota, price_override, sold_quantity)
                    VALUES ($1, $2, $3, $4, $5, $6, 0)`, [itemId, id, item.article_type, item.article_id, item.allocated_quota, item.price_override]);
            }
        }
        yield (0, db_1.query)('COMMIT');
        res.json(result.rows[0]);
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: 'Failed to create campaign', details: e.message });
    }
}));
router.get('/campaign', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM social_publications WHERE empresa_id = $1 ORDER BY scheduled_at DESC NULLS LAST', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to fetch campaigns' });
    }
}));
router.delete('/campaign/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('BEGIN');
        yield (0, db_1.query)('DELETE FROM social_publication_items WHERE publication_id = $1', [id]);
        yield (0, db_1.query)('DELETE FROM social_publications WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        res.status(500).json({ error: 'Failed to delete campaign' });
    }
}));
// ==========================================
// Checkout Proxy (Moced to test DB state)
// ==========================================
router.post('/checkout', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    // El checkout real validará stock y reenviará la compra a sales.ts
    // mock response por ahora
    res.json({ success: true, message: 'Checkout redirect' });
}));
exports.default = router;
